// Yasal yapılandırma (spec §6). Köşeli parantez içindeki değerler operatör tarafından
// doldurulacak veriler. Kod bunları çözemez; yayından önce gerçek bilgilerle değiştirilmeli
// ve yasal metinler avukat onayıyla yayımlanmalıdır.

// Aydınlatma metni ve rıza metinlerinin sürümü. Metin değişince artırılır.
// 2026-11-29: sunucunun bulunduğu ülke ve bu ülkeye aktarım aydınlatma metnine eklendi.
// 2026-12-02: veri sorumlusu (gerçek kişi) yazıldı; iletişim ve başvuru ayrı iletişim sayfasına taşındı.
// 2026-12-02.2: aktarım dayanağı şablon cümlesi kaldırıldı (alan boşken yazılmaz).
// 2026-12-12: herkese açık tercih edilen isim ile doğrulamada kullanılan kimlik adı ayrıldı.
// 2026-12-18: e-Devlet barkodu ve T.C. kimlik no yüklenen belgeden okunabilir (aydınlatma metni).
export const LEGAL_VERSION = "2026-12-18";

export const LEGAL = {
  // Veri sorumlusu: platformu kendi adına işleten gerçek kişi.
  controllerName: "Nazmi Efe Armutcu",
  controllerKind: "gerçek kişi",
  // KVKK başvuru e-postası. Sitede düz metin olarak geçmez: yalnız /kvkk/iletisim sayfasında, düğmeye
  // basınca görünür. Adres toplayan botlar bulamasın diye iki parça tutulur (bkz. legalEmail).
  emailUser: "nazmiefearmutcu",
  emailDomain: "gmail.com",
  // Operatör kararıyla yayımlanmayan alanlar: boş kaldıkça hiçbir sayfada gösterilmez. Gerçek kişi için KEP
  // zorunlu değildir; VERBİS kaydı yalnız yükümlülük varsa yazılır.
  address: "",
  kep: "",
  verbisNo: "",
  // Sunucunun gerçekte bulunduğu ülke ve altyapı (gizlilik ve aydınlatma metninde olgu olarak yazılır).
  // Canlı sunucu Oracle Cloud'un Frankfurt bölgesinde (eu-frankfurt-1). Sunucu taşınırsa bu iki alan
  // ve aşağıdaki aktarım dayanağı birlikte güncellenir.
  hostingCountry: "Almanya",
  hostingProvider: "Oracle Cloud Infrastructure (Frankfurt bölgesi)",
  // Barındırma için yurt dışına aktarımın hukuki dayanağı (KVKK m.9). İsteğe bağlı: boşken aydınlatma
  // metninde bu cümle hiç yazılmaz. Hukuk danışmanıyla belirlenip buraya yazılması önerilir.
  hostingTransferBasis: "",
} as const;

/** Sunucu Türkiye dışındaysa true: metinler bütün verilerin yurt dışında barındırıldığını açıkça söyler. */
export const HOSTED_ABROAD = LEGAL.hostingCountry.trim() !== "Türkiye";

/** Doluysa gösterilen isteğe bağlı veri sorumlusu bilgileri (adres, KEP, VERBİS); boşlar hiç yazılmaz. */
export function optionalControllerDetails(
  legal: { address: string; kep: string; verbisNo: string } = LEGAL,
): string[] {
  return [
    legal.address.trim() && `Adres: ${legal.address.trim()}`,
    legal.kep.trim() && `KEP: ${legal.kep.trim()}`,
    legal.verbisNo.trim() && `VERBİS kayıt numarası: ${legal.verbisNo.trim()}`,
  ].filter((item): item is string => Boolean(item));
}

/** KVKK başvuru e-postası (iki parçadan birleştirilir; düz metin olarak kaynakta durmaz). */
export function legalEmail(legal: { emailUser: string; emailDomain: string } = LEGAL): string {
  return `${legal.emailUser}@${legal.emailDomain}`;
}

// Yayından önce doldurulması zorunlu alanlar (spec §6.3). Adres, KEP, VERBİS numarası ve aktarım dayanağı
// isteğe bağlıdır; doluysa gösterilir.
const REQUIRED_OPERATOR_FIELDS = ["controllerName", "emailUser", "emailDomain", "hostingCountry"] as const;

type OperatorFields = Record<(typeof REQUIRED_OPERATOR_FIELDS)[number], string>;

/** Zorunlu operatör alanlarından biri boşsa ya da hâlâ köşeli parantezli şablon değerse true döner. */
export function hasLegalPlaceholders(legal: OperatorFields = LEGAL): boolean {
  return REQUIRED_OPERATOR_FIELDS.some((key) => {
    const value = legal[key].trim();
    return value === "" || value.startsWith("[");
  });
}

// Belge doğrulamasında maskelenmiş metni işleyen yapay zeka sağlayıcısı (spec §5.2, §6.3).
export const AI_PROVIDER = {
  name: "OpenAI",
  company: "OpenAI, L.L.C.",
  country: "Amerika Birleşik Devletleri",
} as const;

// Yapay zeka aktarım rızasının geçerli sayıldığı en eski metin sürümü. Sağlayıcı ya da alıcı ülke
// değişince güncellenir; daha eski sürümle verilmiş rıza (ör. DeepSeek/Çin) yeni aktarımı kapsamaz.
export const AI_CONSENT_MIN_VERSION = "2026-11-09";

// Yurt dışına aktarım için açık rıza beyanı (spec §4.1, birebir). Kayıt formu, /dogrulama ve
// /ayarlar aynı metni bu sabitten gösterir; metin değişirse LEGAL_VERSION artırılır.
export const AI_CONSENT_STATEMENT =
  "Maskelenmiş belge metnimin yapay zeka incelemesi için yurt dışına (OpenAI, ABD) aktarılmasına açık rıza veriyorum.";

// Saklama süreleri (gün ya da dakika).
export const MASKED_TEXT_RETENTION_DAYS = 30;
export const SESSION_DAYS = 30;
export const RESET_TOKEN_MINUTES = 60;
