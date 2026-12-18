import type { NextConfig } from "next";
import { STATIC_SECURITY_HEADERS } from "./src/lib/security-headers";

const nextConfig: NextConfig = {
  serverExternalPackages: ["tesseract.js", "unpdf"],
  // "X-Powered-By: Next.js" başlığı gönderilmez (sürüm/altyapı bilgisi sızdırmaz).
  poweredByHeader: false,
  experimental: {
    // İstemci yönlendirici önbelleği: ziyaret edilen sayfa 30 sn, menünün önceden çektiği sayfa 3 dk yeniden
    // sunucuya gidilmeden açılır. Sunucu eylemleri (revalidatePath), yeni mesaj/bildirim ve uzun aradan sonra
    // sekmeye dönüş önbelleği temizler (bottom-nav.tsx).
    staleTimes: { dynamic: 30, static: 180 },
  },
  // Sabit güvenlik başlıkları her yanıta eklenir; CSP her istekte yeni nonce ile middleware'de kurulur.
  async headers() {
    return [{ source: "/:path*", headers: [...STATIC_SECURITY_HEADERS] }];
  },
  // Eski yönetim paneli adresleri editör paneline taşındı (spec 2026-11-27 §2).
  async redirects() {
    return [
      { source: "/admin", destination: "/editor", permanent: true },
      { source: "/admin/dogrulamalar", destination: "/editor/belgeler", permanent: true },
      { source: "/admin/sikayetler", destination: "/editor/sikayetler", permanent: true },
    ];
  },
};

export default nextConfig;
