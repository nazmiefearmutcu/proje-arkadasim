import { afterEach, describe, expect, it, vi } from "vitest";
import { TwoFactorConfigError, isTwoFactorConfigured, openSecret, sealSecret } from "./secret-box";

describe("TOTP sırrının şifrelenmesi", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("şifreler ve aynı kullanıcı için geri açar; şifreli metin sırrı içermez ve her seferinde farklıdır", () => {
    const sealed = sealSecret("JBSWY3DPEHPK3PXP", "kullanici-1");
    expect(sealed.startsWith("v1.")).toBe(true);
    expect(sealed).not.toContain("JBSWY3DPEHPK3PXP");
    expect(sealSecret("JBSWY3DPEHPK3PXP", "kullanici-1")).not.toBe(sealed);
    expect(openSecret(sealed, "kullanici-1")).toBe("JBSWY3DPEHPK3PXP");
  });

  it("başka kullanıcının satırına taşınan sır açılmaz", () => {
    const sealed = sealSecret("JBSWY3DPEHPK3PXP", "kullanici-1");
    expect(() => openSecret(sealed, "kullanici-2")).toThrow();
  });

  it("değiştirilmiş şifreli metin ve bozuk biçim reddedilir", () => {
    const sealed = sealSecret("JBSWY3DPEHPK3PXP", "kullanici-1");
    const parts = sealed.split(".");
    // İlk karakter ilk baytın 6 bitini taşır: değiştirmek şifreli metni kesin bozar.
    const body = parts[3];
    const tampered = [parts[0], parts[1], parts[2], `${body.startsWith("A") ? "B" : "A"}${body.slice(1)}`].join(".");
    expect(() => openSecret(tampered, "kullanici-1")).toThrow();
    expect(() => openSecret("duz-metin", "kullanici-1")).toThrow(/biçimi/);
  });

  it("anahtar farklıysa açılmaz", () => {
    const sealed = sealSecret("JBSWY3DPEHPK3PXP", "kullanici-1");
    vi.stubEnv("TWO_FACTOR_KEY", "a".repeat(64));
    expect(() => openSecret(sealed, "kullanici-1")).toThrow();
  });

  it("anahtar yoksa ya da 64 haneli hex değilse kapalıdır ve açık bir hata verir", () => {
    vi.stubEnv("TWO_FACTOR_KEY", "");
    expect(isTwoFactorConfigured()).toBe(false);
    expect(() => sealSecret("X", "kullanici-1")).toThrow(TwoFactorConfigError);
    vi.stubEnv("TWO_FACTOR_KEY", "kisa-anahtar");
    expect(isTwoFactorConfigured()).toBe(false);
    vi.stubEnv("TWO_FACTOR_KEY", "b".repeat(64));
    expect(isTwoFactorConfigured()).toBe(true);
  });
});
