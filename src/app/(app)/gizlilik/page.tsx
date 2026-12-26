import Link from "next/link";
import { HOSTED_ABROAD, LEGAL } from "@/config/legal";
import { LegalDocument, LegalList, LegalSection } from "@/components/legal/legal-document";

export const metadata = { title: "Gizlilik politikası" };

export default function Page() {
  return (
    <LegalDocument
      title="Gizlilik politikası"
      description="Verilerini nasıl koruduğumuzu ve hangi bilgileri neden kullandığımızı kısaca anlatır."
    >
      <LegalSection title="Ayrıntılı bilgi">
        <p>
          Hangi verileri hangi sebeple işlediğimizin tam listesi{" "}
          <Link href="/kvkk/aydinlatma" className="text-pen underline">
            aydınlatma metninde
          </Link>{" "}
          yer alır.
        </p>
      </LegalSection>

      <LegalSection title="Verilerini nasıl koruyoruz">
        <LegalList
          items={[
            "Şifreler düz metin olarak saklanmaz; tuzlanmış, güçlü bir özet (scrypt) olarak tutulur.",
            "Oturum anahtarları veritabanında yalnızca özet olarak tutulur. Tarayıcındaki çerez httpOnly ve SameSite=Lax olarak ayarlanır.",
            "Üretim ortamında oturum çerezi yalnızca güvenli bağlantı (HTTPS) üzerinden gönderilir.",
            "Veri değiştiren isteklerde isteğin kaynağı denetlenir.",
            "Giriş, kayıt, doğrulama ve şifre sıfırlama denemeleri hız sınırına tabidir.",
            "Yönetici işlemleri denetim kaydına yazılır.",
            "Belge içeriği, maskelenmiş metin, şifreler ve jetonlar uygulama günlüklerine yazılmaz.",
            "Belge dosyaları saklanmaz; yalnızca bellekte işlenir.",
          ]}
        />
      </LegalSection>

      <LegalSection title="Verilerin nerede tutulur">
        <p>
          Verilerin {LEGAL.hostingProvider} altyapısındaki sunucularda barındırılır (konum: {LEGAL.hostingCountry}).
          {HOSTED_ABROAD &&
            " Bu, platformda tuttuğumuz bütün kişisel verilerin yurt dışında saklandığı anlamına gelir; ayrıntılar aydınlatma metnindedir."}
        </p>
        <p>
          Belge doğrulamasında yapay zeka sağlayıcısına yalnızca açık rızan varsa ve yalnızca maskelenmiş belge metni
          gönderilir.
        </p>
      </LegalSection>

      <LegalSection title="Android bildirimleri">
        <p>
          Bildirim izni verirsen uygulama oturumun açıkken yeni etkinlikleri kontrol eder. Hızlı bildirim için
          Google Firebase Cloud Messaging kullanılabildiğinde cihazın bildirim belirteci oturumuna bağlanır.
          Google’a yalnızca güncelleme sinyali gider. Mesaj içeriği, adlar ve belge bilgileri bu sinyalde yer almaz.
          Ayrıntıları telefonun doğrudan ProBuddy’den alır.
        </p>
        <p>
          Android ayarlarından izni kapatabilirsin. Uygulama bunu algıladığında bildirim kaydını kaldırır.
          Çıkış yaptığında ilgili oturuma bağlı kayıt silinir. Canlı bağlantıyı etkinleştirirsen
          telefonun sunucuya bağlı kalır ve durum çubuğundan bağlantıyı durdurabilirsin.
        </p>
      </LegalSection>

      <LegalSection title="Çerezler">
        <p>
          Platform yalnızca zorunlu bir oturum çerezi kullanır. Ayrıntılar{" "}
          <Link href="/cerezler" className="text-pen underline">
            çerez sayfasında
          </Link>{" "}
          anlatılır.
        </p>
      </LegalSection>

      <LegalSection title="Değişiklikler">
        <p>Bu politika güncellenebilir. Güncel sürüm numarası her sayfanın üst kısmında gösterilir.</p>
      </LegalSection>
    </LegalDocument>
  );
}
