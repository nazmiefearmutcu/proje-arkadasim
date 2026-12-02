import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/lib/db";
import { createUser, resetDb } from "../../../../tests/helpers/db";
import { loginAction } from "../login-action";
import { hashPassword } from "../password";
import { generateToken, hashToken } from "../tokens";
import { cancelTwoFactorLoginAction, verifyTwoFactorLoginAction } from "../two-factor-login-action";
import {
  confirmTwoFactorSetupAction,
  disableTwoFactorAction,
  regenerateRecoveryCodesAction,
  startTwoFactorSetupAction,
} from "@/lib/settings/two-factor-actions";
import { CHALLENGE_MAX_ATTEMPTS, CHALLENGE_MINUTES } from "./service";
import { base32Decode, hotp, totpStep } from "./totp";

const jar = vi.hoisted(() => new Map<string, string>());

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => {
      const value = jar.get(name);
      return value === undefined ? undefined : { name, value };
    },
    set: (name: string, value: string) => {
      jar.set(name, value);
    },
    delete: (name: string) => {
      jar.delete(name);
    },
  }),
  headers: async () => ({
    get: (name: string) => (name === "user-agent" ? "vitest-agent" : null),
  }),
}));

vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`NEXT_REDIRECT:${url}`);
  },
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));

vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));

const PASSWORD = "Guvenli2026pw";
const SESSION = "pa_session";
const PENDING = "pa_2fa";

function form(values: Record<string, string>): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
}

async function redirectTarget(promise: Promise<unknown>): Promise<string> {
  try {
    await promise;
  } catch (error) {
    const match = /^NEXT_REDIRECT:(.*)$/.exec((error as Error).message);
    if (match) return match[1];
    throw error;
  }
  throw new Error("yönlendirme bekleniyordu");
}

let counter = 0;
async function account() {
  counter += 1;
  return createUser({
    email: `iki-adim-${counter}@ornek.test`,
    passwordHash: await hashPassword(PASSWORD),
    verificationStatus: "VERIFIED",
  });
}

/** Kullanıcı için gerçek bir oturum satırı ve çerez üretir; oturum kimliğini döner. */
async function signIn(userId: string): Promise<string> {
  const token = generateToken();
  const row = await db.session.create({
    data: { tokenHash: hashToken(token), userId, expiresAt: new Date(Date.now() + 86_400_000) },
    select: { id: true },
  });
  jar.set(SESSION, token);
  return row.id;
}

function codeFor(secretDisplay: string, atMs: number = Date.now()): string {
  const secret = base32Decode(secretDisplay.replace(/\s/g, ""));
  if (!secret) throw new Error("sır çözülemedi");
  return hotp(secret, totpStep(atMs));
}

/** Bir sonraki 30 saniyelik adıma geçer (aynı kod iki kez kullanılamadığı için). */
function nextStep(): void {
  vi.setSystemTime(Date.now() + 30_000);
}

/** Ayarlar üzerinden iki adımlı doğrulamayı açar; sırrı ve kurtarma kodlarını döner. */
async function enableFor(userId: string) {
  const sessionId = await signIn(userId);
  const start = await startTwoFactorSetupAction(null, form({ password: PASSWORD }));
  if (!start.ok || !start.data) throw new Error("kurulum başlamadı");
  const confirm = await confirmTwoFactorSetupAction(null, form({ code: codeFor(start.data.secretDisplay) }));
  if (!confirm.ok || !confirm.data) throw new Error("kurulum tamamlanmadı");
  jar.delete(SESSION);
  return { secret: start.data.secretDisplay, recoveryCodes: confirm.data.recoveryCodes, sessionId };
}

/** Şifre adımı: iki adımlı doğrulama açıksa kod sayfasına yönlendirmesi beklenir. */
async function passwordStep(email: string, next = "/projeler"): Promise<string> {
  return redirectTarget(loginAction(null, form({ email, password: PASSWORD, next })));
}

