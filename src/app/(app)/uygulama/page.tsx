import Image from "next/image";
import { Bell, Camera, Download, Link2, Smartphone } from "lucide-react";
import pandaMark from "@/assets/brand/panda-mark.png";
import { buttonClasses } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { ANDROID_APP } from "@/config/mobile-app";
import { cn } from "@/lib/cn";
import { latestAndroidRelease } from "@/lib/mobile-release";

export const metadata = {
  title: "Android uygulaması",
  description: "ProBuddy'yi Android telefonuna indir: projeler, başvurular, mesajlar ve bildirimler cebinde.",
};

const FEATURES = [
  { icon: Smartphone, text: "Sitedeki her şey: projeler, başvurular, mesajlar, belge doğrulama ve ayarlar." },
  { icon: Bell, text: "Yeni mesaj, mesaj isteği, davet ve bildirimlerde telefon bildirimi." },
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
    "Android 7.0 ve üstü",
  ].filter(Boolean);

  return (
    <>
      <PageHeader
        title="ProBuddy Android uygulaması"
        description="Projeleri, başvuruları ve mesajları cebinden takip et; yeni bir şey olunca bildirim al."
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
          <a
            href={ANDROID_APP.downloadPath}
            className={cn(buttonClasses("primary", "md"), "h-12 w-full gap-2 text-[16px] sm:w-auto sm:px-6")}
          >
            <Download aria-hidden="true" className="size-5" />
            Uygulamayı indir
          </a>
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
          <ol className="flex list-decimal flex-col gap-2 pl-5 t-body text-ink-2">
            <li>Telefonunda &quot;Uygulamayı indir&quot;e dokun.</li>
            <li>İndirme bitince bildirimden ya da İndirilenler klasöründen probuddy.apk dosyasını aç.</li>
            <li>Telefon izin isterse &quot;Bu kaynaktan izin ver&quot; seçeneğini aç ve geri dön.</li>
            <li>&quot;Yükle&quot;ye dokun. Kurulunca ProBuddy simgesi ana ekranında olur.</li>
          </ol>
          <p className="t-meta t-prose text-ink-3">
            Uygulama henüz Google Play&apos;de değil; dosya doğrudan bu sayfadan iner. Yeni sürüm çıkınca aynı şekilde
            indirip kurman yeterli: hesabın ve oturumun yerinde kalır.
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
