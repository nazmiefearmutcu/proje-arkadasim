import { GoogleAuth } from "google-auth-library";
import { db } from "@/lib/db";
import { signalLive } from "./live";

let google: GoogleAuth | undefined;

export function pushConfigured(): boolean {
  return !!(process.env.FCM_CREDENTIALS_BASE64 && process.env.FCM_PROJECT_ID && process.env.FCM_ANDROID_APP_ID &&
    process.env.FCM_ANDROID_API_KEY && process.env.FCM_SENDER_ID);
}

export function androidConfig() {
  if (!pushConfigured()) return undefined;
  return {
    project: process.env.FCM_PROJECT_ID, app: process.env.FCM_ANDROID_APP_ID,
    apiKey: process.env.FCM_ANDROID_API_KEY, sender: process.env.FCM_SENDER_ID,
  };
}

function auth() {
  if (!google) {
    const credentials = JSON.parse(Buffer.from(process.env.FCM_CREDENTIALS_BASE64!, "base64").toString("utf8"));
    if (credentials.project_id !== process.env.FCM_PROJECT_ID) throw new Error("FCM project mismatch");
    google = new GoogleAuth({ credentials, scopes: ["https://www.googleapis.com/auth/firebase.messaging"] });
  }
  return google;
}

/** FCM yalnızca uyandırma sinyalini alır. Alıcı, içerik ve bağlantı oturumla sunucudan doğrulanır. */
export function wakeMessage(token: string) {
  return { message: {
    fid: token, data: { sync: "1" },
    android: { priority: "HIGH", ttl: "3600s", collapse_key: "probuddy-inbox" },
  } };
}

async function send(token: string): Promise<void> {
  const access = await auth().getAccessToken();
  if (!access) throw new Error("FCM credentials");
  const url = `https://fcm.googleapis.com/v1/projects/${process.env.FCM_PROJECT_ID}/messages:send`;
  const response = await fetch(url, {
    method: "POST", cache: "no-store", redirect: "error", signal: AbortSignal.timeout(8000),
    headers: { Authorization: "Bearer " + access, "Content-Type": "application/json" },
    body: JSON.stringify(wakeMessage(token)),
  });
  if (response.ok) return;
  const payload = await response.json().catch(() => null);
  if (payload?.error?.details?.some((d: { errorCode?: string }) => d.errorCode === "UNREGISTERED")) {
    await db.session.updateMany({ where: { mobileToken: token }, data: { mobileToken: null } });
    return;
  }
  // İstek/yanıt gövdeleri ve cihaz jetonu günlüğe yazılmaz.
  throw new Error("FCM delivery failed");
}

export async function wakeDevices(userIds: string[]): Promise<void> {
  if (userIds.length === 0 || !pushConfigured()) return;
  const devices = await db.session.findMany({
    where: { userId: { in: userIds }, expiresAt: { gt: new Date() }, mobileToken: { not: null } },
    select: { mobileToken: true },
  });
  for (let n = 0; n < devices.length; n += 10) {
    const batch = await Promise.allSettled(devices.slice(n, n + 10).map((d) => send(d.mobileToken!)));
    if (batch.some((result) => result.status === "rejected")) console.warn("FCM teslim edilemedi, dönemsel kontrol devrede.");
  }
}

/** Kalıcı Node sürecinde gönderim, başarılı veritabanı işleminin ardından ana isteği bekletmeden yapılır. */
export function wakeAfterCommit(...userIds: string[]): void {
  signalLive(userIds);
  void wakeDevices(userIds).catch(() => console.warn("Telefon bildirimi sıraya alınamadı."));
}
