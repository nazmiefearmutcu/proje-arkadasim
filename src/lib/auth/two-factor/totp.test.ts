import { describe, expect, it } from "vitest";
import {
  base32Decode,
  base32Encode,
  formatSecretForDisplay,
  generateTotpSecret,
  hotp,
  normalizeTotpCode,
  otpauthUri,
  totpStep,
  verifyTotp,
} from "./totp";

// RFC 6238 Ek B test vektörleri (SHA-1, sır "12345678901234567890" ASCII).
const RFC_SECRET = Buffer.from("12345678901234567890", "ascii");
const RFC_VECTORS: Array<[number, string]> = [
  [59, "94287082"],
  [1111111109, "07081804"],
  [1111111111, "14050471"],
  [1234567890, "89005924"],
  [2000000000, "69279037"],
  [20000000000, "65353130"],
];

describe("TOTP (RFC 6238)", () => {
  it.each(RFC_VECTORS)("t=%i saniyede 8 haneli kod %s", (seconds, expected) => {
    expect(hotp(RFC_SECRET, totpStep(seconds * 1000), 8)).toBe(expected);
  });

  it("6 haneli kod 8 haneli kodun son 6 hanesidir", () => {
    expect(hotp(RFC_SECRET, totpStep(59_000))).toBe("287082");
  });
});

describe("base32", () => {
  it("RFC 4648 örneğini dolgusuz kodlar ve geri çözer", () => {
    expect(base32Encode(Buffer.from("foobar"))).toBe("MZXW6YTBOI");
    expect(base32Decode("MZXW6YTBOI")?.toString()).toBe("foobar");
  });

  it("çözerken küçük harf, boşluk ve tireyi yok sayar; geçersiz karakterde null döner", () => {
    expect(base32Decode("mzxw 6ytb-oi")?.toString()).toBe("foobar");
    expect(base32Decode("MZXW1")).toBeNull();
    expect(base32Decode("")).toBeNull();
  });

  it("üretilen sır 160 bittir ve her seferinde farklıdır", () => {
    const first = generateTotpSecret();
    expect(first).toMatch(/^[A-Z2-7]{32}$/);
    expect(base32Decode(first)).toHaveLength(20);
    expect(generateTotpSecret()).not.toBe(first);
  });
});

describe("verifyTotp", () => {
  const secret = base32Encode(RFC_SECRET);
  const now = 1_234_567_890_000;
  const step = totpStep(now);
  const codeAt = (s: number) => hotp(RFC_SECRET, s);

  it("güncel kodu kabul eder ve eşleşen adımı döner", () => {
    expect(verifyTotp(secret, codeAt(step), { nowMs: now })).toBe(step);
  });

  it("saat kayması için bir önceki ve bir sonraki adımı kabul eder, daha uzağını reddeder", () => {
    expect(verifyTotp(secret, codeAt(step - 1), { nowMs: now })).toBe(step - 1);
    expect(verifyTotp(secret, codeAt(step + 1), { nowMs: now })).toBe(step + 1);
    expect(verifyTotp(secret, codeAt(step - 2), { nowMs: now })).toBeNull();
    expect(verifyTotp(secret, codeAt(step + 2), { nowMs: now })).toBeNull();
  });

  it("son kullanılan adım ve öncesini reddeder (aynı kod ikinci kez geçmez)", () => {
    expect(verifyTotp(secret, codeAt(step), { nowMs: now, lastStep: step })).toBeNull();
    expect(verifyTotp(secret, codeAt(step - 1), { nowMs: now, lastStep: step - 1 })).toBeNull();
    expect(verifyTotp(secret, codeAt(step), { nowMs: now, lastStep: step - 1 })).toBe(step);
  });

  it("boşluklu kodu kabul eder; harf, eksik hane ya da yanlış kodu reddeder", () => {
    const code = codeAt(step);
    expect(verifyTotp(secret, `${code.slice(0, 3)} ${code.slice(3)}`, { nowMs: now })).toBe(step);
    expect(verifyTotp(secret, code.slice(0, 5), { nowMs: now })).toBeNull();
    expect(verifyTotp(secret, "12a456", { nowMs: now })).toBeNull();
    const wrong = String((Number(code) + 1) % 1_000_000).padStart(6, "0");
    expect(verifyTotp(secret, wrong, { nowMs: now })).toBeNull();
  });

  it("normalizeTotpCode yalnız 6 haneli kodu kabul eder", () => {
    expect(normalizeTotpCode(" 123 456 ")).toBe("123456");
    expect(normalizeTotpCode("abcde-fghjk")).toBeNull();
  });
});

describe("otpauth adresi", () => {
  it("uygulamanın beklediği alanları taşır; hesap adı kodlanır", () => {
    const uri = otpauthUri("JBSWY3DPEHPK3PXP", "ali+test@ornek.com");
    expect(uri).toBe(
      "otpauth://totp/ProBuddy:ali%2Btest%40ornek.com?secret=JBSWY3DPEHPK3PXP&issuer=ProBuddy&algorithm=SHA1&digits=6&period=30",
    );
  });

  it("elle giriş için sırrı dörtlü gruplar", () => {
    expect(formatSecretForDisplay("JBSWY3DPEHPK3PXP")).toBe("JBSW Y3DP EHPK 3PXP");
  });
});
