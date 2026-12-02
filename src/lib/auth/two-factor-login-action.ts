"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { fail, type ActionResult } from "@/lib/action-result";
import { LIMITS, clientIp, loginIpFailureKey, rateLimit } from "@/lib/rate-limit";
import { createSession } from "./session";
import { TwoFactorConfigError } from "./two-factor/secret-box";
import {
  clearLoginChallenge,
  countTwoFactorFailure,
  readLoginChallenge,
  recordChallengeFailure,
  twoFactorLimitMessage,
  verifySecondFactor,
} from "./two-factor/service";

const WRONG_CODE = "Kod doğru değil ya da süresi geçti. Uygulamadaki güncel kodu yaz.";

/**
 * Girişin ikinci adımı: şifresi doğru girilmiş hesabın doğrulama uygulaması kodu ya da kurtarma kodu.
 * Kod doğruysa oturum açılır ve ilk adımda belirlenen sayfaya gidilir. Bekleyen giriş başına 5, kullanıcı
 * başına 15 dakikada 10 ve günde 30 hatalı kod hakkı vardır; her deneme giriş kaydına yazılır.
 */
export async function verifyTwoFactorLoginAction(
  _prev: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  const pending = await readLoginChallenge();
  if (!pending) redirect("/giris?iki-adim=sure");

  const code = String(formData.get("code") ?? "").trim();
  if (!code) {
    return fail("Kodu yaz.", { code: "Doğrulama uygulamandaki 6 haneli kodu ya da bir kurtarma kodunu yaz." });
  }

  const limited = twoFactorLimitMessage(pending.userId);
  if (limited) return fail(limited);

  let result;
  try {
    result = await verifySecondFactor(pending.userId, code);
  } catch (error) {
    // Sunucu anahtarı eksik ya da değişmişse kapalı kal: oturum açılmaz.
    if (error instanceof TwoFactorConfigError) {
      return fail("İki adımlı doğrulama şu an kullanılamıyor. Daha sonra tekrar dene.");
    }
    throw error;
  }

  const ip = await clientIp();
  const h = await headers();
  const userAgent = (h.get("user-agent") ?? "").slice(0, 200);

  if (!result.ok) {
    await db.loginEvent.create({ data: { userId: pending.userId, ip, userAgent, success: false } });
    countTwoFactorFailure(pending.userId);
    if (ip !== "local") rateLimit(loginIpFailureKey(ip), LIMITS.loginIpFailures[0], LIMITS.loginIpFailures[1]);
    if (await recordChallengeFailure(pending.id)) redirect("/giris?iki-adim=kilit");
    return fail(WRONG_CODE, { code: WRONG_CODE });
  }

  await clearLoginChallenge(pending.id);
  await db.loginEvent.create({ data: { userId: pending.userId, ip, userAgent, success: true } });
  await createSession(pending.userId);
  redirect(pending.next);
}

/** Bekleyen girişi iptal eder ve giriş sayfasına döner (başka hesapla giriş). */
export async function cancelTwoFactorLoginAction(): Promise<void> {
  const pending = await readLoginChallenge();
  await clearLoginChallenge(pending?.id);
  redirect("/giris");
}
