import { describe, expect, it } from "vitest";
import {
  RECOVERY_CODE_COUNT,
  generateRecoveryCodes,
  hashRecoveryCode,
  normalizeRecoveryCode,
} from "./recovery-codes";

describe("kurtarma kodları", () => {
  it("10 farklı, okunaklı kod üretir (karışan harf ve rakam yok)", () => {
    const codes = generateRecoveryCodes();
    expect(codes).toHaveLength(RECOVERY_CODE_COUNT);
    expect(new Set(codes).size).toBe(RECOVERY_CODE_COUNT);
    for (const code of codes) {
      expect(code).toMatch(/^[a-hjkmnp-z2-9]{5}-[a-hjkmnp-z2-9]{5}$/);
    }
  });

  it("girişi normalize eder: büyük harf, boşluk ve tire önemsiz", () => {
    expect(normalizeRecoveryCode(" ABCDE-FGHJK ")).toBe("abcdefghjk");
    expect(normalizeRecoveryCode("abcde fghjk")).toBe("abcdefghjk");
  });

  it("yanlış uzunluk ya da alfabe dışı karakterde null döner", () => {
    expect(normalizeRecoveryCode("abcde-fghj")).toBeNull();
    expect(normalizeRecoveryCode("abcde-fghi1")).toBeNull();
    expect(normalizeRecoveryCode("123456")).toBeNull();
  });

  it("özet koddan bağımsız görünür ve aynı kod için aynıdır", () => {
    const hash = hashRecoveryCode("abcdefghjk");
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(hash).toBe(hashRecoveryCode("abcdefghjk"));
    expect(hash).not.toBe(hashRecoveryCode("abcdefghjm"));
  });
});
