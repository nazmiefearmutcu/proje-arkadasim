import { cookies } from "next/headers";
import { renderSVG } from "uqr";
import { db } from "@/lib/db";
import { LIMITS, peekRateLimit, rateLimit, twoFactorKeys } from "@/lib/rate-limit";
import { generateToken, hashToken } from "../tokens";
import { generateRecoveryCodes, hashRecoveryCode, normalizeRecoveryCode } from "./recovery-codes";
import { openSecret, sealSecret } from "./secret-box";
import { formatSecretForDisplay, generateTotpSecret, normalizeTotpCode, otpauthUri, verifyTotp } from "./totp";

// İki adımlı doğrulamanın veritabanı işlemleri: kurulum, doğrulama, kapatma, kurtarma kodları ve
// şifresi doğru girilmiş ama kodu bekleyen giriş (LoginChallenge).

export const TWO_FACTOR_COOKIE = "pa_2fa";
/** Çerez yalnız giriş sayfalarına gider (kod sayfası /giris/iki-adim). */
const TWO_FACTOR_COOKIE_PATH = "/giris";
export const CHALLENGE_MINUTES = 10;
export const CHALLENGE_MAX_ATTEMPTS = 5;

function challengeCookieOptions(expires: Date) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    path: TWO_FACTOR_COOKIE_PATH,
    secure: process.env.NODE_ENV === "production",
    expires,
  };
}

// --- Hatalı kod sınırı ---------------------------------------------------------------------------

/** Kullanıcının hatalı kod sınırı aşıldıysa gösterilecek mesaj; aşılmadıysa null. Sayacı artırmaz. */
export function twoFactorLimitMessage(userId: string): string | null {
  const keys = twoFactorKeys(userId);
  const short = peekRateLimit(keys.short, LIMITS.twoFactor[0]);
  const daily = peekRateLimit(keys.daily, LIMITS.twoFactorDaily[0]);
  if (short.ok && daily.ok) return null;
  const minutes = Math.ceil(Math.max(short.retryAfterSec, daily.retryAfterSec) / 60);
  return minutes > 60
    ? `Çok fazla hatalı kod girildi. ${Math.ceil(minutes / 60)} saat sonra tekrar dene ya da bir kurtarma kodu kullan.`
    : `Çok fazla hatalı kod girildi. ${minutes} dakika sonra tekrar dene.`;
}

/** Hatalı bir kodu iki sayaca da yazar. */
export function countTwoFactorFailure(userId: string): void {
  const keys = twoFactorKeys(userId);
  rateLimit(keys.short, LIMITS.twoFactor[0], LIMITS.twoFactor[1]);
  rateLimit(keys.daily, LIMITS.twoFactorDaily[0], LIMITS.twoFactorDaily[1]);
}

// --- Durum ---------------------------------------------------------------------------------------

export interface TwoFactorStatus {
  enabled: boolean;
  enabledAt: Date | null;
  remainingRecoveryCodes: number;
}

export async function getTwoFactorStatus(userId: string): Promise<TwoFactorStatus> {
  const user = await db.user.findUnique({
    where: { id: userId },
    select: { twoFactorEnabledAt: true, twoFactorSecret: true },
  });
  const enabled = Boolean(user?.twoFactorEnabledAt && user.twoFactorSecret);
  const remainingRecoveryCodes = enabled
    ? await db.twoFactorRecoveryCode.count({ where: { userId, usedAt: null } })
    : 0;
  return { enabled, enabledAt: enabled ? (user?.twoFactorEnabledAt ?? null) : null, remainingRecoveryCodes };
}

// --- Kurulum ------------------------------------------------------------------------------------

export interface TwoFactorSetup {
  /** Elle giriş için dörtlü gruplanmış sır. */
  secretDisplay: string;
  otpauthUri: string;
  /** QR kodu (SVG, data: adresi; CSP img-src data: izinli). */
  qrSvgDataUrl: string;
}

/**
 * Yeni bir sır üretir ve bekleyen kurulum olarak (şifreli) kaydeder. İki adımlı doğrulama zaten
 * açıkken çağrılmamalıdır (çağıran denetler). Kod doğrulanana kadar girişte istenmez.
 */
export async function beginTwoFactorSetup(userId: string, account: string): Promise<TwoFactorSetup> {
  const secret = generateTotpSecret();
  await db.user.update({
    where: { id: userId },
    data: { twoFactorSecret: sealSecret(secret, userId), twoFactorEnabledAt: null, twoFactorLastStep: null },
  });
  const uri = otpauthUri(secret, account);
  const svg = renderSVG(uri, { ecc: "M", border: 2 });
  return {
    secretDisplay: formatSecretForDisplay(secret),
    otpauthUri: uri,
    qrSvgDataUrl: `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`,
  };
}

/**
 * Bekleyen kurulumu uygulamadan okunan kodla tamamlar: iki adımlı doğrulama açılır, yeni kurtarma
 * kodları üretilir ve bu cihaz dışındaki oturumlar kapanır. Kod yanlışsa ya da bekleyen kurulum yoksa null.
 */
export async function confirmTwoFactorSetup(
  userId: string,
  input: string,
  keepSessionId: string | null,
): Promise<string[] | null> {
  const user = await db.user.findUnique({
    where: { id: userId },
    select: { twoFactorSecret: true, twoFactorEnabledAt: true },
  });
  if (!user?.twoFactorSecret || user.twoFactorEnabledAt) return null;

  const step = verifyTotp(openSecret(user.twoFactorSecret, userId), input);
  if (step === null) return null;

  const codes = generateRecoveryCodes();
  await db.$transaction([
    db.user.update({ where: { id: userId }, data: { twoFactorEnabledAt: new Date(), twoFactorLastStep: step } }),
    ...recoveryCodeWrites(userId, codes),
    db.session.deleteMany({ where: { userId, ...(keepSessionId ? { id: { not: keepSessionId } } : {}) } }),
  ]);
  return codes;
}

