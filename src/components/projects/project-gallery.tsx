"use client";

import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type RefObject } from "react";
import { cn } from "@/lib/cn";
import type { ProjectImageView } from "@/lib/project-images/view";
import { focusRing } from "@/components/ui/styles";

/** Sahnenin en/boy oranı ilk görselden alınır; çok uzun ya da çok yatay görseller bu aralıkta tutulur. */
const MIN_RATIO = 4 / 5;
const MAX_RATIO = 16 / 9;
const DEFAULT_RATIO = 4 / 3;

const hideScrollbar = "[scrollbar-width:none] [&::-webkit-scrollbar]:hidden";

function clampRatio(width: number, height: number): number {
  if (!width || !height) return DEFAULT_RATIO;
  return Math.min(MAX_RATIO, Math.max(MIN_RATIO, width / height));
}

/** Kaydırmalı şeridin o an görünen sırası ve belirli bir sıraya kaydırma. */
function useTrack(trackRef: RefObject<HTMLDivElement | null>, count: number) {
  const [index, setIndex] = useState(0);

  const onScroll = useCallback(() => {
    const track = trackRef.current;
    if (!track || track.clientWidth === 0) return;
    setIndex(Math.min(count - 1, Math.max(0, Math.round(track.scrollLeft / track.clientWidth))));
  }, [trackRef, count]);

  const scrollTo = useCallback(
    (target: number, behavior: ScrollBehavior = "smooth") => {
      const track = trackRef.current;
      if (!track) return;
      const next = (target + count) % count;
      track.scrollTo({ left: next * track.clientWidth, behavior });
      setIndex(next);
    },
    [trackRef, count],
  );

  return { index, onScroll, scrollTo };
}

function Dots({ count, active, tone }: { count: number; active: number; tone: "light" | "dark" }) {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-3 flex justify-center gap-1.5">
      {Array.from({ length: count }, (_, i) => (
        <span
          key={i}
          className={cn(
            "h-1.5 rounded-full shadow-[0_0_2px_rgb(0_0_0/0.45)] transition-all duration-200",
            i === active ? "w-5" : "w-1.5",
            tone === "light" ? (i === active ? "bg-white" : "bg-white/60") : i === active ? "bg-white" : "bg-white/45",
          )}
        />
      ))}
    </div>
  );
}

/**
 * Proje sayfasının görselleri: kartın üstünde, kenardan kenara kaydırmalı sahne (telefonda parmakla kaydırılır,
 * fare ile kullanılan ekranlarda üzerine gelince oklar çıkar). Görsel kırpılmaz; boş kalan kenarları aynı görselin
 * bulanık hâli doldurur. Görsele dokununca tam ekran açılır; tam ekranda da kaydırılarak gezilir, geri tuşu kapatır.
 */
export function ProjectGallery({ images, title }: { images: ProjectImageView[]; title: string }) {
  const trackRef = useRef<HTMLDivElement>(null);
  const firstImageRef = useRef<HTMLImageElement>(null);
  const [ratio, setRatio] = useState(DEFAULT_RATIO);
  const [viewerStart, setViewerStart] = useState<number | null>(null);
  const { index, onScroll, scrollTo } = useTrack(trackRef, images.length);

  // Görsel önbellekten gelirse React bağlanmadan yüklenir ve onLoad kaçar: boyut bağlanınca da okunur.
  useEffect(() => {
    const image = firstImageRef.current;
    if (image?.complete && image.naturalWidth) setRatio(clampRatio(image.naturalWidth, image.naturalHeight));
  }, []);

  if (images.length === 0) return null;
  const many = images.length > 1;
  const label = (i: number) => images[i].alt || `${title}, görsel ${i + 1}`;

  function onKeyDown(event: KeyboardEvent<HTMLElement>): void {
    if (!many) return;
    if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
      event.preventDefault();
      scrollTo(index + (event.key === "ArrowRight" ? 1 : -1));
    }
  }

  const arrow = cn(
    "absolute top-1/2 hidden size-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-black shadow-sm",
    "opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100 [@media(hover:hover)]:flex",
    focusRing,
  );

  return (
    <section
      aria-label="Proje görselleri"
      aria-roledescription="galeri"
      onKeyDown={onKeyDown}
      className="group relative overflow-hidden border-b border-line bg-black"
    >
      <div
        ref={trackRef}
        onScroll={onScroll}
        className={cn("flex snap-x snap-mandatory overflow-x-auto overscroll-x-contain", hideScrollbar)}
      >
        {images.map((image, i) => (
          <button
            key={image.id}
            type="button"
            onClick={() => setViewerStart(i)}
            aria-label={`${label(i)}. Tam ekran aç`}
            className={cn(
              "relative block max-h-[75vh] w-full shrink-0 snap-center overflow-hidden",
              focusRing,
              "focus-visible:-outline-offset-4",
            )}
            style={{ aspectRatio: ratio }}
          >
            {/* Boş kenarları dolduran bulanık arka plan (görselin kendisi kırpılmaz). */}
            {/* eslint-disable-next-line @next/next/no-img-element -- dekoratif arka plan */}
            <img
              src={image.url}
              alt=""
              aria-hidden="true"
              loading={i === 0 ? "eager" : "lazy"}
              decoding="async"
              className="absolute inset-0 size-full scale-110 object-cover opacity-60 blur-2xl"
            />
            {/* eslint-disable-next-line @next/next/no-img-element -- korumalı adres; next/image önbelleği uygun değil */}
            <img
              ref={i === 0 ? firstImageRef : undefined}
              src={image.url}
              alt={label(i)}
              loading={i === 0 ? "eager" : "lazy"}
              decoding="async"
              onLoad={
                i === 0
                  ? (event) => setRatio(clampRatio(event.currentTarget.naturalWidth, event.currentTarget.naturalHeight))
                  : undefined
              }
              className="relative size-full object-contain"
            />
          </button>
        ))}
      </div>

      {many ? (
        <>
          <button
            type="button"
            onClick={() => scrollTo(index - 1)}
            aria-label="Önceki görsel"
            className={cn(arrow, "left-3")}
          >
            <ChevronLeft aria-hidden="true" strokeWidth={2} className="size-5" />
          </button>
          <button
            type="button"
            onClick={() => scrollTo(index + 1)}
            aria-label="Sonraki görsel"
            className={cn(arrow, "right-3")}
          >
            <ChevronRight aria-hidden="true" strokeWidth={2} className="size-5" />
          </button>
          <Dots count={images.length} active={index} tone="light" />
          <span aria-live="polite" className="sr-only">
            Görsel {index + 1} / {images.length}
          </span>
        </>
      ) : null}

      {viewerStart !== null ? (
        <FullscreenViewer
          images={images}
          start={viewerStart}
          label={label}
          onClose={(last) => {
            setViewerStart(null);
            scrollTo(last, "instant");
          }}
        />
      ) : null}
    </section>
  );
}

