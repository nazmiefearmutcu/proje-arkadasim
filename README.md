# ProBuddy

> **Sınırları aşan ekipler.**

ProBuddy (Proje arkadaşını bul), Türkiye'de üniversite okuyan veya mezun olmuş kişilerin proje paylaşıp projelere
katılabildiği, telefonda rahat kullanılan bir web uygulamasıdır. Herkes projeleri gezebilir; proje
paylaşmak, başvurmak, takip etmek ve mesajlaşmak için hesabın belge ile doğrulanmış olması gerekir.
Belge doğrulaması, öğrenci ya da mezuniyet belgesinin yerel olarak okunup maskelenmesiyle yapılır.

Disiplinlerarası ekip kurmak, kişinin kendi bölümü ve çevresiyle sınırlı kalmadan doğru proje arkadaşını
bulmasını kolaylaştırmak amaçlanır. Ayrıntılı tasarım için `docs/superpowers/specs/2026-11-08-proje-arkadasim-design.md`
dosyasına (Türkçe) bakın.

## Özellikler

- Kayıtta ve Ayarlar’da tercih edilen isim seçilir. İsim seçmemiş hesaplarda kullanıcı adı görünür. Kimlikteki ad ve soyad yalnızca belge doğrulamasında istenir.
- Misafir kullanıcılar projeleri listeleyebilir, filtreleyebilir ve detaylarını görebilir.
- Belge doğrulama: PDF (e-Devlet öğrenci belgesi, YÖK mezun belgesi) ya da fotoğraf yükleme, canlı adım göstergesi, sonuç ve tekrar deneme.
- Proje paylaşma: kategori, aşama, çalışma şekli, şehir, etiketler ve 1–6 arası aranan rol (disiplin grubu ve kişi sayısıyla).
- Katılma başvurusu, proje sahibi için başvuru yönetimi, davet gönderme ve kabul/ret.
- Ana sayfada yalnızca takip edilenlerin projeleri; tanıştırma önerileri (Network).
- Takip, engelleme, şikayet ve editör paneli (`/editor`: belge onayı, içerik denetimi, şikayetler).
- Mesaj isteği akışı: takip edilmeyen birine ilk mesaj istek olarak gider, kabul edilene kadar ikinci mesaj gönderilemez.
- Türkçe duyarsız arama (kişi ve proje), kişiye özel arama önerileri.
- KVKK hakları: verilerini indirme (JSON), açık rızayı geri alma, hesabı kalıcı silme.
- İsteğe bağlı iki adımlı doğrulama (Ayarlar): doğrulama uygulaması kodu (TOTP) ve tek kullanımlık kurtarma kodları.
- Yayına hazırlık: bağlantı paylaşım önizlemesi (Open Graph görseli `src/app/opengraph-image.png`), telefonda ana ekrana
  eklenebilen web uygulaması bildirimi (`/manifest.webmanifest`), arama motorları için `/robots.txt` ve `/sitemap.xml`
  (adresler `APP_URL` değerinden kurulur), açılış sayfasında yasal bağlantılı alt bilgi.

## Teknoloji

- Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS 4
- Prisma 6 ile SQLite (PostgreSQL'e geçişe uygun şema)
- zod 4 (doğrulama), Node'un yerleşik `crypto.scrypt` (şifre özeti)
- `unpdf` (PDF metin katmanı), `tesseract.js` (görsel OCR), `openai` SDK (OpenAI; isteğe bağlı olarak DeepSeek'in OpenAI uyumlu uç noktası)
- `nodemailer` (SMTP; yoksa e-postalar konsola yazılır), `lucide-react`
- Vitest 5 (birim ve entegrasyon testleri)

## Kurulum

Gereksinimler: **Node 24** ve npm 11.

```bash
# 1. Bağımlılıkları kur (postinstall adımında Prisma istemcisi üretilir)
npm install

# 2. Ortam dosyasını oluştur
cp .env.example .env          # Windows PowerShell: Copy-Item .env.example .env

# 3. Gizli biberi üret ve .env içindeki DOC_HASH_PEPPER değerine yapıştır
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"

# 4. Veritabanını oluştur (prisma/dev.db). Veritabanı yeni oluşturulduğu için Prisma tohumu
#    (demo verisi) kendiliğinden çalıştırır.
npx prisma migrate dev

# 5. Geliştirme sunucusunu başlat
npm run dev
```

Tarayıcıda `http://localhost:3000` adresini açın. Telefon görünümünü denemek için tarayıcı geliştirici
araçlarında 375 px genişlik seçin.

Veritabanı önceden varsa tohum kendiliğinden çalışmaz: boş veritabanına `npm run seed` ile yükleyin. Demo
verisini sonradan silip yeniden yüklemek için `npm run seed -- --wipe` çalıştırın. Tohum yalnız geliştirme
içindir ve **tüm tabloları siler**; veritabanında kullanıcı varsa `--wipe` olmadan çalışmaz.

Belge doğrulaması geliştirmede `VERIFIER_PROVIDER="mock"` ile çalışır; gerçek bir yapay zeka
incelemesi için bkz. [Belge doğrulama nasıl çalışır](#belge-doğrulama-nasıl-çalışır).

`SMTP_URL` boşken e-postalar gönderilmez, konsola yazılır. Gövdedeki jetonlar gizlenir; şifre sıfırlama
bağlantısı ise yerelde `/sifremi-unuttum` sayfasından `/sifre-sifirla/...` sayfasına kadar akış denenebilsin
diye ayrı bir `Geliştirme bağlantısı:` satırında tam yazılır. Üretimde ya da SMTP ile gönderimde bağlantı
hiçbir yere yazılmaz.

Fotoğraf yüklemelerinin OCR'ı için tesseract dil verisi (`tur` ve `eng`) ilk fotoğrafta
`cdn.jsdelivr.net` adresinden bir kez indirilir ve `storage/tessdata` klasörüne (ya da
`TESSDATA_LANG_PATH`) yazılır. Dışarıya HTTP erişimi olmayan bir makinede `tur.traineddata` ve
`eng.traineddata` dosyalarını bu klasöre önceden koyun; aksi hâlde fotoğraf yüklemeleri okunamaz.

## Demo hesaplar

Tohum (yeni veritabanında `npx prisma migrate dev`, `npm run db:reset` ya da `npm run seed -- --wipe`)
aşağıdaki hesapları oluşturur. Tüm parolalar yalnız yerel geliştirme içindir ve `.env.example` dosyasındadır:
yönetici için `SEED_ADMIN_PASSWORD`, diğer hesaplar için `SEED_USER_PASSWORD`. Parolalar bu README'de ya da
tohum çıktısında yazılmaz. Bu parolalar herkese açık olduğu için tohum üretimde kullanılmaz.

| Hesap | E-posta | Durum | Not |
|---|---|---|---|
| Editör | `admin@proje-arkadasim.local` (`SEED_ADMIN_EMAIL`) | ADMIN (öğrenci hesabı değil) | Editör paneli (`/editor`) |
| Demo kullanıcı: Elif Yılmaz | `elif.yilmaz@ornek.edu.tr` | Doğrulanmış, İşletme, Ege Üniversitesi | Bildirimli ve davetli demo hesabı; açık proje sahibi; bir sohbet ve bir mesaj isteği |
| Doğrulanmış kullanıcılar | `<kullanıcı-adı>@ornek.edu.tr` (16 kişi) | Doğrulanmış | Kişi arama, takip, mesajlaşma |
| Doğrulanmamış | `yeni.kullanici@ornek.edu.tr` | Doğrulanmadı | Doğrulama sayfasına yönlendirilir |
| Manuel incelemede | `oguz.tuna@ornek.edu.tr` | Manuel inceleme | Yönetici kuyruğunda görünür |

Tohum ayrıca 12 proje, bekleyen katılma başvuruları ve davetler, iki aktif sohbet (biri demo kullanıcıda, son mesajı
okunmamış), bir mesaj isteği ve açık bir şikayet üretir.

## Ortam değişkenleri

Tüm değişkenler `.env` dosyasında tanımlanır. `.env` git'e eklenmez; yalnız `.env.example` paylaşılır.
`.env.example` aşağıdaki değişkenlerin hepsini listeler; isteğe bağlı olanlar (`OPENAI_REASONING_EFFORT`, `DEEPSEEK_*`, `AVATAR_DIR`,
`TESSDATA_LANG_PATH`, `SEED_ALLOW_PRODUCTION`) yorum satırı olarak durur. `NODE_ENV` orada yoktur: `next build`
ve `next start` onu `production` yapar; `npm run seed` gibi betiklerde ise kabukta ayrıca tanımlanmadıkça boştur.

| Değişken | Zorunlu | Açıklama |
|---|---|---|
| `DATABASE_URL` | Evet | Veritabanı adresi. Varsayılan `file:./dev.db` (SQLite, `prisma/` klasörüne göre). |
| `DOC_HASH_PEPPER` | Evet | Belge özetlerinin (HMAC-SHA256) gizli biberi. Tanımlı değilse belge yükleme `ERROR` döner. Değişirse eski özetler eşleşmez. |
| `VERIFICATION_MODE` | Hayır | `editor` (varsayılan): yüklenen her belge editörün onayına gider, yapay zeka çağrılmaz, yurt dışı aktarım rızası sorulmaz. `ai`: yapay zeka ön incelemesi ve otomatik onay açılır. |
| `EDEVLET_VERIFICATION` | Hayır | e-Devlet barkoduyla anında doğrulama. `off` kapatır; varsayılan açık. Kullanıcı barkodu ve T.C. kimlik noyu girer, sistem belgeyi e-Devlet Barkodlu Belge Doğrulama hizmetine sorar. |
| `EDEVLET_CLIENT` | Hayır | Yalnız geliştirmede `mock`: e-Devlet yerine sahte istemci (`TEST-OGRENCI-...` barkodları). Üretimde etkisizdir. |
| `VERIFIER_PROVIDER` | Evet | Belge inceleyicisi: `mock` (yalnız geliştirme), `openai` (varsayılan) ya da `deepseek`. Tanınmayan değerde otomatik onay verilmez. |
| `OPENAI_API_KEY` | Gerçek AI için | OpenAI API anahtarı. Boşsa AI incelemesi çağrılmaz; belgeler manuel incelemeye düşer. |
| `OPENAI_MODEL` | Hayır | Model adı. Varsayılan `gpt-5.6-luna`. |
| `OPENAI_REASONING_EFFORT` | Hayır | `minimal`, `low` (varsayılan), `medium` ya da `high`. 20 saniyelik süre sınırı için düşük tutun. |
| `DEEPSEEK_API_KEY` | Hayır | Yalnız `VERIFIER_PROVIDER=deepseek` iken. Bu durumda `src/config/legal.ts` içindeki `AI_PROVIDER` ve rıza metni de değiştirilmelidir. |
| `DEEPSEEK_MODEL` | Hayır | Model adı. Varsayılan `deepseek-flash`. |
| `DEEPSEEK_BASE_URL` | Hayır | OpenAI uyumlu uç nokta. Varsayılan `https://api.deepseek.com`. |
| `DEEPSEEK_THINKING` | Hayır | `enabled` ya da `disabled` değerleriyle DeepSeek'in düşünme modunu açıp kapatır. Boşsa istekte gönderilmez. |
| `APP_URL` | Üretimde evet | Uygulamanın dışarıdan erişilen adresi (ör. `https://proje-arkadasim.com.tr`). Şifre sıfırlama bağlantıları yalnız bu değerden kurulur; istek başlıklarından türetilmez. Üretimde boşsa sıfırlama bağlantısı gönderilmez ve sunucu günlüğüne `APP_URL tanımlı değil` yazılır. Geliştirmede varsayılan `http://localhost:3000`. |
| `SMTP_URL` | Üretimde evet | Örnek: `smtp://kullanici:parola@sunucu:587`. Üretimde boşsa e-posta gönderilemez. Geliştirmede boşsa e-postalar konsola yazılır (gövde gizli, sıfırlama bağlantısı ayrı satırda tam). |
| `MAIL_FROM` | Hayır | Giden e-postalarda görünen gönderen adresi. |
| `LOGIN_LOG_RETENTION_DAYS` | Hayır | Giriş kayıtlarının (IP, zaman, tarayıcı) saklanma süresi, gün. Varsayılan 365. |
| `TRUST_PROXY` | Hayır | Ters vekil (reverse proxy) arkasındaysa `true` yapın; yalnız o zaman `x-forwarded-for` okunur. Varsayılan `false`. |
| `AVATAR_DIR` | Hayır | Profil resimlerinin klasörü. Varsayılan `storage/avatars`. Üretimde kalıcı bir diskte olmalıdır; geçici dosya sisteminde resimler yeniden başlatmada kaybolur. |
| `TESSDATA_LANG_PATH` | Hayır | Fotoğraf OCR'ı için tesseract dil verisinin (`tur`, `eng`) tutulduğu klasör. Varsayılan `storage/tessdata`. Dosyalar yoksa ilk fotoğrafta `cdn.jsdelivr.net` adresinden bir kez indirilir; dışarıya HTTP erişimi olmayan sunucuda `tur.traineddata` ve `eng.traineddata` dosyalarını bu klasöre önceden koyun. |
| `NODE_ENV` | Hayır | `production` ortamında `mock` sağlayıcı ve `.env.example`'daki tohum parolaları reddedilir, `APP_URL` ve `SMTP_URL` zorunlu olur, çerezler Secure olur. |
| `SEED_ADMIN_EMAIL` | Tohum için | Tohumda oluşturulan yöneticinin e-postası (yalnız geliştirme). |
| `SEED_ADMIN_PASSWORD` | Tohum için | Tohumdaki yöneticinin parolası (yalnız geliştirme). |
| `SEED_USER_PASSWORD` | Tohum için | Tohumdaki örnek kullanıcıların ortak parolası (yalnız geliştirme). |
| `SEED_ALLOW_PRODUCTION` | Hayır | `true` değilse tohum `NODE_ENV=production` ortamında hiç çalışmaz. **Üretim veritabanında tohum çalıştırmayın:** tohum tüm tabloları siler ve demo hesapları açar. Editör hesabı için bu değişkeni değil, `npm run editor -- <e-posta>` komutunu kullanın. |

`DOC_HASH_PEPPER` üretmek için: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`.

Yönetici yetkisi yalnız kullanıcının `role = ADMIN` olmasıyla verilir; bunu sağlayan bir ortam değişkeni
yoktur.

## Belge doğrulama nasıl çalışır

Yükleme `POST /api/verification` üzerinden tek bir istekte tamamlanır; belge bellekte işlenir ve diske ya da veritabanına yazılmaz.

1. **Alım:** Oturum, deneme sınırı (24 saatte 5), boyut (en fazla 10 MB) ve dosyanın gerçek başlangıç baytları kontrol edilir (`%PDF`, JPEG, PNG, WebP). Uzantı ve MIME türüne güvenilmez. Okunamayan dosyayla (bozuk ya da desteklenmeyen dosya, metinsiz PDF, okunamayan fotoğraf) biten yüklemeler 5'lik deneme sınırına sayılmaz; bunlar için ayrı bir sınır vardır: 24 saatte en fazla 20.
2. **Özet:** `HMAC-SHA256(DOC_HASH_PEPPER, dosya baytları)`. Aynı belge başka bir hesapta onaylıysa belge reddedilir.
3. **Yerel metin çıkarımı:** PDF metin katmanı `unpdf` ile okunur; PDF en fazla 5 sayfa olabilir, daha uzun PDF'ler ayrıştırılmadan reddedilir. Metin çok kısaysa (taranmış PDF) kullanıcıdan fotoğraf ya da e-Devlet PDF'i istenir. Görseller `tesseract.js` ile yerelde OCR'dan geçer; çok büyük çözünürlüklü görseller OCR'a alınmadan reddedilir (görsel boyutu sınırı). OCR yereldir, ancak dil verisi (`tur`, `eng`) ilk kullanımda `cdn.jsdelivr.net` adresinden bir kez indirilir ve `storage/tessdata` (ya da `TESSDATA_LANG_PATH`) klasöründe saklanır; bu indirmede belge içeriği hiçbir yere gönderilmez.
4. **Ad eşleştirme:** Doğrulama ekranında girilen ad ve soyad belgede aranır. Soyadın bütün parçaları ve adın en az bir parçası bulunmalıdır; OCR için uzun parçalarda 1 harf farkı tolere edilir.
5. **Yerel maskeleme (yurt dışına çıkmadan önce):** TCKN benzeri 11 haneli sayılar, etiketli değerler (baba adı, ana adı, doğum yeri ve tarihi, öğrenci numarası, uyruk, adres, telefon, e-posta, seri no, barkod, kimlik no), doğrulamada girilen ad ve soyad, "Adı Soyadı" değeri, e-posta, telefon, IBAN ve kalan uzun sayılar maskelenir. 4 haneli yıllar ve gg.aa.yyyy tarihleri korunur. Çıktı en fazla 6000 karakterdir.
6. **Yapay zeka incelemesi (yalnız açık rıza varsa):** Yalnızca maskelenmiş metin ve kişisel olmayan PDF meta sinyalleri gönderilir. Görsel ya da dosya asla gönderilmez. Yanıt `zod` ile doğrulanır; geçersizse işlem hata sayılır. Zaman aşımı 20 saniye, boş yanıtta bir kez tekrar.
7. **Karar:** Sıra ile: özet başka hesapta onaylı → reddet; aynı belge bu hesap için yöneticice reddedilmiş ya da geri alınmışsa asla otomatik onay yok (manuel inceleme); AI çağrılamadı, rıza yok, yanıt geçersiz ya da anahtar yok → **manuel incelemeye al**; belge öğrenci ya da mezun belgesi değil → reddet; ad eşleşmiyor → PDF ise reddet, OCR ise manuel inceleme; yabancı kurum → manuel inceleme; öğrenci belgesi 6 aydan eski → reddet; güven ≥ 0,85 ve ciddi kırmızı bayrak yoksa onay.
8. **Kayıt:** Sonuç, kaynak, ad eşleşmesi, AI gerekçesi, çıkarılan eğitim alanları ve süre saklanır. Maskeli metin yalnız manuel incelemede tutulur ve en geç 30 gün içinde silinir.

**Kural:** AI hata verirse, anahtar yoksa ya da yanıt geçersizse belge **asla otomatik onaylanmaz**; manuel incelemeye düşer.

**Sağlayıcılar:**
- `mock`: yalnız `NODE_ENV !== "production"` iken çalışır. Maskeli metindeki anahtar kelimelerden deterministik bir sonuç üretir; yerel test ve tohum için kullanılır.
- `openai`: üretim varsayılanıdır (`gpt-5.6-luna`). `OPENAI_API_KEY` gerekir.
- `deepseek`: isteğe bağlı. `DEEPSEEK_API_KEY` gerekir; alıcı ülke Çin olduğu için rıza metni ve aydınlatma metni güncellenmelidir.

**Bilinen sınır:** Yapay zeka incelemesi belgenin tutarlılığını ve makulluğunu denetler; kriptografik gerçekliğini kanıtlayamaz. Riskleri azaltan önlemler: PDF meta sinyalleri, aynı belgenin tekrar kullanımının engellenmesi, ad eşleşmesi, tarih güncelliği, deneme sınırı, şikayet ve yönetici geri alma. Gerçekliği kesin kanıtlayan yol e-Devlet belgesiyle doğrulamadır (aşağıda).

### e-Devlet belgesiyle anında doğrulama

Doğrulama sayfası önce e-Devlet'in belge alma sayfalarına doğrudan bağlantı verir (YÖK öğrenci belgesi:
`turkiye.gov.tr/yok-ogrenci-belgesi-sorgulama`, mezun belgesi: `turkiye.gov.tr/yuksekogretim-mezun-belgesi-sorgulama`).
Kullanıcı indirdiği PDF'i yükler (`POST /api/verification/edevlet`); **barkod ve T.C. kimlik no belgeden okunur**,
kullanıcı yazmaz (`src/lib/verification/edevlet/identifiers.ts`):

- PDF'in metin katmanından barkod ("Barkod" etiketi, YÖK öneki ve barkod biçimiyle puanlanır; belirsizse tahmin
  edilmez) ve kontrol haneleri tutan T.C. kimlik no ("Kimlik" etiketine yakın olan) okunur; ikisi de bulunduysa belge
  hemen e-Devlet'in Barkodlu Belge Doğrulama hizmetine sorulur ve sonuç aynı istekte döner.
- Fotoğraftan (OCR) okunan değerler hata payı yüzünden sorgulanmadan önce forma doldurulup kullanıcıya onaylatılır:
  yanlış okunmuş bir barkodla sorgu, günlük deneme hakkını yakardı.
- Okunamayan değer için form açılır (okunan kısım dolu gelir); belgesi elinde olmayan barkodu elle de girebilir.
- Belge yalnız okunurken bellekte tutulur; T.C. kimlik no hiçbir yere yazılmaz, barkod yalnız HMAC özeti olarak
  saklanır. Kullanıcı başına saatte 10 belge okunur (PDF ayrıştırma ve OCR işlemciyi yorar).

## KVKK: uygulanan tedbirler

- Aydınlatma metni kayıt öncesinde gösterilir; metin sürümlüdür (`LEGAL_VERSION`) ve her onay `Consent` tablosunda ayrı satır olarak tutulur.
- Açık rıza ayrı ve isteğe bağlıdır; hizmet şartı değildir. Reddeden kullanıcı yerli manuel inceleme yolunu kullanır. Rıza geri alınabilir ve sonraki aktarımları durdurur.
- Veri minimizasyonu: belge dosyası saklanmaz; yapay zeka sağlayıcısına yalnızca maskeli metin gider; kimlik adı profillere, kişi aramasına veya bildirimlere dahil edilmez.
- Saklama ve imha: `npm run purge` (ve uygulama içi tetikleme) süresi geçmiş maskeli metinleri, oturumları, şifre sıfırlama jetonlarını ve giriş kayıtlarını temizler.
- İlgili kişi hakları: veriler JSON olarak indirilebilir, rıza geri alınabilir, hesap kalıcı olarak silinebilir (kayıtlara bağlı veriler cascade ile silinir; denetim kayıtları ve şikayetler kalır, kullanıcı alanları boşalır).
- Güvenlik: scrypt şifre özeti, httpOnly ve SameSite=Lax oturum çerezi (üretimde Secure), oturum jetonunun veritabanında SHA-256 özeti, değişiklik isteklerinde Origin kontrolü, hız sınırları, yönetici eylemleri için denetim kaydı (`AdminAuditLog`). Belge içeriği ve maskeli metin hiçbir zaman loglanmaz.

## Güvenlik önlemleri

- **Tarayıcı başlıkları:** Her sayfada istek başına yeni nonce'lu İçerik Güvenlik Politikası (CSP, `src/middleware.ts`):
  yalnız nonce taşıyan betikler çalışır, dışarıdan betik, eklenti (`object`), çerçeve ve başka siteye form gönderimi
  kapalıdır; site başka bir sitede çerçeve içine alınamaz (`frame-ancestors 'none'`, `X-Frame-Options: DENY`).
  Ayrıca HSTS, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy` (kamera, mikrofon, konum
  kapalı) ve `Cross-Origin-Opener-Policy` gönderilir; `X-Powered-By` gönderilmez (`src/lib/security-headers.ts`,
  `next.config.ts`). Nonce yalnız istek anında eklenebildiği için bütün sayfalar istek anında çizilir.
- **Kimlik doğrulama:** Giriş IP + e-posta başına 15 dakikada 10 deneme; ayrıca aynı IP'den farklı hesaplara 15
  dakikada 40 başarısız deneme (parola listesi saldırısı). IP başına sınır yalnız `TRUST_PROXY=true` iken (gerçek
  IP biliniyorken) uygulanır ve yalnız başarısız denemeleri sayar; kampüs ağı gibi tek IP arkasındaki kullanıcılar
  başarılı girişle birbirini kilitlemez. Hatalı girişte hesabın varlığı sızmaz (aynı mesaj, aynı süre).
- **İki adımlı doğrulama (isteğe bağlı):** Ayarlar'dan açılır (mevcut şifre ister). TOTP (RFC 6238, 6 hane, 30 sn;
  `src/lib/auth/two-factor/`), herhangi bir doğrulama uygulamasıyla çalışır. Açıkken şifre doğru girilse de oturum
  açılmaz: 10 dakika geçerli bir bekleyen giriş (`LoginChallenge`, çerez `pa_2fa`) oluşur ve `/giris/iki-adim`
  sayfasında kod istenir. Bekleyen giriş başına 5, kullanıcı başına 15 dakikada 10 ve günde 30 hatalı kod hakkı
  vardır; aynı kod ikinci kez geçmez. Sır veritabanında `TWO_FACTOR_KEY` ile AES-256-GCM şifreli durur; 10 kurtarma
  kodunun yalnız özeti tutulur ve her biri bir kez kullanılır. Kapatmak ve kodları yenilemek şifre + kod ister.
  Açılınca diğer cihazlardaki oturumlar kapanır. Telefonunu ve kodlarını kaybeden kullanıcı için sunucuda
  `npm run reset-2fa -- <e-posta>`.
- **Yetki:** Her sunucu eylemi oturumu ve sahipliği yeniden denetler (başkasının projesi, başvurusu, daveti,
  sohbeti ya da bildirimi üzerinde işlem yapılamaz); editör eylemleri `role = ADMIN` ister ve denetim kaydına yazılır.
- **Yüklemeler:** Dosya türü uzantıdan değil baytlardan belirlenir, EXIF konum/cihaz bilgisi silinir, dosya adları
  rastgeledir ve yol gezinmesi engellenir. Profil fotoğrafı (10 dakikada 20) ve proje görseli (10 dakikada 40)
  yüklemeleri kullanıcı başına sınırlıdır.
- **Dış istekler:** e-Devlet sorgusu yalnız `turkiye.gov.tr` alan adlarına HTTPS ile gider; başka adrese
  yönlendirme, büyük yanıt ve uzun süren istek reddedilir.
- **Bağımlılıklar:** Next.js içindeki `postcss` ile Prisma CLI'daki `effect` ve `deepmerge-ts`, `package.json`
  içindeki `overrides` ile aynı ana sürümün yamalı sürümlerine sabitlenir (Next.js 16 / Prisma 7'ye geçmeden).
  Next.js ya da Prisma büyük sürüm atladığında bu `overrides` kaldırılıp `npm audit` yeniden çalıştırılmalıdır.
- **Sunucu:** Uygulama kapsayıcıda root değil, ayrıcalıksız `node` kullanıcısıyla çalışır; kodu değiştiremez,
  yalnız veritabanı, yüklemeler ve Next önbelleği klasörlerine yazabilir. Çalışma imajında geliştirme paketleri
  ve derleme önbelleği yoktur. Kurulum betiği (`deploy/oracle-setup.sh`) SSH'de parola ve root girişini kapatır,
  dışarıya yalnız 22, 80 ve 443'ü açar, her gece ve her güncellemeden önce veritabanı ile yüklemeleri yedekler
  (`deploy/backup.sh`, 14 gün) ve eski Docker imajlarını temizler. Ubuntu'nun otomatik güvenlik güncellemeleri
  açıktır; çekirdek güncellemelerinin devreye girmesi için ara sıra yeniden başlatma gerekir. Yedekler aynı VM'de
  durur; ara sıra bir kopyasını dışarı alın (`deploy/ORACLE.md`).
- Çerezler yalnız zorunlu oturum çerezidir; çerez onay bandı gerekmez. Ayrıntı `/cerezler` sayfasında.

## Canlıya çıkmadan önce yapılacaklar

Bu liste operatörün (veri sorumlusunun) yapması gerekenlerdir. Kod bunların bir kısmını çözemez.

1. **Yurt dışı aktarım riski (OpenAI, ABD):** ABD için KVKK kapsamında yeterlilik kararı yoktur. 2024 değişikliğinden sonra açık rıza yalnız arızi aktarımlar için geçerlidir; her kayıtta tekrarlanan bir aktarım arızi sayılmayabilir. Uygun güvence olarak Kurul'un standart sözleşmesi imzalanıp 5 iş günü içinde Kurum'a bildirilmelidir; OpenAI'nin veri işleme sözleşmesi (DPA) ve API verisini eğitimde kullanmama taahhüdü bu süreci kolaylaştırır ama tek başına yetmez. Tasarım riski maskeleme ile azaltır; gönderilen metin takma adlı (pseudonymous) veridir. **Canlıya çıkmadan önce KVKK avukatının görüşü alınmalıdır.** Sağlayıcı değişirse `AI_PROVIDER` ve `AI_CONSENT_MIN_VERSION` güncellenir; eski rızalar otomatik olarak geçersiz sayılır ve kullanıcıdan yeniden rıza istenir.
2. Veri sorumlusu bilgileri `src/config/legal.ts` içindedir. Platform bir gerçek kişi tarafından işletilir: ad soyad ve KVKK başvuru e-postası doludur; adres, KEP ve VERBİS numarası isteğe bağlıdır ve boşken hiçbir sayfada gösterilmez. İletişim bilgisi yalnız `/kvkk/iletisim` sayfasında durur (arama motorlarına kapalı, site haritasında yok); e-posta adresi düğmeye basınca görünür ve kaynakta iki parça tutulur. Diğer yasal sayfalar bu sayfaya bağlantı verir. Zorunlu alanlardan (ad, e-posta, barındırma ülkesi) biri boş ya da köşeli parantezli kalırsa yasal sayfalarda şablon uyarısı görünür; şu an hepsi dolu. Barındırma aktarım dayanağı (`hostingTransferBasis`) isteğe bağlıdır ve boşken aydınlatma metninde yazılmaz. VERBİS kayıt yükümlülüğünü değerlendirin.
3. **Sunucunun bulunduğu ülke:** Canlı sunucu Oracle Cloud'un Frankfurt bölgesindedir (Almanya); `legal.ts` bunu olgu olarak yazar ve gizlilik, aydınlatma ve kayıt sayfaları bütün verilerin orada saklandığını söyler. Bu, platformdaki bütün kişisel verilerin yurt dışına aktarılması demektir (KVKK m.9). İki yol vardır: (a) Türkiye'de bir sunucuya taşımak (o zaman `hostingCountry` "Türkiye" yapılır ve yurt dışı barındırma cümleleri kendiliğinden kalkar), ya da (b) avukatla aktarım dayanağını belirleyip (Kurul'un yeterlilik kararı yoksa ör. standart sözleşme ve 5 iş günü içinde Kurum'a bildirim) `hostingTransferBasis` alanına yazmak.
4. 5651 sayılı Kanun kapsamındaki yükümlülükleri (yer sağlayıcılık, giriş kaydı süreleri) hukuken teyit edin.
5. Yasal metinler şablondur. Avukat onayıyla yayımlayın ve metin değişince `LEGAL_VERSION` değerini artırın.
6. Üretimde `NODE_ENV=production` kullanın; `VERIFIER_PROVIDER=mock` kullanılmaz. **Üretimde tohum (`npm run seed`) çalıştırmayın:** tohum yalnız geliştirme içindir, tüm tabloları (kullanıcılar, projeler, mesajlar, rıza ve denetim kayıtları) siler ve parolası `.env.example`'da yayımlanmış demo hesapları açar. Editör hesabını şöyle açın: sunucuda `npm run editor -- <e-posta>` çalıştırın. Komut öğrenci hesabından ayrı, tek bir editör hesabı açar (ikinci editörü reddeder; `--replace` eskisini silip yenisini açar), parola yazdırmaz; yalnız 30 dakika geçerli, tek kullanımlık bir parola belirleme bağlantısı yazdırır. Öğrenci hesabının e-postasıyla editör açılmaz.
7. `DOC_HASH_PEPPER` ve `TWO_FACTOR_KEY` değerlerini geliştirme değerinden farklı, rastgele ve gizli tutun; ikisini de yedekleyin (kurulum betiği eksik `TWO_FACTOR_KEY`'i kendisi üretir, gece yedeği ayar dosyasını da kopyalar).
8. Ters vekil arkasındaysanız `TRUST_PROXY=true` yapın; değilse bırakın.
9. `SMTP_URL` tanımlayın; üretimde SMTP olmadan şifre sıfırlama e-postası gönderilemez.
10. `APP_URL` değerini sitenin gerçek adresine ayarlayın (ör. `https://proje-arkadasim.com.tr`). Üretimde boşsa şifre sıfırlama bağlantısı hiç gönderilmez; adres istek başlıklarından türetilmez.
11. Fotoğraf OCR'ı için `tur` ve `eng` dil verisi ilk kullanımda `cdn.jsdelivr.net` adresinden indirilir ve `storage/tessdata` (ya da `TESSDATA_LANG_PATH`) klasörüne yazılır. Sunucunun dışarıya HTTP erişimi yoksa `tur.traineddata` ve `eng.traineddata` dosyalarını bu klasöre önceden koyun. Bu klasör ve `AVATAR_DIR` (varsayılan `storage/avatars`) kalıcı bir diskte olmalıdır.

## Komutlar

| Komut | Ne yapar |
|---|---|
| `npm run dev` | Geliştirme sunucusunu başlatır. |
| `npm run build` | Üretim derlemesi yapar. |
| `npm run start` | Derlenmiş uygulamayı çalıştırır. |
| `npm run lint` | ESLint çalıştırır. |
| `npm test` | Vitest testlerini bir kez çalıştırır. |
| `npm run test:watch` | Testleri izleyerek çalıştırır. |
| `npm run seed` | **Yalnız geliştirme.** Tüm tabloları siler ve demo verisini yükler. Veritabanında kullanıcı varsa çalışmaz; bilerek silip yeniden yüklemek için `npm run seed -- --wipe`. Üretimde kullanmayın. |
| `npm run editor -- <e-posta> [--replace]` | Tek editör hesabını açar ve parola belirleme bağlantısı yazdırır. |
| `npm run reset-2fa -- <e-posta>` | Bir hesabın iki adımlı doğrulamasını kapatır (telefonunu ve kurtarma kodlarını kaybeden kullanıcı için; önce hesap sahibini doğrulayın). |
| `npm run purge` | Saklama süresi geçmiş maskeli metin, oturum, sıfırlama jetonu ve giriş kaydını temizler. |
| `npm run db:migrate` | `prisma migrate dev` ile yeni migrasyon uygular ya da üretir. |
| `npm run db:reset` | Veritabanını sıfırlar, migrasyonları baştan uygular ve tohumu kendiliğinden çalıştırır (ayrıca `npm run seed` gerekmez). **Tüm veri silinir.** |

## Proje yapısı

```
src/
  app/
    (app)/          kabuklu sayfalar: ana sayfa, ağ, paylaş, mesajlar, projeler, profil, ara, bildirimler, ayarlar
    (auth)/         giriş, kayıt, şifre sıfırlama
    (editor)/       editör paneli: belgeler, içerik denetimi, şikayetler
    api/            route handler'lar: doğrulama yükleme, sayaçlar, mesaj sorgusu, dışa aktarma, avatar
  components/
    ui/             temel bileşenler (Button, Input, Card, Avatar, Sheet, Tabs, Chip ...)
    shell/          üst bar, alt menü, avatar menüsü, arama çubuğu, bildirim zili
    projects/ messaging/ social/ verification/ admin/ auth/ legal/ common/
  config/           taxonomy.ts (kategoriler, disiplin grupları, 81 il), legal.ts (veri sorumlusu, sürüm)
  lib/
    auth/           oturum, parola özeti, yetki kontrolleri (requireUser, requireVerified, requireAdmin)
    verification/   yükleme, OCR/PDF çıkarımı, ad eşleştirme, maskeleme, sağlayıcılar, karar motoru
    social/         takip, tanıştırma önerileri, ana sayfa akışı, engelleme, şikayet
    messaging/      mesaj isteği ve sohbet kuralları
    projects/       proje işlemleri, filtreler, sorgular
    search.ts, tr.ts (Türkçe katlama), json-fields.ts, notify.ts, rate-limit.ts, purge.ts
prisma/
  schema.prisma     veri modeli (SQLite)
  migrations/       SQLite migrasyonları
  seed.ts           örnek veri
scripts/
  purge.ts          npm run purge
  create-editor.ts  npm run editor -- <e-posta> [--replace]
tests/              uçtan uca benzeri entegrasyon testleri (route handler'lar, doğrulama, ana sayfa)
docs/               tasarım dokümanı (spec), tasarım sistemi, geliştirme planı ve raporları
```

## Yayınlama

Oracle Cloud Always Free üzerinde Docker + otomatik HTTPS ile tek komutluk kurulum: [deploy/ORACLE.md](deploy/ORACLE.md).

## Android uygulaması

`android/` klasöründeki Kotlin uygulaması (paket `tr.com.projearkadasim`) siteyi WebView içinde açar.
Canlı siteye bağlantı için Android 7.1.1 veya daha yeni bir sürüm ile güncel WebView ya da Chrome gerekir.

- Açılış ekranı, kenardan kenara çizim, aşağı çekip yenileme, geri tuşu, çevrimdışı "tekrar dene" ekranı.
- Belge ve görsel yüklemede telefonun kamerası ya da dosyaları (kamera izni istenmez).
- İndirmeler (KVKK veri dökümü oturum çereziyle) ve WebView'un desteklemediği işler için köprü
  (`window.ProBuddyAndroid`: kurtarma kodlarını İndirilenler'e kaydetme, panoya kopyalama; `src/lib/mobile-bridge.ts`).
- Mesaj, proje ve hesap bildirimleri `/api/me/mobile` üzerinden oturuma göre alınır.
  [Bildirimlerin teslimi ve sunucu ayarları](docs/android-notifications.md) canlı bağlantıyı, dönemsel kontrolleri
  ve isteğe bağlı Firebase kurulumunu açıklar.
- ProBuddy bağlantıları uygulamada açılır (App Links; alan adı `public/.well-known/assetlinks.json` ile doğrulanır).
  Başka sitelere, e-Devlet'e, e-postaya ve doğrulama uygulamasına giden bağlantılar sistemde açılır.
- Kullanıcı ajanına `ProBuddyAndroid/<sürüm>` eklenir; site bununla uygulamada olduğunu anlar.

**Mobil sitede uygulama önerisi** mobil ziyaretçilere yalnızca Android sürümü olduğunu belirtir.
Android tarayıcılarında APK indirme ve yüklü uygulamayı açma seçenekleri bulunur. iPhone ve iPad’de
uygulama bilgisi ve sitede devam etme seçeneği sunulur. Kart kapatılırsa üç gün gizlenir. Masaüstünde ve
uygulama içinde görünmez. `/uygulama` kurulum bilgilerini gösterir. `/indir/android` güncel APK’ya yönlendirir.

**Derleme ve yayın** için `android/` değişince GitHub Actions (`.github/workflows/android.yml`) birim testlerini çalıştırır,
APK'yı derleyip imzalar, imzanın `assetlinks.json`'daki anahtarla aynı olduğunu denetler, Android 14 emülatöründe
açıp ekran görüntüsü alır ve geçerse `android-v1.1.<n>` adıyla GitHub sürümü yayınlar. Yerel derleme için JDK 17 ve Android
SDK ile `cd android && ./gradlew assembleDebug` çalıştırılabilir.

**İmza anahtarı:** Depoda yoktur; GitHub'da `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`,
`ANDROID_KEY_PASSWORD` gizli değişkenlerinde ve operatörün bilgisayarındaki yedekte durur. Kaybolursa yüklü uygulamalar
güncellenemez. Google Play'e geçilirse Play App Signing'in parmak izi de `assetlinks.json`'a eklenmelidir.

## PostgreSQL'e geçiş

Şema SQLite'a göre yazıldı; enum ve dizi yoktur, listeler JSON metin olarak tutulur. PostgreSQL'e geçmek için:

1. `prisma/schema.prisma` içinde `datasource db` bloğunda `provider = "postgresql"` yapın.
2. `DATABASE_URL` değerini PostgreSQL bağlantı adresiyle değiştirin (`postgresql://kullanici:parola@sunucu:5432/veritabani`).
3. Mevcut `prisma/migrations` klasörü SQLite SQL'i içerir ve `migration_lock.toml` dosyası `provider = "sqlite"` değerini sabitler; klasör yerinde kalırsa bir sonraki adım P3019 hatasıyla durur. Klasörü, bir kopyası kalacak şekilde kenara taşıyın: `mv prisma/migrations prisma/migrations-sqlite` (PowerShell: `Move-Item prisma/migrations prisma/migrations-sqlite`).
4. PostgreSQL için yeni bir başlangıç migrasyonu üretin ve uygulayın: `npx prisma migrate dev --name init_postgres`. Bu komut yeni `prisma/migrations` klasörünü `provider = "postgresql"` kilidiyle oluşturur. Veritabanını bu komut oluşturduysa tohum kendiliğinden çalışır; veritabanı önceden varsa boş geliştirme veritabanına `npm run seed` ile yükleyin. Üretim veritabanında `npx prisma migrate deploy` kullanın ve tohumu çalıştırmayın.
5. Testler SQLite'a bağlıdır: `vitest.config.ts` ve `tests/global-setup.ts`, `prisma/test.db` için bir `file:` adresi kurar ve şemayı `prisma db push` ile uygular. Sağlayıcı `postgresql` olduktan sonra bu adres kabul edilmez; testleri çalıştırmak için iki dosyadaki adresi ayrı bir PostgreSQL test veritabanına çevirin. Geliştirme ya da üretim veritabanını kullanmayın: testler her testten önce tüm tabloları boşaltır.

Arama sorguları `searchText` sütununda `contains` ile çalışır; metinler Türkçe katlanmış küçük harf ASCII olarak saklandığı için PostgreSQL'de büyük/küçük harf farkı sorun olmaz.

## Testler

```bash
npm test
```

Testler `prisma/test.db` adlı ayrı bir SQLite dosyası kullanır (`vitest.config.ts`); geliştirme veritabanına dokunmaz.
`tests/global-setup.ts` test şemasını hazırlar. Kapsam:

- Birim: Türkçe katlama, maskeleme, ad eşleştirme, karar motoru, dosya imzası, tanıştırma puanlaması, arama,
  parola kuralları, oturum, e-posta gönderimi (geliştirme konsolu, üretim ve SMTP yolu), tohum korumaları.
- Yetki yönlendirmeleri: `requireUser`, `requireVerified` ve `requireAdmin` için misafirin `/giris?next=…`,
  doğrulanmamış kullanıcının `/dogrulama` adresine yönlendirilmesi ve yönetici olmayana 404 (oturum ve Next.js
  yönlendirmesi taklit edilerek).
- Belge doğrulama: `POST /api/verification` route testi yalnız HTTP sözleşmesini (Origin, oturum, gövde sınırı, form
  alanı, yanıt biçimi) taklit edilmiş bir servisle sınar. Servis testi, test içinde üretilen sentetik bir PDF ve mock
  sağlayıcıyla uçtan uca çalışır. OpenAI ve DeepSeek sağlayıcıları sahte tamamlama ve fetch yanıtlarıyla (boş içerik, geçersiz
  JSON, şema uyuşmazlığı, ağ hatası, zaman aşımı) sınanır; gerçek API çağrılmaz.
- Veritabanıyla çalışan entegrasyon testleri: kayıt, giriş ve şifre sıfırlama işlemleri, projeler, takip, engelleme
  ve şikayet, ana sayfa akışı, mesajlaşma, yönetici işlemleri (yönetici atama dahil), ayarlar ve veri dışa aktarma,
  saklama temizliği, bildirim yönlendirmesi.

Testlerde gerçek belge kullanılmaz.

Dağıtımdan önce `npm run build`, `npm run lint` ve `npm test` yeşil olmalıdır.