function recoveryCodeWrites(userId: string, codes: string[]) {
  return [
    db.twoFactorRecoveryCode.deleteMany({ where: { userId } }),
    db.twoFactorRecoveryCode.createMany({
      data: codes.map((code) => ({ userId, codeHash: hashRecoveryCode(normalizeRecoveryCode(code) ?? code) })),
    }),
  ];
}

/** Eski kurtarma kodlarını geçersiz kılar ve yenilerini üretir. */
export async function regenerateRecoveryCodes(userId: string): Promise<string[]> {
  const codes = generateRecoveryCodes();
  await db.$transaction(recoveryCodeWrites(userId, codes));
  return codes;
}

/** İki adımlı doğrulamayı kapatır: sır, kurtarma kodları ve bekleyen girişler silinir. */
export async function disableTwoFactor(userId: string): Promise<void> {
  await db.$transaction([
    db.user.update({
      where: { id: userId },
      data: { twoFactorSecret: null, twoFactorEnabledAt: null, twoFactorLastStep: null },
    }),
    db.twoFactorRecoveryCode.deleteMany({ where: { userId } }),
    db.loginChallenge.deleteMany({ where: { userId } }),
  ]);
}

// --- Doğrulama ----------------------------------------------------------------------------------

export type SecondFactorResult = { ok: true; method: "totp" | "recovery" } | { ok: false };

/**
 * Açık iki adımlı doğrulamada kodu denetler: 6 haneli uygulama kodu ya da tek kullanımlık kurtarma kodu.
 * Başarılı kod hemen tüketilir (aynı kod ikinci kez geçmez; aynı anda gelen iki istekten yalnız biri geçer).
 */
export async function verifySecondFactor(userId: string, input: string): Promise<SecondFactorResult> {
  const user = await db.user.findUnique({
    where: { id: userId },
    select: { twoFactorSecret: true, twoFactorEnabledAt: true, twoFactorLastStep: true },
  });
  if (!user?.twoFactorSecret || !user.twoFactorEnabledAt) return { ok: false };

  if (normalizeTotpCode(input)) {
    const step = verifyTotp(openSecret(user.twoFactorSecret, userId), input, { lastStep: user.twoFactorLastStep });
    if (step === null) return { ok: false };
    const claimed = await db.user.updateMany({
      where: { id: userId, OR: [{ twoFactorLastStep: null }, { twoFactorLastStep: { lt: step } }] },
      data: { twoFactorLastStep: step },
    });
    return claimed.count === 1 ? { ok: true, method: "totp" } : { ok: false };
  }

  const recovery = normalizeRecoveryCode(input);
  if (!recovery) return { ok: false };
  const used = await db.twoFactorRecoveryCode.updateMany({
    where: { userId, codeHash: hashRecoveryCode(recovery), usedAt: null },
    data: { usedAt: new Date() },
  });
  return used.count === 1 ? { ok: true, method: "recovery" } : { ok: false };
}

// --- Kodu bekleyen giriş --------------------------------------------------------------------------

export interface PendingLogin {
  id: string;
  userId: string;
  next: string;
  attempts: number;
}

/** Şifresi doğru girilmiş girişi kaydeder ve çerezi yazar. Kullanıcının önceki bekleyen girişleri silinir. */
export async function createLoginChallenge(userId: string, next: string): Promise<void> {
  const token = generateToken();
  const expiresAt = new Date(Date.now() + CHALLENGE_MINUTES * 60_000);
  await db.$transaction([
    db.loginChallenge.deleteMany({ where: { userId } }),
    db.loginChallenge.create({ data: { tokenHash: hashToken(token), userId, next, expiresAt } }),
  ]);
  const store = await cookies();
  store.set(TWO_FACTOR_COOKIE, token, challengeCookieOptions(expiresAt));
}

/** Çerezdeki bekleyen girişi döner; yoksa, süresi dolduysa ya da deneme hakkı bittiyse null. */
export async function readLoginChallenge(): Promise<PendingLogin | null> {
  const store = await cookies();
  const token = store.get(TWO_FACTOR_COOKIE)?.value;
  if (!token) return null;
  const row = await db.loginChallenge.findUnique({
    where: { tokenHash: hashToken(token) },
    select: { id: true, userId: true, next: true, attempts: true, expiresAt: true },
  });
  if (!row) return null;
  if (row.expiresAt.getTime() <= Date.now() || row.attempts >= CHALLENGE_MAX_ATTEMPTS) {
    await db.loginChallenge.deleteMany({ where: { id: row.id } });
    return null;
  }
  return { id: row.id, userId: row.userId, next: row.next, attempts: row.attempts };
}

/** Bekleyen girişi ve çerezini siler (Server Action içinde çağrılmalı). */
export async function clearLoginChallenge(challengeId?: string): Promise<void> {
  if (challengeId) await db.loginChallenge.deleteMany({ where: { id: challengeId } });
  const store = await cookies();
  store.set(TWO_FACTOR_COOKIE, "", challengeCookieOptions(new Date(0)));
}

/** Hatalı kodda deneme sayısını artırır; hak bittiyse bekleyen girişi siler ve true döner. */
export async function recordChallengeFailure(challengeId: string): Promise<boolean> {
  const updated = await db.loginChallenge.update({
    where: { id: challengeId },
    data: { attempts: { increment: 1 } },
    select: { attempts: true },
  });
  if (updated.attempts < CHALLENGE_MAX_ATTEMPTS) return false;
  await clearLoginChallenge(challengeId);
  return true;
}
