import { describe, expect, it } from "vitest";
import { parseAndroidRelease } from "@/lib/mobile-release";
import { ANDROID_APP, androidApkUrl, androidIntentUrl, isAndroidBrowser, mobileAudience } from "./mobile-app";

describe("mobil uygulama önerisi", () => {
  it("telefonu, tableti ve masaüstü kimliği kullanan iPad'i ayırır", () => {
    expect(mobileAudience(CHROME_ANDROID)).toBe("android");
    expect(mobileAudience("iPhone Mobile Safari")).toBe("other");
    expect(mobileAudience("iPad Safari")).toBe("other");
    expect(mobileAudience("Macintosh Safari", 5)).toBe("other");
    expect(mobileAudience("Windows Phone Android")).toBe("other");
    expect(mobileAudience("Mobile", 1)).toBe("other");
    expect(mobileAudience("Unknown", 0, true)).toBe("other");
    expect(mobileAudience("Macintosh Safari", 0)).toBeNull();
    expect(mobileAudience("Windows NT 10.0", 10)).toBeNull();
    expect(mobileAudience(CHROME_ANDROID + " ProBuddyAndroid/1.1.2", 5, true)).toBeNull();
  });
});

const CHROME_ANDROID =
  "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36";

describe("isAndroidBrowser", () => {
  it("Android tarayıcısında true, uygulamanın kendi WebView'unda ve masaüstünde false", () => {
    expect(isAndroidBrowser(CHROME_ANDROID)).toBe(true);
    expect(isAndroidBrowser(`${CHROME_ANDROID} ProBuddyAndroid/1.0.12`)).toBe(false);
    expect(isAndroidBrowser("Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0")).toBe(false);
    expect(isAndroidBrowser("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Safari/604.1")).toBe(false);
  });
});

describe("androidIntentUrl", () => {
  it("aynı sayfayı uygulamada açar; uygulama yoksa indirme sayfasına düşer", () => {
    const url = androidIntentUrl({
      host: "projearkadasim.com.tr",
      pathname: "/projeler/abc",
      search: "?sekme=roller",
      origin: "https://projearkadasim.com.tr",
    });
    expect(url).toBe(
      "intent://projearkadasim.com.tr/projeler/abc?sekme=roller#Intent;scheme=https;package=tr.com.projearkadasim;" +
        "S.browser_fallback_url=https%3A%2F%2Fprojearkadasim.com.tr%2Fuygulama;end",
    );
  });
});

describe("androidApkUrl", () => {
  it("varsayılan olarak GitHub'daki son sürüme gider; yalnız https bir adresle değiştirilebilir", () => {
    expect(androidApkUrl({})).toBe(ANDROID_APP.defaultApkUrl);
    expect(androidApkUrl({ ANDROID_APK_URL: "https://ornek.com/probuddy.apk" })).toBe("https://ornek.com/probuddy.apk");
    expect(androidApkUrl({ ANDROID_APK_URL: "javascript:alert(1)" })).toBe(ANDROID_APP.defaultApkUrl);
  });
});

describe("parseAndroidRelease", () => {
  it("sürüm, boyut, tarih ve SHA-256 özetini okur", () => {
    const sha = "a".repeat(64);
    expect(
      parseAndroidRelease({
        name: "ProBuddy Android 1.0.12",
        tag_name: "android-v1.0.12",
        body: `Kurulum ...\n\nSHA-256: \`${sha}\``,
        published_at: "2026-12-18T10:00:00Z",
        assets: [{ name: "probuddy.apk.sha256", size: 80 }, { name: "probuddy.apk", size: 3_500_000 }],
      }),
    ).toEqual({ version: "1.0.12", publishedAt: new Date("2026-12-18T10:00:00Z"), sizeBytes: 3_500_000, sha256: sha });
  });

  it("APK'sı olmayan sürümde null döner", () => {
    expect(parseAndroidRelease({ name: "x", assets: [] })).toBeNull();
  });
});
