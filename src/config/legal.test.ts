import { describe, expect, it } from "vitest";
import { AI_CONSENT_STATEMENT, HOSTED_ABROAD, LEGAL, hasLegalPlaceholders } from "./legal";

const FILLED = {
  controllerName: "Örnek Teknoloji A.Ş.",
  address: "Örnek Mah. Deneme Sok. No: 1, Ankara",
  email: "kvkk@ornek.com.tr",
  kep: "ornek@hs01.kep.tr",
  hostingCountry: "Türkiye",
  hostingTransferBasis: "Örnek dayanak",
};

describe("hasLegalPlaceholders", () => {
  it("şablon değerlerle true döner (yayın öncesi uyarı görünür)", () => {
    expect(hasLegalPlaceholders()).toBe(true);
    expect(hasLegalPlaceholders(LEGAL)).toBe(true);
  });

  it("e-posta ve aktarım dayanağı operatör alanıdır, gerçekçi görünen örnek değer içermez", () => {
    expect(LEGAL.email.startsWith("[")).toBe(true);
    expect(LEGAL.hostingTransferBasis.startsWith("[")).toBe(true);
  });

  it("tüm zorunlu alanlar doluysa false döner", () => {
    expect(hasLegalPlaceholders(FILLED)).toBe(false);
  });

  it.each(["controllerName", "address", "email", "kep", "hostingCountry", "hostingTransferBasis"] as const)(
    "yalnız %s şablon kaldıysa yine true döner",
    (key) => {
      expect(hasLegalPlaceholders({ ...FILLED, [key]: `[${key}]` })).toBe(true);
    },
  );
});

describe("barındırma bilgisi", () => {
  it("canlı sunucunun ülkesini yazar; Türkiye dışında olduğu için metinler yurt dışı barındırmayı söyler", () => {
    expect(LEGAL.hostingCountry).toBe("Almanya");
    expect(LEGAL.hostingProvider).toContain("Oracle");
    expect(HOSTED_ABROAD).toBe(true);
  });
});

describe("AI_CONSENT_STATEMENT", () => {
  it("spec §4.1 metniyle birebir aynıdır; alıcıyı ve ülkeyi adlandırır", () => {
    expect(AI_CONSENT_STATEMENT).toBe(
      "Maskelenmiş belge metnimin yapay zeka incelemesi için yurt dışına (OpenAI, ABD) aktarılmasına açık rıza veriyorum.",
    );
  });
});