describe("iki adımlı doğrulama", () => {
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-02T10:00:00Z"));
    await resetDb();
    jar.clear();
    (globalThis as unknown as { __rateLimitEntries?: Map<string, unknown> }).__rateLimitEntries?.clear();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("kurulum şifre ister; doğru şifreyle QR ve anahtar döner, sır şifreli ve beklemede saklanır", async () => {
    const user = await account();
    await signIn(user.id);

    const wrong = await startTwoFactorSetupAction(null, form({ password: "Yanlis2026pw" }));
    expect(wrong).toEqual({ ok: false, error: "Mevcut şifren doğru değil.", fieldErrors: { password: "Mevcut şifren doğru değil." } });

    const start = await startTwoFactorSetupAction(null, form({ password: PASSWORD }));
    expect(start.ok).toBe(true);
    const setup = start.ok ? start.data : undefined;
    expect(setup?.secretDisplay).toMatch(/^([A-Z2-7]{4} ){7}[A-Z2-7]{4}$/);
    expect(setup?.otpauthUri).toContain(`otpauth://totp/ProBuddy:${encodeURIComponent(user.email)}?secret=`);
    expect(setup?.qrSvgDataUrl.startsWith("data:image/svg+xml;base64,")).toBe(true);

    const row = await db.user.findUniqueOrThrow({ where: { id: user.id } });
    expect(row.twoFactorSecret?.startsWith("v1.")).toBe(true);
    expect(row.twoFactorSecret).not.toContain(setup?.secretDisplay.replace(/\s/g, ""));
    expect(row.twoFactorEnabledAt).toBeNull();

    // Tamamlanmamış kurulum girişi etkilemez: şifre yeterli.
    jar.delete(SESSION);
    expect(await passwordStep(user.email)).toBe("/projeler");
    expect(jar.has(SESSION)).toBe(true);
  });

  it("yanlış kodla kurulum tamamlanmaz; doğru kodla açılır, 10 kurtarma kodu döner ve diğer oturumlar kapanır", async () => {
    const user = await account();
    const otherSession = await signIn(user.id);
    const current = await signIn(user.id);
    const start = await startTwoFactorSetupAction(null, form({ password: PASSWORD }));
    const secret = start.ok && start.data ? start.data.secretDisplay : "";

    const wrongCode = String((Number(codeFor(secret)) + 1) % 1_000_000).padStart(6, "0");
    const wrong = await confirmTwoFactorSetupAction(null, form({ code: wrongCode }));
    expect(wrong.ok).toBe(false);
    expect((await db.user.findUniqueOrThrow({ where: { id: user.id } })).twoFactorEnabledAt).toBeNull();

    const confirm = await confirmTwoFactorSetupAction(null, form({ code: codeFor(secret) }));
    expect(confirm.ok).toBe(true);
    const codes = confirm.ok && confirm.data ? confirm.data.recoveryCodes : [];
    expect(codes).toHaveLength(10);
    expect((await db.user.findUniqueOrThrow({ where: { id: user.id } })).twoFactorEnabledAt).not.toBeNull();
    expect(await db.twoFactorRecoveryCode.count({ where: { userId: user.id, usedAt: null } })).toBe(10);

    const sessions = await db.session.findMany({ where: { userId: user.id }, select: { id: true } });
    expect(sessions.map((s) => s.id)).toEqual([current]);
    expect(sessions.map((s) => s.id)).not.toContain(otherSession);

    // Açıkken yeniden kurulum başlatılamaz.
    expect(await startTwoFactorSetupAction(null, form({ password: PASSWORD }))).toEqual({
      ok: false,
      error: "İki adımlı doğrulama zaten açık.",
    });
  });

  it("açıkken şifre adımı oturum açmaz; doğru kodla oturum açılır, ilk hedefe gidilir ve giriş kaydı yazılır", async () => {
    const user = await account();
    const { secret } = await enableFor(user.id);
    await db.loginEvent.deleteMany();

    expect(await passwordStep(user.email, "/projeler")).toBe("/giris/iki-adim");
    expect(jar.has(SESSION)).toBe(false);
    expect(jar.get(PENDING)).toBeTruthy();
    expect(await db.loginChallenge.count({ where: { userId: user.id } })).toBe(1);
    expect(await db.loginEvent.count()).toBe(0);

    nextStep();
    expect(await redirectTarget(verifyTwoFactorLoginAction(null, form({ code: codeFor(secret) })))).toBe("/projeler");
    expect(jar.get(SESSION)).toBeTruthy();
    expect(jar.get(PENDING)).toBe("");
    expect(await db.loginChallenge.count()).toBe(0);
    const events = await db.loginEvent.findMany({ where: { userId: user.id } });
    expect(events.map((e) => e.success)).toEqual([true]);
  });

  it("aynı kod ikinci girişte kabul edilmez", async () => {
    const user = await account();
    const { secret } = await enableFor(user.id);
    nextStep();
    const code = codeFor(secret);

    await passwordStep(user.email);
    await redirectTarget(verifyTwoFactorLoginAction(null, form({ code })));

    jar.delete(SESSION);
    await passwordStep(user.email);
    const replay = await verifyTwoFactorLoginAction(null, form({ code }));
    expect(replay.ok).toBe(false);
    expect(jar.has(SESSION)).toBe(false);
  });

  it("kurtarma kodu girişte bir kez kullanılır", async () => {
    const user = await account();
    const { recoveryCodes } = await enableFor(user.id);
    const code = recoveryCodes[0].toUpperCase();

    await passwordStep(user.email);
    expect(await redirectTarget(verifyTwoFactorLoginAction(null, form({ code })))).toBe("/projeler");
    expect(await db.twoFactorRecoveryCode.count({ where: { userId: user.id, usedAt: null } })).toBe(9);

    jar.delete(SESSION);
    await passwordStep(user.email);
    expect((await verifyTwoFactorLoginAction(null, form({ code }))).ok).toBe(false);
  });

  it(`${CHALLENGE_MAX_ATTEMPTS} hatalı kodda bekleyen giriş silinir ve yeniden giriş istenir`, async () => {
    const user = await account();
    await enableFor(user.id);
    await db.loginEvent.deleteMany();
    await passwordStep(user.email);

    for (let attempt = 1; attempt < CHALLENGE_MAX_ATTEMPTS; attempt += 1) {
      const result = await verifyTwoFactorLoginAction(null, form({ code: "000000" }));
      expect(result.ok).toBe(false);
    }
    expect(await redirectTarget(verifyTwoFactorLoginAction(null, form({ code: "000000" })))).toBe(
      "/giris?iki-adim=kilit",
    );
    expect(await db.loginChallenge.count()).toBe(0);
    expect(jar.has(SESSION)).toBe(false);
    const events = await db.loginEvent.findMany({ where: { userId: user.id } });
    expect(events).toHaveLength(CHALLENGE_MAX_ATTEMPTS);
    expect(events.every((e) => !e.success)).toBe(true);
  });

  it("süresi dolan bekleyen girişte kod kabul edilmez, giriş sayfasına dönülür", async () => {
    const user = await account();
    const { secret } = await enableFor(user.id);
    await passwordStep(user.email);

    vi.setSystemTime(Date.now() + (CHALLENGE_MINUTES + 1) * 60_000);
    expect(await redirectTarget(verifyTwoFactorLoginAction(null, form({ code: codeFor(secret) })))).toBe(
      "/giris?iki-adim=sure",
    );
    expect(jar.has(SESSION)).toBe(false);
  });

  it("kullanıcı başına hatalı kod sınırı yeni bekleyen girişlerde de geçerlidir", async () => {
    const user = await account();
    const { secret } = await enableFor(user.id);

    for (let round = 0; round < 2; round += 1) {
      await passwordStep(user.email);
      for (let attempt = 0; attempt < CHALLENGE_MAX_ATTEMPTS; attempt += 1) {
        await verifyTwoFactorLoginAction(null, form({ code: "000000" })).catch(() => undefined);
      }
    }

    await passwordStep(user.email);
    nextStep();
    const limited = await verifyTwoFactorLoginAction(null, form({ code: codeFor(secret) }));
    expect(limited.ok === false && limited.error).toMatch(/^Çok fazla hatalı kod girildi\./);
    expect(jar.has(SESSION)).toBe(false);
  });

  it("iptal edilen bekleyen giriş silinir", async () => {
    const user = await account();
    await enableFor(user.id);
    await passwordStep(user.email);

    expect(await redirectTarget(cancelTwoFactorLoginAction())).toBe("/giris");
    expect(await db.loginChallenge.count()).toBe(0);
    expect(jar.get(PENDING)).toBe("");
  });

  it("kapatmak şifre ve kod ister; kapandıktan sonra giriş yalnız şifreyle olur", async () => {
    const user = await account();
    const { secret } = await enableFor(user.id);
    await signIn(user.id);
    nextStep();

    const noCode = await disableTwoFactorAction(null, form({ password: PASSWORD, code: "" }));
    expect(noCode.ok).toBe(false);
    const wrongPassword = await disableTwoFactorAction(null, form({ password: "Yanlis2026pw", code: codeFor(secret) }));
    expect(wrongPassword.ok).toBe(false);

    expect(await disableTwoFactorAction(null, form({ password: PASSWORD, code: codeFor(secret) }))).toEqual({ ok: true });
    const row = await db.user.findUniqueOrThrow({ where: { id: user.id } });
    expect(row.twoFactorSecret).toBeNull();
    expect(row.twoFactorEnabledAt).toBeNull();
    expect(await db.twoFactorRecoveryCode.count({ where: { userId: user.id } })).toBe(0);

    jar.delete(SESSION);
    expect(await passwordStep(user.email)).toBe("/projeler");
    expect(jar.has(SESSION)).toBe(true);
  });

  it("kurtarma kodlarını yenilemek eskilerini geçersiz kılar", async () => {
    const user = await account();
    const { secret, recoveryCodes: oldCodes } = await enableFor(user.id);
    await signIn(user.id);
    nextStep();

    const regen = await regenerateRecoveryCodesAction(null, form({ password: PASSWORD, code: codeFor(secret) }));
    expect(regen.ok).toBe(true);
    const newCodes = regen.ok && regen.data ? regen.data.recoveryCodes : [];
    expect(newCodes).toHaveLength(10);
    expect(newCodes.some((code) => oldCodes.includes(code))).toBe(false);

    jar.delete(SESSION);
    await passwordStep(user.email);
    expect((await verifyTwoFactorLoginAction(null, form({ code: oldCodes[0] }))).ok).toBe(false);
    expect(await redirectTarget(verifyTwoFactorLoginAction(null, form({ code: newCodes[0] })))).toBe("/projeler");
  });
});
