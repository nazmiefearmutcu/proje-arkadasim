"use client";

import Image from "next/image";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import pandaMark from "@/assets/brand/panda-mark.png";
import { buttonClasses } from "@/components/ui/button";
import { focusRing } from "@/components/ui/styles";
import { ANDROID_APP, androidIntentUrl, isAndroidBrowser } from "@/config/mobile-app";
import { cn } from "@/lib/cn";

const STORAGE_KEY = "pa-app-prompt-dismissed-at";
/** Kapatılınca bu kadar gün gösterilmez. */
const SNOOZE_DAYS = 3;
/** Sayfa açıldıktan sonra balonun çıkma gecikmesi (ilk çizimi geciktirmesin). */
const SHOW_DELAY_MS = 1200;
const DAY_MS = 24 * 60 * 60 * 1000;

function snoozedUntil(): number {
  try {
    return Number(window.localStorage.getItem(STORAGE_KEY) ?? 0) + SNOOZE_DAYS * DAY_MS;
  } catch {
    return 0;
  }
}

/**
 * Android telefondan siteye girenlere alttan açılan "uygulamada aç" balonu. Uygulama yüklüyse aynı sayfa
 * uygulamada açılır, değilse indirme sayfasına gidilir. "Mobil siteden devam et" ile kapanır ve 3 gün
 * gösterilmez. Uygulamanın içinde (WebView), indirme sayfasında ve masaüstünde hiç görünmez.
 */
export function AppInstallPrompt() {
  const pathname = usePathname();
  const [href, setHref] = useState<string | null>(null);
  const openRef = useRef<HTMLAnchorElement>(null);

  const dismiss = useCallback(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, String(Date.now()));
    } catch {
      // Depolama kapalıysa balon bu sayfa için kapanır, sonraki ziyarette yine çıkar.
    }
    setHref(null);
  }, []);

  useEffect(() => {
    if (pathname.startsWith(ANDROID_APP.pagePath) || pathname.startsWith("/indir")) return;
    if (!isAndroidBrowser(navigator.userAgent) || Date.now() < snoozedUntil()) return;
    const timer = setTimeout(() => setHref(androidIntentUrl(window.location)), SHOW_DELAY_MS);
    return () => clearTimeout(timer);
  }, [pathname]);

  useEffect(() => {
    if (!href) return;
    openRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") dismiss();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [href, dismiss]);

  if (!href) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end print:hidden">
      <button
        type="button"
        aria-label="Kapat ve mobil siteden devam et"
        tabIndex={-1}
        onClick={dismiss}
        className="absolute inset-0 bg-scrim"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="app-prompt-title"
        aria-describedby="app-prompt-text"
        className="relative w-full rounded-t-[18px] bg-surface px-5 pt-3 pb-[calc(20px+env(safe-area-inset-bottom))] shadow-sheet"
      >
        <div aria-hidden="true" className="mx-auto mb-4 h-1 w-10 rounded-full bg-line" />
        <div className="flex items-center gap-4">
          <div className="flex size-16 shrink-0 items-center justify-center rounded-[16px] border border-line bg-white">
            <Image src={pandaMark} alt="" className="h-11 w-auto" sizes="48px" />
          </div>
          <div className="flex min-w-0 flex-col gap-0.5">
            <p id="app-prompt-title" className="font-display text-[19px] leading-tight font-[700] text-ink">
              ProBuddy uygulaması
            </p>
            <p className="t-meta text-ink-3">Ücretsiz · Android</p>
          </div>
        </div>
        <p id="app-prompt-text" className="mt-4 t-body text-ink-2">
          Projeleri, başvuruları ve mesajları uygulamadan takip et; yeni mesaj gelince bildirim al.
        </p>
        <a ref={openRef} href={href} className={cn(buttonClasses("primary", "md"), "mt-5 h-12 w-full text-[16px]")}>
          Uygulamada aç
        </a>
        <button
          type="button"
          onClick={dismiss}
          className={cn("mt-2 flex min-h-11 w-full items-center justify-center rounded-control t-label text-ink-2", focusRing)}
        >
          Mobil siteden devam et
        </button>
      </div>
    </div>
  );
}
