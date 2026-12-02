"use server";

import { revalidatePath } from "next/cache";
import { getCurrentUser } from "@/lib/auth/guards";
import { getCurrentSessionId } from "@/lib/auth/session";
import { TwoFactorConfigError, isTwoFactorConfigured } from "@/lib/auth/two-factor/secret-box";
import {
  beginTwoFactorSetup,
  confirmTwoFactorSetup,
  countTwoFactorFailure,
  disableTwoFactor,
  getTwoFactorStatus,
  regenerateRecoveryCodes,
  twoFactorLimitMessage,
  verifySecondFactor,
  type TwoFactorSetup,
} from "@/lib/auth/two-factor/service";
import { fail, ok, type ActionResult } from "@/lib/action-result";
import { isCurrentPassword, passwordCheckLimited } from "./password-check";

// Ayarlar > İki adımlı doğrulama. Açmak için mevcut şifre, kapatmak ve kurtarma kodlarını yenilemek için
// şifre ve geçerli bir kod gerekir: çalınmış bir oturum çereziyle iki adımlı doğrulama açılıp sahibi
// kilitlenemez, ya da kapatılıp atlatılamaz.

const SESSION_EXPIRED = "Oturumun süresi dolmuş. Tekrar giriş yap.";
const NOT_CONFIGURED = "İki adımlı doğrulama bu sunucuda henüz kullanılamıyor.";
const WRONG_PASSWORD = "Mevcut şifren doğru değil.";
const WRONG_CODE = "Kod doğru değil ya da süresi geçti. Uygulamadaki güncel kodu yaz.";

function text(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value.trim() : "";
}

/** Şifreyi sınırlı denemeyle doğrular; hata varsa ActionResult döner, yoksa null. */
async function checkPassword(userId: string, password: string): Promise<ActionResult<never> | null> {
  if (!password) return fail("Mevcut şifreni yaz.", { password: "Mevcut şifreni yaz." });
  const limited = passwordCheckLimited(userId);
  if (limited) return fail(limited);
  if (!(await isCurrentPassword(userId, password))) return fail(WRONG_PASSWORD, { password: WRONG_PASSWORD });
  return null;
}

/** Açık iki adımlı doğrulamada kodu sınırlı denemeyle doğrular; hata varsa ActionResult döner. */
async function checkCode(userId: string, code: string): Promise<ActionResult<never> | null> {
  if (!code) return fail("Kodu yaz.", { code: "Doğrulama uygulamandaki kodu ya da bir kurtarma kodunu yaz." });
  const limited = twoFactorLimitMessage(userId);
  if (limited) return fail(limited);
  const result = await verifySecondFactor(userId, code);
  if (result.ok) return null;
  countTwoFactorFailure(userId);
  return fail(WRONG_CODE, { code: WRONG_CODE });
}

/** Kurulumu başlatır: şifre doğruysa yeni sır üretilir, QR kodu ve elle giriş anahtarı döner. */
export async function startTwoFactorSetupAction(
  _prev: ActionResult<TwoFactorSetup> | null,
  formData: FormData,
): Promise<ActionResult<TwoFactorSetup>> {
  const viewer = await getCurrentUser();
  if (!viewer) return fail(SESSION_EXPIRED);
  if (!isTwoFactorConfigured()) return fail(NOT_CONFIGURED);
  if ((await getTwoFactorStatus(viewer.id)).enabled) return fail("İki adımlı doğrulama zaten açık.");

  const passwordError = await checkPassword(viewer.id, text(formData, "password"));
  if (passwordError) return passwordError;

  return ok(await beginTwoFactorSetup(viewer.id, viewer.email));
}

/** Kurulumu uygulamadaki kodla tamamlar; kurtarma kodları yalnız bu yanıtta bir kez gösterilir. */
export async function confirmTwoFactorSetupAction(
  _prev: ActionResult<{ recoveryCodes: string[] }> | null,
  formData: FormData,
): Promise<ActionResult<{ recoveryCodes: string[] }>> {
  const viewer = await getCurrentUser();
  if (!viewer) return fail(SESSION_EXPIRED);
  if (!isTwoFactorConfigured()) return fail(NOT_CONFIGURED);

  const code = text(formData, "code");
  if (!code) return fail("Kodu yaz.", { code: "Uygulamada görünen 6 haneli kodu yaz." });
  const limited = twoFactorLimitMessage(viewer.id);
  if (limited) return fail(limited);

  let codes: string[] | null;
  try {
    codes = await confirmTwoFactorSetup(viewer.id, code, await getCurrentSessionId());
  } catch (error) {
    if (error instanceof TwoFactorConfigError) return fail(NOT_CONFIGURED);
    throw error;
  }
  if (!codes) {
    countTwoFactorFailure(viewer.id);
    return fail(WRONG_CODE, { code: WRONG_CODE });
  }
  return ok({ recoveryCodes: codes });
}

/** Kurtarma kodlarını yeniler: şifre ve geçerli bir kod ister; eski kodlar geçersiz olur. */
export async function regenerateRecoveryCodesAction(
  _prev: ActionResult<{ recoveryCodes: string[] }> | null,
  formData: FormData,
): Promise<ActionResult<{ recoveryCodes: string[] }>> {
  const viewer = await getCurrentUser();
  if (!viewer) return fail(SESSION_EXPIRED);
  if (!(await getTwoFactorStatus(viewer.id)).enabled) return fail("İki adımlı doğrulama açık değil.");

  const passwordError = await checkPassword(viewer.id, text(formData, "password"));
  if (passwordError) return passwordError;
  try {
    const codeError = await checkCode(viewer.id, text(formData, "code"));
    if (codeError) return codeError;
  } catch (error) {
    if (error instanceof TwoFactorConfigError) return fail(NOT_CONFIGURED);
    throw error;
  }

  const codes = await regenerateRecoveryCodes(viewer.id);
  revalidatePath("/ayarlar");
  return ok({ recoveryCodes: codes });
}

/** İki adımlı doğrulamayı kapatır: şifre ve geçerli bir kod (ya da kurtarma kodu) ister. */
export async function disableTwoFactorAction(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const viewer = await getCurrentUser();
  if (!viewer) return fail(SESSION_EXPIRED);
  if (!(await getTwoFactorStatus(viewer.id)).enabled) return fail("İki adımlı doğrulama zaten kapalı.");

  const passwordError = await checkPassword(viewer.id, text(formData, "password"));
  if (passwordError) return passwordError;
  try {
    const codeError = await checkCode(viewer.id, text(formData, "code"));
    if (codeError) return codeError;
  } catch (error) {
    if (error instanceof TwoFactorConfigError) return fail(NOT_CONFIGURED);
    throw error;
  }

  await disableTwoFactor(viewer.id);
  revalidatePath("/ayarlar");
  return ok();
}
