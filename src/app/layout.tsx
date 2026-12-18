import type { Metadata, Viewport } from "next";
import { connection } from "next/server";
import { Inter, JetBrains_Mono, Plus_Jakarta_Sans } from "next/font/google";
import { AppInstallPrompt } from "@/components/mobile/app-install-prompt";
import { publicSiteUrl } from "@/lib/site-url";
import "./globals.css";

// Gövde Inter, başlıklar Plus Jakarta Sans, tarih ve sayılar JetBrains Mono.
const inter = Inter({ subsets: ["latin", "latin-ext"], variable: "--font-inter", display: "swap" });
const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin", "latin-ext"],
  weight: ["600", "700", "800"],
  variable: "--font-jakarta",
  display: "swap",
});
const jetbrains = JetBrains_Mono({
  subsets: ["latin", "latin-ext"],
  weight: ["400", "500", "600"],
  variable: "--font-jetbrains",
  display: "swap",
});

const SLOGAN = "Sınırları aşan ekipler.";
const DESCRIPTION =
  "Doğrulanmış üniversite öğrencileri ve mezunları için proje paylaşma ve ekip kurma platformu.";

export const metadata: Metadata = {
  // Paylaşım önizlemelerindeki (og:image, og:url) mutlak adresler sitenin gerçek adresinden kurulur.
  metadataBase: siteUrl(),
  applicationName: "ProBuddy",
  title: {
    template: "%s · ProBuddy",
    default: `ProBuddy · ${SLOGAN}`,
  },
  description: `${SLOGAN} ${DESCRIPTION}`,
  openGraph: {
    type: "website",
    locale: "tr_TR",
    siteName: "ProBuddy",
    title: `ProBuddy · ${SLOGAN}`,
    description: DESCRIPTION,
  },
  twitter: {
    card: "summary_large_image",
    title: `ProBuddy · ${SLOGAN}`,
    description: DESCRIPTION,
  },
  appleWebApp: { title: "ProBuddy", statusBarStyle: "default" },
};

/** `APP_URL` geçerli bir adresse onu, değilse yerel geliştirme adresini döner. */
function siteUrl(): URL {
  return new URL(publicSiteUrl() ?? "http://localhost:3000");
}

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  colorScheme: "light",
  themeColor: "#ffffff",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  // Her sayfa istek anında çizilir: içerik güvenlik politikasının nonce'u her istekte yenidir ve Next.js onu
  // yalnız istek anında betiklere ekleyebilir (önceden çizilmiş sayfadaki betikler CSP'ye takılırdı).
  await connection();
  return (
    // Yazı tipi değişkeni <html> üzerinde durur: Tailwind'in temel stili yazı tipini kökte okur.
    <html lang="tr" className={`${inter.variable} ${jakarta.variable} ${jetbrains.variable}`}>
      <body className="bg-paper text-ink antialiased">
        {children}
        <AppInstallPrompt />
      </body>
    </html>
  );
}
