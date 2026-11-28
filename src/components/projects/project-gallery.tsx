"use client";

import { ChevronLeft, ChevronRight, Maximize2, X } from "lucide-react";
import { useRef, useState, type KeyboardEvent } from "react";
import { cn } from "@/lib/cn";
import type { ProjectImageView } from "@/lib/project-images/view";
import { focusRing } from "@/components/ui/styles";

/**
 * Proje sayfasının içerik alanı: başlığın üstünde, kartın üst kenarına yaslı görsel sahnesi. Görsel
 * kırpılmaz (ekran görüntüleri ve afişler bütün görünür). Birden çok görselde oklar, küçük resimler ve
 * klavye okları gezinir; görsele basınca tam ekran açılır.
 */
export function ProjectGallery({ images, title }: { images: ProjectImageView[]; title: string }) {
  const [index, setIndex] = useState(0);
  const dialogRef = useRef<HTMLDialogElement>(null);
  if (images.length === 0) return null;

  const current = images[Math.min(index, images.length - 1)];
  const many = images.length > 1;
  const label = (i: number) => images[i].alt || `${title}, görsel ${i + 1}`;

  function go(step: number): void {
    setIndex((value) => (value + step + images.length) % images.length);
  }

  function onKeyDown(event: KeyboardEvent<HTMLElement>): void {
    if (!many) return;
    if (event.key === "ArrowRight") {
      event.preventDefault();
      go(1);
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      go(-1);
    }
  }

  const arrow = "absolute top-1/2 flex size-11 -translate-y-1/2 items-center justify-center rounded-full bg-surface/90 text-ink shadow-sm hover:bg-surface";

  return (
    <section aria-label="Proje görselleri" aria-roledescription="galeri" onKeyDown={onKeyDown} className="border-b border-line">
      <div className="relative bg-surface-2">
        <button
          type="button"
          onClick={() => dialogRef.current?.showModal()}
          aria-label={`${label(index)}. Tam ekran aç`}
          className={cn("group block aspect-[16/9] w-full", focusRing, "focus-visible:-outline-offset-2")}
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- korumalı adres; next/image önbelleği uygun değil */}
          <img src={current.url} alt={label(index)} className="size-full object-contain" />
          <span className="absolute right-3 bottom-3 flex size-9 items-center justify-center rounded-full bg-surface/90 text-ink opacity-0 shadow-sm transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
            <Maximize2 aria-hidden="true" strokeWidth={1.75} className="size-4" />
          </span>
        </button>
        {many ? (
          <>
            <button type="button" onClick={() => go(-1)} aria-label="Önceki görsel" className={cn(arrow, "left-3", focusRing)}>
              <ChevronLeft aria-hidden="true" strokeWidth={2} className="size-5" />
            </button>
            <button type="button" onClick={() => go(1)} aria-label="Sonraki görsel" className={cn(arrow, "right-3", focusRing)}>
              <ChevronRight aria-hidden="true" strokeWidth={2} className="size-5" />
            </button>
            <span aria-live="polite" className="absolute top-3 right-3 rounded-chip bg-surface/90 px-2.5 py-1 t-mono text-ink shadow-sm">
              {index + 1} / {images.length}
            </span>
          </>
        ) : null}
      </div>

      {many ? (
        <ul aria-label="Görseli seç" className="flex gap-2 overflow-x-auto bg-surface px-6 py-3 sm:px-7">
          {images.map((image, i) => (
            <li key={image.id} className="shrink-0">
              <button
                type="button"
                aria-pressed={i === index}
                aria-label={`${i + 1}. görsel`}
                onClick={() => setIndex(i)}
                className={cn(
                  "block h-14 w-20 overflow-hidden rounded-control border-2 bg-surface-2",
                  i === index ? "border-pen" : "border-transparent opacity-70 hover:opacity-100",
                  focusRing,
                )}
              >
                {/* eslint-disable-next-line @next/next/no-img-element -- küçük resim */}
                <img src={image.url} alt="" className="size-full object-cover" />
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      <dialog
        ref={dialogRef}
        aria-label={label(index)}
        onKeyDown={onKeyDown}
        onClick={(event) => {
          // Görselin dışına basınca kapanır.
          if (event.target === event.currentTarget) dialogRef.current?.close();
        }}
        className="m-0 h-dvh max-h-none w-dvw max-w-none bg-transparent p-0 backdrop:bg-black/85"
      >
        <div className="pointer-events-none flex size-full items-center justify-center p-4 sm:p-10">
          {/* eslint-disable-next-line @next/next/no-img-element -- tam ekran görünüm */}
          <img src={current.url} alt={label(index)} className="pointer-events-auto max-h-full max-w-full object-contain" />
        </div>
        <button
          type="button"
          autoFocus
          onClick={() => dialogRef.current?.close()}
          aria-label="Tam ekranı kapat"
          className={cn("absolute top-4 right-4 flex size-11 items-center justify-center rounded-full bg-white/90 text-black", focusRing)}
        >
          <X aria-hidden="true" strokeWidth={2} className="size-5" />
        </button>
        {many ? (
          <>
            <button type="button" onClick={() => go(-1)} aria-label="Önceki görsel" className={cn(arrow, "left-4 bg-white/90 text-black", focusRing)}>
              <ChevronLeft aria-hidden="true" strokeWidth={2} className="size-5" />
            </button>
            <button type="button" onClick={() => go(1)} aria-label="Sonraki görsel" className={cn(arrow, "right-4 bg-white/90 text-black", focusRing)}>
              <ChevronRight aria-hidden="true" strokeWidth={2} className="size-5" />
            </button>
            <span className="absolute bottom-5 left-1/2 -translate-x-1/2 rounded-chip bg-white/90 px-3 py-1 t-mono text-black">
              {index + 1} / {images.length}
            </span>
          </>
        ) : null}
      </dialog>
    </section>
  );
}
