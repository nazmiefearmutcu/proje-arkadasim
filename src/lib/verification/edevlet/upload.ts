// e-Devlet belgesi yükleme yolunun (/api/verification/edevlet) mesajları ve yanıt biçimi. İstemci de
// aynı tipleri kullanır; bu dosya sunucuya özgü bir şey içe aktarmaz.

export const EDEVLET_UPLOAD_MESSAGES = {
  NO_FILE: "Yüklenecek bir belge seçmedin.",
  TOO_LARGE: "Dosya 10 MB'tan büyük olamaz.",
  UNSUPPORTED: "e-Devlet'ten indirdiğin PDF belgeyi ya da belgenin fotoğrafını yükle.",
  IN_REVIEW: "Belgen zaten inceleniyor. İnceleme bitene kadar yeni belge yükleyemezsin.",
  RATE_LIMIT: "Kısa sürede çok belge yükledin. Bir saat sonra tekrar dene.",
  NOTHING_READ:
    "Belgede barkod numarası bulunamadı. e-Devlet'ten indirdiğin PDF'i olduğu gibi yükle ya da barkodu aşağıya yaz.",
  ONLY_BARCODE: "Barkodu belgeden okuduk. e-Devlet sorgusu için T.C. kimlik numaranı yaz.",
  ONLY_TCKN: "Belgede barkod numarası okunamadı. Barkodu belgenin sağ alt köşesinden aşağıya yaz.",
  PHOTO_CONFIRM: "Fotoğraftan okuduklarımızı aşağıya yazdık. Kontrol et, sonra e-Devlet'te doğrula.",
  OCR_FAILED: "Fotoğraf şu an okunamadı. Barkodu ve T.C. kimlik numaranı aşağıya yaz.",
  GENERIC: "Belge şu an işlenemedi. Birazdan tekrar dene.",
  NETWORK: "Bağlantı koptu ya da sunucu geç yanıt verdi. Tekrar dene.",
} as const;

export interface EDevletUploadResponse {
  status: "APPROVED" | "REJECTED" | "MANUAL_REVIEW" | "ERROR" | "NEEDS_INPUT";
  message: string;
  /** Belgeden okunanlar: sorgu yapılamadıysa ya da sonuç olumsuzsa form bunlarla dolar. */
  read?: { barcode: string | null; tckn: string | null };
}

/** e-Devlet'in belge alma sayfaları (YÖK öğrenci belgesi ve yükseköğretim mezun belgesi). */
export const EDEVLET_DOCUMENT_LINKS = {
  student: "https://www.turkiye.gov.tr/yok-ogrenci-belgesi-sorgulama",
  graduate: "https://www.turkiye.gov.tr/yuksekogretim-mezun-belgesi-sorgulama",
} as const;
