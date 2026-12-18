import { describe, expect, it } from "vitest";
import { findBarcode, findTckn, normalizeBarcode, normalizeTckn, readDocumentIdentifiers } from "./identifiers";

// Kontrol haneleri algoritmayla üretilmiş, gerçek kişiye ait olmayan test numarası.
const VALID_TCKN = "10000000146";

describe("normalizeBarcode", () => {
  it("boşlukları atar ve büyütür", () => {
    expect(normalizeBarcode(" yok-1234 abcd-5678 ")).toBe("YOK-1234ABCD-5678");
  });

  it("küçük i harfini Türkçe İ'ye çevirmez", () => {
    expect(normalizeBarcode("test-ogrenci-0001")).toBe("TEST-OGRENCI-0001");
  });

  it("yalnız harften oluşan YÖK barkodunu kabul eder", () => {
    expect(normalizeBarcode("yokogabcdefghijkl")).toBe("YOKOGABCDEFGHIJKL");
  });

  it("çok kısa, çok uzun ya da yabancı karakterli girdiyi reddeder", () => {
    expect(normalizeBarcode("AB12")).toBeNull();
    expect(normalizeBarcode("A1".repeat(26))).toBeNull();
    expect(normalizeBarcode("ABCD1234<script>")).toBeNull();
  });
});

describe("normalizeTckn", () => {
  it("geçerli numarayı kabul eder", () => {
    expect(normalizeTckn(VALID_TCKN)).toBe(VALID_TCKN);
    expect(normalizeTckn(" 100 000 001 46 ")).toBe(VALID_TCKN);
  });

  it("kontrol hanesi tutmayan, 0 ile başlayan ya da eksik numarayı reddeder", () => {
    expect(normalizeTckn("10000000147")).toBeNull();
    expect(normalizeTckn("00000000146")).toBeNull();
    expect(normalizeTckn("1000000014")).toBeNull();
    expect(normalizeTckn("1000000014a")).toBeNull();
  });
});

// Kontrol haneleri tutan ikinci test numarası (gerçek kişiye ait değil).
const OTHER_TCKN = "12345678950";

/** e-Devlet YÖK öğrenci belgesine benzer metin (PDF metin katmanı gibi satır satır). */
function studentCertificate(extra = ""): string {
  return [
    "T.C.",
    "YÜKSEKÖĞRETİM KURULU BAŞKANLIĞI",
    "ÖĞRENCİ BELGESİ",
    `T.C. Kimlik No ${VALID_TCKN}`,
    "Adı Soyadı AYŞE NUR YILMAZ",
    "Üniversite ORTA DOĞU TEKNİK ÜNİVERSİTESİ",
    "Öğrenci No 2021123456",
    "Program BİLGİSAYAR MÜHENDİSLİĞİ (ENGLISH)",
    "Belgenin doğruluğunu https://www.turkiye.gov.tr/belge-dogrulama adresinden kontrol edebilirsiniz.",
    "Barkod Numarası: YOKOB1234ABCD5678",
    extra,
  ].join("\n");
}

describe("findBarcode", () => {
  it("etiketin ardındaki barkodu bulur", () => {
    expect(findBarcode(studentCertificate())).toBe("YOKOB1234ABCD5678");
  });

  it("etiket olmasa da YOK önekli barkodu bulur; harften oluşan YÖK barkodu da olur", () => {
    expect(findBarcode("ÖĞRENCİ BELGESİ\nYOKOBQWERTYUIOPAS\nANKARA")).toBe("YOKOBQWERTYUIOPAS");
  });

  it("etiketin ardında boşlukla bölünmüş barkodu birleştirir", () => {
    expect(findBarcode("Barkod: TEST-OGRENCI 0001\nBelge Tarihi 01.12.2026")).toBe("TEST-OGRENCI0001");
  });

  it("öğrenci no, T.C. no ve büyük harfli İngilizce kelimeleri barkod saymaz", () => {
    expect(findBarcode(`ENGINEERING ${VALID_TCKN} 2021123456 UNIVERSITY`)).toBeNull();
  });

  it("etiketsiz ve YOK önekisiz tek bir kodu (ör. belge no) barkod saymaz", () => {
    expect(findBarcode("Belge No AB12CD34EF\nTarih 01.12.2026")).toBeNull();
  });

  it("aynı güçte iki farklı aday varsa tahmin etmez", () => {
    expect(findBarcode("YOKOB1111AAAA2222\nYOKOB3333BBBB4444")).toBeNull();
  });

  it("etikete yakın aday, uzaktaki YOK önekli adaya üstün gelir", () => {
    const text = `YOKOB9999ZZZZ8888 ${"x".repeat(200)} Barkod: YOKOB1234ABCD5678`;
    expect(findBarcode(text)).toBe("YOKOB1234ABCD5678");
  });
});

describe("findTckn", () => {
  it("kontrol hanesi tutan numarayı bulur", () => {
    expect(findTckn(studentCertificate())).toBe(VALID_TCKN);
  });

  it("kontrol hanesi tutmayan 11 haneli sayıları yok sayar", () => {
    expect(findTckn("Telefon 10000000147 Numara 12345678901")).toBeNull();
  });

  it("birden çok geçerli numara varsa Kimlik etiketine yakın olanı seçer (Türkçe büyük İ dahil)", () => {
    expect(findTckn(`Referans ${OTHER_TCKN}\nT.C. KİMLİK NO: ${VALID_TCKN}`)).toBe(VALID_TCKN);
  });

  it("etiket yoksa ve birden çok geçerli numara varsa tahmin etmez", () => {
    expect(findTckn(`${OTHER_TCKN} ve ${VALID_TCKN}`)).toBeNull();
  });
});

describe("readDocumentIdentifiers", () => {
  it("belgeden ikisini birlikte okur", () => {
    expect(readDocumentIdentifiers(studentCertificate())).toEqual({ barcode: "YOKOB1234ABCD5678", tckn: VALID_TCKN });
  });

  it("başka bir belgede (barkodsuz) barkodu boş bırakır", () => {
    expect(readDocumentIdentifiers("Transkript\nNot ortalaması 3,42").barcode).toBeNull();
  });
});

describe("findBarcode etiket biçimleri", () => {
  it.each(["Barkod No: YOKOB 1234 ABCD 5678", "BARKOD NUMARASI YOKOB 1234 ABCD 5678", "Barkod: YOKOB-1234-ABCD-5678"])(
    "%s",
    (line) => {
      expect(findBarcode(`ÖĞRENCİ BELGESİ\n${line}\nANKARA`)).toMatch(/^YOKOB-?1234-?ABCD-?5678$/);
    },
  );
});
