"use client";

import Image from "next/image";
import { X } from "lucide-react";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import pandaMark from "@/assets/brand/panda-mark.png";
import { buttonClasses } from "@/components/ui/button";
import { focusRing } from "@/components/ui/styles";
import { ANDROID_APP, androidIntentUrl, mobileAudience, type MobileAudience } from "@/config/mobile-app";
import { androidBridge } from "@/lib/mobile-bridge";
import { cn } from "@/lib/cn";

const STORAGE_KEY = "pa-app-prompt-dismissed-at";
const SNOOZE_MS = 3 * 24 * 60 * 60 * 1000;

function snoozed(): boolean {
  try {
    const when = Number(localStorage.getItem(STORAGE_KEY));
    return when > 0 && when <= Date.now() && Date.now() - when < SNOOZE_MS;
  } catch {
    return false;
  }
}

/** Odak çalmayan kart. Android dışındaki tarayıcılara APK ya da Android intent bağlantısı sunulmaz. */
export function AppInstallPrompt() {
  const path = usePathname();
  const [prompt, setPrompt] = useState<{ path: string; audience: MobileAudience; intent: string } | null>(null);
  const [dismissed, setDismissed] = useState(false);
  const [typing, setTyping] = useState(false);

  const dismiss = useCallback(() => {
    setDismissed(true);
    try {
      localStorage.setItem(STORAGE_KEY, String(Date.now()));
    } catch {
      // Gezinme sırasında bellek içindeki seçim korunur.
    }
  }, []);

  useEffect(() => {
    const bridge = androidBridge();
    if (bridge) {
      bridge.refreshSession?.();
      return;
    }
    if (dismissed || path === ANDROID_APP.pagePath || path.startsWith("/indir") || snoozed()) return;
    const nav = navigator as Navigator & { userAgentData?: { mobile?: boolean } };
    const audience = mobileAudience(nav.userAgent, nav.maxTouchPoints, nav.userAgentData?.mobile);
    if (!audience) return;
    const syncFocus = () => setTyping(!!document.activeElement?.matches("input, textarea, select, [contenteditable=true]"));
    const onEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !document.querySelector("dialog[open]")) dismiss();
    };
    const timer = window.setTimeout(() => {
      syncFocus();
      setPrompt({ path, audience, intent: androidIntentUrl(window.location) });
      document.addEventListener("keydown", onEscape);
      document.addEventListener("focusin", syncFocus);
      document.addEventListener("focusout", syncFocus);
    }, document.getElementById("auth-app-prompt") ? 0 : 1100);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("keydown", onEscape);
      document.removeEventListener("focusin", syncFocus);
      document.removeEventListener("focusout", syncFocus);
    };
  }, [path, dismissed, dismiss]);

  if (!prompt || prompt.path !== path || dismissed) return null;
  const android = prompt.audience === "android";
  const authSlot = document.getElementById("auth-app-prompt");
  if (authSlot) return createPortal(
    <aside aria-label="ProBuddy Android uygulaması"
      className="mb-5 flex items-center gap-2 rounded-[12px] border border-line bg-surface py-2 pl-3 print:hidden">
      <Image src={pandaMark} alt="" sizes="36px" className="size-9 shrink-0 object-contain" />
      <a href={ANDROID_APP.pagePath} onClick={dismiss} className={cn("min-w-0 flex-1 py-1 text-[14px] leading-5", focusRing)}>
        <strong className="block text-ink">{android ? "Uygulamayı indir" : "ProBuddy uygulaması"}</strong>
        <span className="text-ink-2">Sadece Android için</span>
      </a>
      <button type="button" onClick={dismiss} aria-label="Uygulama önerisini kapat"
        className={cn("grid size-11 place-items-center rounded-full text-ink-2", focusRing)}>
        <X aria-hidden="true" className="size-5" />
      </button>
    </aside>, authSlot);
  if (typing) return null;
  return (
    <aside
      aria-label="ProBuddy Android uygulaması"
      className="fixed inset-x-2 bottom-[calc(76px+env(safe-area-inset-bottom))] z-40 mx-auto max-h-[70dvh] max-w-[430px] overflow-y-auto rounded-[18px] border border-line bg-surface p-4 shadow-sheet lg:bottom-5 print:hidden"
    >
      <button type="button" onClick={dismiss} aria-label="Uygulama önerisini kapat"
        className={cn("absolute top-1 right-1 grid size-11 place-items-center rounded-full text-ink-2", focusRing)}>
        <X aria-hidden="true" className="size-5" />
      </button>
      <div className="flex items-center gap-3 pr-7">
        <Image src={pandaMark} alt="" className="h-14 w-14 shrink-0 object-contain" sizes="56px" />
        <div>
          <h2 className="font-display text-[18px] leading-tight font-bold text-ink">ProBuddy cebinde</h2>
          <p className="mt-1 text-[14px] font-semibold text-ink-2">Sadece Android için</p>
        </div>
      </div>
      <p className="mt-3 text-[14px] leading-5 text-ink-2">
        {android
          ? "Yeni mesajları, ekip davetlerini ve başvuru sonuçlarını telefonunda bildirim olarak al."
          : "Android uygulamasında mesaj ve ekip davetleri için bildirim alabilirsin. Bu cihazda mobil siteden devam edebilirsin."}
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <a href={android ? ANDROID_APP.downloadPath : ANDROID_APP.pagePath} onClick={dismiss}
          className={buttonClasses(android ? "primary" : "ghost", "md", "grow px-2")}>
          {android ? "APK’yı indir" : "Uygulamayı incele"}
        </a>
        {android ? (
          <a href={prompt.intent} className={buttonClasses("secondary", "md", "grow px-2")}>Uygulamada aç</a>
        ) : (
          <button type="button" onClick={dismiss} className={buttonClasses("primary", "md", "grow px-2")}>Sitede devam et</button>
        )}
      </div>
    </aside>
  );
}
