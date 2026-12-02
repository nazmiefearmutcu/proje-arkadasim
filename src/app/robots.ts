import type { MetadataRoute } from "next";
import { publicSiteUrl } from "@/lib/site-url";

// APP_URL çalışma anında okunur (Docker derlemesinde tanımlı değildir).
export const dynamic = "force-dynamic";

/**
 * Arama motorları yalnız herkese açık sayfaları tarar: açılış, projeler, proje ayrıntıları ve yasal
 * metinler. Hesaba bağlı sayfalar, editör paneli ve API taranmaz.
 */
export default function robots(): MetadataRoute.Robots {
  const base = publicSiteUrl();
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: [
        "/api/",
        "/editor",
        "/ayarlar",
        "/mesajlar",
        "/bildirimler",
        "/network",
        "/paylas",
        "/dogrulama",
        "/ara",
        "/sifre-sifirla/",
        "/giris/iki-adim",
      ],
    },
    ...(base ? { sitemap: `${base}/sitemap.xml` } : {}),
  };
}
