import Image from "next/image";
import { Bell, Camera, Link2, Smartphone, Share2 } from "lucide-react";
import pandaMark from "@/assets/brand/panda-mark.png";
import { DownloadButton } from "@/components/mobile/mobile-tools";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { ANDROID_APP } from "@/config/mobile-app";
import { latestAndroidRelease } from "@/lib/mobile-release";

export const metadata = {
  title: "Android uygulaması",
  description: "ProBuddy’yi Android telefonuna indir. Projelerini, başvurularını ve mesajlarını telefonundan takip et.",
};

const FEATURES = [
  { icon: Smartphone, text: "Panda simgesine basılı tutup mesajlarına, projelere veya bildirimlerine git." },
  { icon: Bell, text: "Mesaj, proje ve hesap bildirimlerini ayrı ayrı yönet. Bildirime dokununca ilgili ekran açılır." },
  { icon: Share2, text: "Bir projenin veya profilin bağlantısını telefonundaki uygulamalarla paylaş." },
  { icon: Camera, text: "Belgeni ya da proje görselini kamerayla çekip doğrudan yükle." },
  { icon: Link2, text: "Paylaşılan ProBuddy bağlantıları doğrudan uygulamada açılır." },
];

function formatSize(bytes: number): string {
  return `${(bytes / (1024 * 1024)).toFixed(1).replace(".", ",")} MB`;
}

export default async function Page() {
  const release = await latestAndroidRelease();
  const details = [
    release ? `Sürüm ${release.version}` : null,
    release?.sizeBytes ? formatSize(release.sizeBytes) : null,
    release?.publishedAt
      ? new Intl.DateTimeFormat("tr-TR", { dateStyle: "long", timeZone: "Europe/Istanbul" }).format(release.publishedAt)
      : null,
    "Android 7.1.1 ve üzeri",
  ].filter(Boolean);

  return (
    <>
      <PageHeader
        title="ProBuddy Android uygulaması"
        description="Sadece Android için. Mesajlarını, ekip davetlerini ve başvurularını telefonundan takip et."
      />
      <div className="flex flex-col gap-4">
        <Card className="flex flex-col gap-5 p-5 sm:flex-row sm:items-center">
          <div className="flex items-center gap-4 sm:flex-1">
            <div className="flex size-16 shrink-0 items-center justify-center rounded-[16px] border border-line bg-white">
              <Image src={pandaMark} alt="" className="h-11 w-auto" sizes="48px" />
            </div>
            <div className="flex flex-col gap-0.5">
              <h2 className="font-display text-[20px] leading-tight font-[700] text-ink">{ANDROID_APP.name}</h2>
              <p className="t-meta text-ink-3">{details.join(" · ")}</p>
            </div>
          </div>
          <DownloadButton />
        </Card>

        <Card className="flex flex-col gap-3 p-5">
          <h2 className="t-section text-ink">Uygulamada neler var</h2>
          <ul className="flex flex-col gap-3">
            {FEATURES.map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-start gap-3 t-body text-ink-2">
                <Icon aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-pen" />
                {text}
              </li>
            ))}
          </ul>
        </Card>

        <Card className="flex flex-col gap-3 p-5">
          <h2 className="t-section text-ink">Nasıl kurulur</h2>
          <p className="t-body text-ink-2">
            ProBuddy internet bağlantısı ve güncel Android System WebView veya Chrome gerektirir.
            Güvenli bağlantı hatası görürsen telefonunun tarihini, saatini ve sistem güncellemelerini kontrol et.
          </p>
          <ol className="flex list-decimal flex-col gap-2 pl-5 t-body text-ink-2">
            <li>Android telefonunda indirme düğmesine dokun.</li>
            <li>İndirme bitince bildirimden ya da İndirilenler klasöründen probuddy.apk dosyasını aç.</li>
            <li>Telefon izin isterse &quot;Bu kaynaktan izin ver&quot; seçeneğini aç ve geri dön.</li>
            <li>Yükle’ye dokun. Kurulumdan sonra tarayıcıya verdiğin yükleme iznini kapatabilirsin.</li>
            <li>ProBuddy’yi aç, bildirim iznini ver ve hesabına gir. Bildirimler sayfasından bir deneme bildirimi gönderebilirsin.</li>
          </ol>
          <p className="t-meta t-prose text-ink-3">
            APK doğrudan dağıtılıyor. Güncellemek için eski uygulamayı silmeden yeni sürümü yükle.
            Bildirimler gecikirse pil tasarrufu ayarlarını ve internet bağlantını kontrol et.
            Daha hızlı teslim için Bildirimler → Bildirim ayarları bölümünde varsa “Canlı bildirimleri aç”
            seçeneğini kullanabilirsin. Bu bağlantı ek pil ve veri kullanır.
          </p>
          {release?.sha256 ? (
            <p className="t-meta text-ink-3">
              Dosyanın SHA-256 özeti: <code className="break-all font-mono text-ink-2">{release.sha256}</code>
            </p>
          ) : null}
        </Card>

        <Card className="flex flex-col gap-2 p-5">
          <h2 className="t-section text-ink">iPhone kullanıyorsan</h2>
          <p className="t-body t-prose text-ink-2">
            iPhone uygulaması henüz yok. Safari&apos;de bu siteyi açıp Paylaş menüsünden &quot;Ana Ekrana Ekle&quot;yi
            seçersen ProBuddy ana ekranında uygulama gibi açılır.
          </p>
        </Card>
      </div>
    </>
  );
}
