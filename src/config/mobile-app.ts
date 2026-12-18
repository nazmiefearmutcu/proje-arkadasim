// ProBuddy Android uygulamasıyla paylaşılan sabitler. Uygulama (android/) aynı paket adını ve kullanıcı
// ajanı işaretini kullanır; değişirse iki tarafta birlikte değiştirilir.

export const ANDROID_APP = {
  name: "ProBuddy",
  packageName: "tr.com.projearkadasim",
  /** Uygulamanın WebView kullanıcı ajanına eklediği işaret: site, uygulamanın içinde olduğunu buradan anlar. */
  userAgentMarker: "ProBuddyAndroid",
  /** İndirme sayfası ve doğrudan APK adresi (sitede). */
  pagePath: "/uygulama",
  downloadPath: "/indir/android",
  /** Son sürümün APK'sı: GitHub Releases'teki en güncel sürüm (her sürümde aynı dosya adı). */
  defaultApkUrl: "https://github.com/nazmiefearmutcu/proje-arkadasim/releases/latest/download/probuddy.apk",
  releasesApi: "https://api.github.com/repos/nazmiefearmutcu/proje-arkadasim/releases/latest",
} as const;

/** APK adresi: ANDROID_APK_URL ile değiştirilebilir (ör. Google Play'e geçilince ya da kendi sunucumuz). */
export function androidApkUrl(env: Record<string, string | undefined> = process.env): string {
  const custom = env.ANDROID_APK_URL?.trim();
  return custom && /^https:\/\//.test(custom) ? custom : ANDROID_APP.defaultApkUrl;
}

/**
 * Sayfayı uygulamada açan Android intent adresi. Uygulama yüklüyse aynı sayfa uygulamada açılır; yüklü
 * değilse Chrome yedek adrese (indirme sayfası) gider.
 */
export function androidIntentUrl(location: { host: string; pathname: string; search: string; origin: string }): string {
  const fallback = encodeURIComponent(`${location.origin}${ANDROID_APP.pagePath}`);
  return (
    `intent://${location.host}${location.pathname}${location.search}` +
    `#Intent;scheme=https;package=${ANDROID_APP.packageName};S.browser_fallback_url=${fallback};end`
  );
}

/** Kullanıcı ajanı Android telefonda bir tarayıcı mı (uygulamanın kendi WebView'u değil). */
export function isAndroidBrowser(userAgent: string): boolean {
  return /Android/i.test(userAgent) && !userAgent.includes(ANDROID_APP.userAgentMarker);
}
