import { ANDROID_APP } from "@/config/mobile-app";

// Android uygulamasının son sürümü (GitHub Releases). İndirme sayfası sürüm, boyut ve SHA-256 özetini
// gösterir; bilgi alınamazsa sayfa yine çalışır, yalnız bu satır görünmez.

export interface AndroidRelease {
  version: string;
  publishedAt: Date | null;
  sizeBytes: number | null;
  sha256: string | null;
}

interface GitHubRelease {
  name?: string | null;
  tag_name?: string;
  body?: string | null;
  published_at?: string | null;
  assets?: Array<{ name?: string; size?: number }>;
}

/** GitHub yanıtını sayfanın kullandığı biçime çevirir; APK yoksa null. */
export function parseAndroidRelease(json: GitHubRelease): AndroidRelease | null {
  const apk = json.assets?.find((asset) => asset.name === "probuddy.apk");
  if (!apk) return null;
  const label = (json.name || json.tag_name || "").replace(/^ProBuddy Android\s*/i, "").replace(/^android-v/i, "").trim();
  return {
    version: label || "güncel",
    publishedAt: json.published_at ? new Date(json.published_at) : null,
    sizeBytes: typeof apk.size === "number" ? apk.size : null,
    sha256: /SHA-256:\s*`?([0-9a-f]{64})/i.exec(json.body ?? "")?.[1]?.toLowerCase() ?? null,
  };
}

export async function latestAndroidRelease(): Promise<AndroidRelease | null> {
  try {
    const response = await fetch(ANDROID_APP.releasesApi, {
      headers: { Accept: "application/vnd.github+json", "User-Agent": "ProBuddy-Site" },
      next: { revalidate: 3600 },
      signal: AbortSignal.timeout(4000),
    });
    if (!response.ok) return null;
    return parseAndroidRelease((await response.json()) as GitHubRelease);
  } catch {
    return null;
  }
}