/**
 * Tam ekran görünüm: siyah zemin, görsel ekrana sığar, parmakla kaydırılır. Kapatma: çarpı, Esc ya da telefonun geri
 * tuşu (açılırken tarayıcı geçmişine bir adım eklenir; geri tuşu sayfadan çıkmak yerine tam ekranı kapatır).
 */
function FullscreenViewer({
  images,
  start,
  label,
  onClose,
}: {
  images: ProjectImageView[];
  start: number;
  label: (i: number) => string;
  onClose: (lastIndex: number) => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const { index, onScroll, scrollTo } = useTrack(trackRef, images.length);
  const indexRef = useRef(start);
  const closedRef = useRef(false);
  const many = images.length > 1;

  useEffect(() => {
    indexRef.current = index;
  }, [index]);

  const finish = useCallback(() => {
    if (closedRef.current) return;
    closedRef.current = true;
    dialogRef.current?.close();
    onClose(indexRef.current);
  }, [onClose]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    dialog.showModal();
    scrollTo(start, "instant");
    // Klavye ve ekran okuyucu için odak kapatma düğmesine geçer.
    closeRef.current?.focus();
    const root = document.documentElement;
    const previousOverflow = root.style.overflow;
    root.style.overflow = "hidden";
    // Geri tuşu tam ekranı kapatsın: geçmişe aynı adresle (Next.js durumu korunarak) bir adım eklenir.
    window.history.pushState(window.history.state, "", window.location.href);
    const onPopState = () => finish();
    window.addEventListener("popstate", onPopState);
    return () => {
      window.removeEventListener("popstate", onPopState);
      root.style.overflow = previousOverflow;
    };
    // Yalnız açılışta bir kez çalışır.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** Çarpı ya da Esc: eklenen geçmiş adımı geri alınır; popstate tam ekranı kapatır. */
  function requestClose(): void {
    if (!closedRef.current) window.history.back();
  }

  function onKeyDown(event: KeyboardEvent<HTMLElement>): void {
    if (!many) return;
    if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
      event.preventDefault();
      scrollTo(index + (event.key === "ArrowRight" ? 1 : -1));
    }
  }

  const arrow = cn(
    "absolute top-1/2 hidden size-11 -translate-y-1/2 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25 [@media(hover:hover)]:flex",
    focusRing,
  );

  return (
    <dialog
      ref={dialogRef}
      aria-label={label(index)}
      onKeyDown={onKeyDown}
      onCancel={(event) => {
        event.preventDefault();
        requestClose();
      }}
      className="m-0 h-dvh max-h-none w-dvw max-w-none overflow-hidden bg-black p-0 text-white backdrop:bg-black"
    >
      <div
        ref={trackRef}
        onScroll={onScroll}
        className={cn("flex size-full snap-x snap-mandatory overflow-x-auto overscroll-contain", hideScrollbar)}
      >
        {images.map((image, i) => (
          <div key={image.id} className="flex size-full shrink-0 snap-center items-center justify-center">
            {/* eslint-disable-next-line @next/next/no-img-element -- tam ekran görünüm */}
            <img src={image.url} alt={label(i)} decoding="async" className="max-h-full max-w-full object-contain" />
          </div>
        ))}
      </div>

      <button
        ref={closeRef}
        type="button"
        onClick={requestClose}
        aria-label="Tam ekranı kapat"
        className={cn(
          "absolute top-[max(16px,env(safe-area-inset-top))] right-4 flex size-11 items-center justify-center rounded-full bg-black/50 text-white",
          focusRing,
        )}
      >
        <X aria-hidden="true" strokeWidth={2} className="size-6" />
      </button>

      {many ? (
        <>
          <button
            type="button"
            onClick={() => scrollTo(index - 1)}
            aria-label="Önceki görsel"
            className={cn(arrow, "left-4")}
          >
            <ChevronLeft aria-hidden="true" strokeWidth={2} className="size-6" />
          </button>
          <button
            type="button"
            onClick={() => scrollTo(index + 1)}
            aria-label="Sonraki görsel"
            className={cn(arrow, "right-4")}
          >
            <ChevronRight aria-hidden="true" strokeWidth={2} className="size-6" />
          </button>
          <div className="pb-[env(safe-area-inset-bottom)]">
            <Dots count={images.length} active={index} tone="dark" />
          </div>
          <span aria-live="polite" className="sr-only">
            Görsel {index + 1} / {images.length}
          </span>
        </>
      ) : null}
    </dialog>
  );
}
