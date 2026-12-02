import { describe, expect, it } from "vitest";
import {
  AI_CONSENT_STATEMENT,
  HOSTED_ABROAD,
  LEGAL,
  hasLegalPlaceholders,
  legalEmail,
  optionalControllerDetails,
} from "./legal";

const FILLED = {
  controllerName: "Örnek Kişi",
  emailUser: "kvkk",
  emailDomain: "ornek.com.tr",
  hostingCountry: "Türkiye",
};

describe("hasLegalPlaceholders", () => {
  it("canlı yapılandırmada zorunlu alanların hepsi dolu: şablon uyarısı görünmez", () => {
    expect(hasLegalPlaceholders()).toBe(false);
    expect(hasLegalPlaceholders(LEGAL)).toBe(false);
  });

  it("aktarım dayanağı isteğe bağlıdır; boş olması uyarı çıkarmaz", () => {
    expect(LEGAL.hostingTransferBasis).toBe("");
    expect(hasLegalPlaceholders({ ...FILLED, hostingTransferBasis: "" } as typeof FILLED)).toBe(false);
  });

  it("tüm zorunlu alanlar doluysa false döner", () => {
    expect(hasLegalPlaceholders(FILLED)).toBe(false);
  });

  it.each(["controllerName", "emailUser", "emailDomain", "hostingCountry"] as const)(
    "yalnız %s şablon ya da boş kaldıysa yine true döner",
    (key) => {
      expect(hasLegalPlaceholders({ ...FILLED, [key]: `[${key}]` })).toBe(true);
      expect(hasLegalPlaceholders({ ...FILLED, [key]: "  " })).toBe(true);
    },
  );
});

describe("veri sorumlusu", () => {
  it("platformu kendi adına işleten gerçek kişidir", () => {
    expect(LEGAL.controllerName).toBe("Nazmi Efe Armutcu");
    expect(LEGAL.controllerKind).toBe("gerçek kişi");
  });

  it("başvuru e-postası iki parçadan birleşir; tam adres kaynakta düz metin olarak durmaz", () => {
    expect(legalEmail({ emailUser: "kvkk", emailDomain: "ornek.com.tr" })).toBe("kvkk@ornek.com.tr");
    expect(legalEmail()).toBe(`${LEGAL.emailUser}@${LEGAL.emailDomain}`);
    expect(LEGAL.emailDomain).toBe("gmail.com");
    expect(JSON.stringify(LEGAL)).not.toContain("@");
  });

  it("adres, KEP ve VERBİS yayımlanmaz: boş alanlar hiç yazılmaz", () => {
    expect(optionalControllerDetails()).toEqual([]);
  });

  it("isteğe bağlı alanlar doldurulursa gösterilir", () => {
    expect(optionalControllerDetails({ address: " Örnek Mah. 1 ", kep: "", verbisNo: "123" })).toEqual([
      "Adres: Örnek Mah. 1",
      "VERBİS kayıt numarası: 123",
    ]);
  });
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
