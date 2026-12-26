"use client";

import { useEffect, useState } from "react";
import { Bell, BellOff, Download, Share2 } from "lucide-react";
import { androidBridge } from "@/lib/mobile-bridge";
import { ANDROID_APP, mobileAudience } from "@/config/mobile-app";
import { buttonClasses } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

function usePhone() {
  const [status, setStatus] = useState("");
  useEffect(() => {
    function update() {
      setStatus(androidBridge()?.notificationStatus?.() ?? "");
    }
    update();
    document.addEventListener("visibilitychange", update);
    window.addEventListener("focus", update);
    window.addEventListener("probuddy:notifications", update);
    return () => {
      document.removeEventListener("visibilitychange", update);
      window.removeEventListener("focus", update);
      window.removeEventListener("probuddy:notifications", update);
    };
  }, []);
  return status;
}

export function PhoneNotifications() {
  const status = usePhone();
  if (!status) return null;
  const enabled = status !== "off";
  const Icon = enabled ? Bell : BellOff;
  return (
    <Card id="telefon-bildirimleri" className="mb-4 flex flex-col gap-3 p-4">
      <div className="flex items-center gap-2">
        <Icon aria-hidden="true" className="size-5 shrink-0" />
        <h2 className="t-section text-ink">Telefon bildirimleri</h2>
      </div>
      <p className="t-body text-ink-2" role="status">
        {!enabled ? "Bildirimler kapalı. Mesajlar ve ekip davetleri için telefonda izin verebilirsin."
          : status === "push" ? "Bildirimler açık. Yeni mesaj ve davetler telefonuna iletilir."
          : status === "live" ? "Canlı bildirimler açık. ProBuddy arka planda bağlı kalıyor."
          : "Bildirimler açık. Telefonun belirli aralıklarla kontrol ediyor, bildirimler gecikebilir."}
      </p>
      <div className="flex flex-wrap gap-2">
        <button type="button" className={buttonClasses(enabled ? "secondary" : "primary")}
          onClick={() => androidBridge()?.notificationSettings?.()}>{enabled ? "Bildirim ayarları" : "İzin ver"}</button>
        {enabled && (
          <button type="button" className={buttonClasses("ghost")}
            onClick={() => androidBridge()?.testNotification?.()}>Deneme bildirimi</button>
        )}
      </div>
    </Card>
  );
}

export function PhoneShare({ label }: { label: string }) {
  const [app, setApp] = useState(false);
  useEffect(() => { setApp(!!androidBridge()?.sharePage); }, []);
  if (!app) return null;
  return (
    <button type="button" className={buttonClasses("ghost", "md", "self-start")}
      onClick={() => androidBridge()?.sharePage?.()}>
      <Share2 aria-hidden="true" className="size-4" />{label}
    </button>
  );
}

export function DownloadButton() {
  const [platform, setPlatform] = useState<"other" | "app" | "download">("download");
  useEffect(() => {
    const nav = navigator as Navigator & { userAgentData?: { mobile?: boolean } };
    if (androidBridge()) setPlatform("app");
    else if (mobileAudience(nav.userAgent, nav.maxTouchPoints, nav.userAgentData?.mobile) === "other") setPlatform("other");
  }, []);
  if (platform === "other") return (
    <p className="max-w-xs t-body text-ink-2">Bu dosya yalnızca Android’de çalışır. İndirmek için bu sayfayı Android telefonunda aç.</p>
  );
  return (
    <a href={ANDROID_APP.downloadPath} className={buttonClasses("primary", "md", "min-h-12 w-full text-[16px] sm:w-auto sm:px-6")}>
      <Download aria-hidden="true" className="size-5" />
      {platform === "app" ? "Son sürümü indir" : "Android APK’yı indir"}
    </a>
  );
}
