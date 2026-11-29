import type { MetadataRoute } from "next";

/** Telefonda "Ana ekrana ekle" ile uygulama gibi açılması için web uygulaması bildirimi. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "ProBuddy · Sınırları aşan ekipler",
    short_name: "ProBuddy",
    description: "Doğrulanmış üniversite öğrencileri ve mezunları için proje paylaşma ve ekip kurma platformu.",
    lang: "tr",
    start_url: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#ffffff",
    icons: [
      { src: "/icon.png", sizes: "192x192", type: "image/png" },
      { src: "/apple-icon.png", sizes: "180x180", type: "image/png" },
    ],
  };
}
