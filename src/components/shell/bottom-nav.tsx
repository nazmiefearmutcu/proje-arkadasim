"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { PrefetchKind } from "next/dist/client/components/router-reducer/router-reducer-types";
import { useEffect, useRef } from "react";
import { Badge } from "@/components/ui/badge";
import { focusRing } from "@/components/ui/styles";
import { cn } from "@/lib/cn";
import type { Counters } from "@/lib/counters";
import { NAV_ITEMS, isNavActive, navAccessibleName } from "./nav-items";
import { useCounters } from "./use-counters";

/**
 * Alt menü (64 px + güvenli alan). Paylaş ortada dolu mavi blok; seçili öğe açık mavi blok.
 * Network ve Mesajlarım'da bekleyen öğe rozetleri gösterilir. Rozet sayısı bağlantının erişilebilir adına
 * bağlamıyla eklenir ("Mesajlarım, 3 okunmamış"), bildirim zilindeki gibi; çıplak sayı okunmaz.
 * Masaüstünde (lg) gizlenir; yerini sol kenar menü (SideNav) alır.
 *
 * Menü bağlantıları sayfanın tamamını önceden çeker (`prefetch`): sekmeye dokununca içerik beklemeden açılır.
 * Önceden çekilen sayfalar kısa süre (next.config `staleTimes`) önbellekte kalır; süresi dolan ya da yenilemeyle
 * silinen sayfa her gezinmede yeniden çekilir.
 */
export function BottomNav({ initial }: { initial: Counters | null }) {
  const pathname = usePathname();
  const counters = useCounters(initial);
  useRefreshOnNewActivity(counters);
  useKeepNavPrefetched(pathname, initial);

  return (
    <nav
      aria-label="Ana gezinme"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] lg:hidden"
    >
      <ul className="mx-auto grid h-16 max-w-[640px] grid-cols-5">
        {NAV_ITEMS.map((item) => {
          const active = isNavActive(pathname, item.href);
          const Icon = item.icon;
          const badgeCount = item.badge ? item.badge(counters) : 0;
          const accessibleName = navAccessibleName(item, badgeCount);

          return (
            <li key={item.href} className="flex">
              <Link
                href={item.href}
                prefetch={initial !== null ? true : null}
                aria-current={active ? "page" : undefined}
                aria-label={accessibleName}
                className={cn(
                  "mx-0.5 flex h-[52px] w-full flex-col items-center justify-center gap-0.5 self-center rounded-control text-[11px] leading-[1.2]",
                  item.primary
                    ? "bg-pen font-[700] text-pen-ink"
                    : active
                      ? "bg-pen-soft font-[700] text-pen"
                      : "font-[500] text-ink-2",
                  focusRing,
                )}
              >
                <span className="relative inline-flex size-6 items-center justify-center">
                  <Icon aria-hidden="true" strokeWidth={item.primary ? 2.4 : 1.75} className="size-5" />
                  {badgeCount > 0 ? <Badge count={badgeCount} className="absolute -top-1.5 -right-2.5" /> : null}
                </span>
                <span>{item.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** Sekme ya da uygulama bu süreden uzun arka planda kaldıysa dönünce sayfa yenilenir. */
const RESUME_REFRESH_AFTER_MS = 2 * 60_000;

/**
 * Önceden çekilmiş sayfaların eski kalmaması için geçerli sayfayı yeniler ve yönlendirici önbelleğini temizler:
 * - yeni mesaj, bildirim, istek ya da davet gelince (rozet toplamı artınca),
 * - sekme ya da uygulama uzun süre arka planda kalıp geri gelince.
 * Alt menü her kabuklu sayfada bulunduğundan tek yerde çalışır.
 */
function useRefreshOnNewActivity(counters: Counters | null): void {
  const router = useRouter();
  const total = counters ? counters.notifications + counters.messages + counters.requests + counters.invites : null;
  const previous = useRef(total);

  useEffect(() => {
    const before = previous.current;
    previous.current = total;
    if (before !== null && total !== null && total > before) router.refresh();
  }, [total, router]);

  useEffect(() => {
    let hiddenAt: number | null = null;
    function onVisibilityChange(): void {
      if (document.visibilityState === "hidden") {
        hiddenAt = Date.now();
        return;
      }
      if (hiddenAt !== null && Date.now() - hiddenAt >= RESUME_REFRESH_AFTER_MS) router.refresh();
      hiddenAt = null;
    }
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => document.removeEventListener("visibilitychange", onVisibilityChange);
  }, [router]);
}

/**
 * Next.js bağlantıları sayfayı yalnız ilk göründüklerinde önceden çeker; alt menü hiç kaybolmadığından süresi dolan
 * ya da `router.refresh` ile silinen sayfalar yeniden çekilmez. Her gezinmede ve kabuk yeniden çizildiğinde
 * (yenileme sonrası yeni `initial`) menü sayfaları tekrar istenir; önbellekte taze olan için istek gitmez.
 */
function useKeepNavPrefetched(pathname: string, initial: Counters | null): void {
  const router = useRouter();
  useEffect(() => {
    // Oturum yoksa menü sayfaları girişe yönlendirir; önceden çekmeye değmez.
    if (initial === null) return;
    for (const item of NAV_ITEMS) router.prefetch(item.href, { kind: PrefetchKind.FULL });
  }, [pathname, initial, router]);
}
