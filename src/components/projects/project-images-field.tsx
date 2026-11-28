"use client";

import { ImagePlus, LoaderCircle, Star, Trash2, TriangleAlert } from "lucide-react";
import { useEffect, useId, useRef, useState, type ClipboardEvent, type DragEvent } from "react";
import { cn } from "@/lib/cn";
import { IMAGE_ALT_MAX, MAX_PROJECT_IMAGES, PROJECT_IMAGE_MAX_MB, type ProjectImageView } from "@/lib/project-images/view";
import { buttonClasses } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { focusRing } from "@/components/ui/styles";

/** Formun kaydedeceği görsel: önceden yüklenmiş görselin kimliği ve açıklaması. */
export interface ProjectImageValue {
  id: string;
  alt: string;
}

interface Item {
  key: number;
  /** Sunucudaki görsel kimliği; yükleme bitmeden yoktur. */
  id: string | null;
  /** Önizleme adresi: kayıtlı görselde sunucu adresi, yeni görselde yerel adres. */
  src: string;
  alt: string;
  status: "uploading" | "ready" | "error";
  error?: string;
  /** Proje kaydında zaten bulunan görsel: kaldırınca sunucudan form kaydında silinir. */
  saved: boolean;
  localUrl?: string;
}

const ACCEPTED = ["image/jpeg", "image/png", "image/webp"];
const MAX_BYTES = PROJECT_IMAGE_MAX_MB * 1024 * 1024;

interface ProjectImagesFieldProps {
  initial: ProjectImageView[];
  /** Hazır görseller (sırasıyla) ve yükleme sürüyor mu. */
  onChange: (images: ProjectImageValue[], uploading: boolean) => void;
  error?: string;
}

/**
 * Projenin içerik alanı: başlığın üstünde gösterilecek görseller. Görsel seçilince hemen yüklenir ve
 * önizlenir; büyük sahnede seçili görsel, altında tüm görseller durur. İlk görsel kapaktır: kartlarda
 * ve paylaşımlarda o görünür. Görseller form kaydedilene kadar projeye bağlanmaz.
 */
export function ProjectImagesField({ initial, onChange, error }: ProjectImagesFieldProps) {
  const [items, setItems] = useState<Item[]>(() =>
    initial.map((image, index) => ({
      key: index,
      id: image.id,
      src: image.url,
      alt: image.alt,
      status: "ready",
      saved: true,
    })),
  );
  const [activeKey, setActiveKey] = useState<number | null>(initial.length > 0 ? 0 : null);
  const [dragging, setDragging] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const nextKey = useRef(initial.length);
  const inputRef = useRef<HTMLInputElement>(null);
  const itemsRef = useRef(items);
  const altId = useId();
  const hintId = useId();
  itemsRef.current = items;

  // Ebeveyne yalnız yüklenmiş görseller gider; yükleme sürerken form kaydı bekletilir.
  useEffect(() => {
    onChange(
      items.filter((item) => item.status === "ready" && item.id).map((item) => ({ id: item.id as string, alt: item.alt })),
      items.some((item) => item.status === "uploading"),
    );
  }, [items, onChange]);

  // Sayfadan çıkınca yerel önizleme adresleri bırakılır.
  useEffect(
    () => () => {
      for (const item of itemsRef.current) if (item.localUrl) URL.revokeObjectURL(item.localUrl);
    },
    [],
  );

  const active = items.find((item) => item.key === activeKey) ?? items[0] ?? null;
  const room = MAX_PROJECT_IMAGES - items.length;

  function patch(key: number, change: Partial<Item>): void {
    setItems((current) => current.map((item) => (item.key === key ? { ...item, ...change } : item)));
  }

  async function upload(key: number, file: File): Promise<void> {
    const body = new FormData();
    body.append("image", file);
    try {
      const response = await fetch("/api/project-images", { method: "POST", body });
      const result = (await response.json().catch(() => null)) as
        | { ok: true; image: ProjectImageView }
        | { ok: false; error: string }
        | null;
      if (!result || !result.ok) {
        patch(key, { status: "error", error: result && !result.ok ? result.error : "Görsel yüklenemedi. Tekrar dene." });
        setNotice("Bir görsel yüklenemedi.");
        return;
      }
      // Yükleme bitmeden kaldırıldıysa sunucudaki kopya da silinir.
      if (!itemsRef.current.some((item) => item.key === key)) {
        void fetch(`/api/project-images?id=${encodeURIComponent(result.image.id)}`, { method: "DELETE" });
        return;
      }
      patch(key, { id: result.image.id, status: "ready", error: undefined });
      setNotice("Görsel yüklendi.");
    } catch {
      patch(key, { status: "error", error: "Bağlantı kesildi. Görseli kaldırıp yeniden ekle." });
      setNotice("Bir görsel yüklenemedi.");
    }
  }

  function addFiles(list: FileList | File[]): void {
    const files = Array.from(list);
    if (files.length === 0) return;
    if (room <= 0) {
      setNotice(`En fazla ${MAX_PROJECT_IMAGES} görsel ekleyebilirsin.`);
      return;
    }
    const accepted = files.slice(0, room);
    const added: Item[] = [];
    for (const file of accepted) {
      const key = nextKey.current++;
      if (!ACCEPTED.includes(file.type)) {
        added.push({ key, id: null, src: "", alt: "", status: "error", saved: false, error: "Yalnızca JPEG, PNG veya WebP görsel ekleyebilirsin." });
        continue;
      }
      if (file.size > MAX_BYTES) {
        added.push({ key, id: null, src: "", alt: "", status: "error", saved: false, error: `Bu görsel ${PROJECT_IMAGE_MAX_MB} MB'tan büyük.` });
        continue;
      }
      const localUrl = URL.createObjectURL(file);
      added.push({ key, id: null, src: localUrl, localUrl, alt: "", status: "uploading", saved: false });
      void upload(key, file);
    }
    setItems((current) => [...current, ...added]);
    setActiveKey(added[0]?.key ?? activeKey);
    setNotice(
      files.length > accepted.length
        ? `${accepted.length} görsel eklendi. En fazla ${MAX_PROJECT_IMAGES} görsel olabilir; fazlası eklenmedi.`
        : accepted.length === 1
          ? "Görsel yükleniyor."
          : `${accepted.length} görsel yükleniyor.`,
    );
  }

  function remove(key: number): void {
    const item = items.find((entry) => entry.key === key);
    if (!item) return;
    // Kaydedilmemiş görsel hemen silinir; kayıtlı görsel form kaydedilince silinir (vazgeçilirse kalır).
    if (!item.saved && item.id) void fetch(`/api/project-images?id=${encodeURIComponent(item.id)}`, { method: "DELETE" });
    if (item.localUrl) URL.revokeObjectURL(item.localUrl);
    const rest = items.filter((entry) => entry.key !== key);
    setItems(rest);
    setActiveKey(rest[0]?.key ?? null);
    setNotice(rest.length === 0 ? "Görsel kaldırıldı. İçerik alanı boş." : "Görsel kaldırıldı.");
  }

  function makeCover(key: number): void {
    setItems((current) => {
      const chosen = current.find((item) => item.key === key);
      return chosen ? [chosen, ...current.filter((item) => item.key !== key)] : current;
    });
    setNotice("Kapak görseli değişti.");
  }

  function onDrop(event: DragEvent<HTMLElement>): void {
    event.preventDefault();
    setDragging(false);
    addFiles(event.dataTransfer.files);
  }

  function onDragOver(event: DragEvent<HTMLElement>): void {
    if (!Array.from(event.dataTransfer.types).includes("Files")) return;
    event.preventDefault();
    setDragging(true);
  }

  function onPaste(event: ClipboardEvent<HTMLElement>): void {
    const files = Array.from(event.clipboardData.files);
    if (files.length === 0) return;
    event.preventDefault();
    addFiles(files);
  }

  const picker = (
    <input
      ref={inputRef}
      type="file"
      accept={ACCEPTED.join(",")}
      multiple
      className="sr-only"
      tabIndex={-1}
      aria-hidden="true"
      onChange={(event) => {
        if (event.target.files) addFiles(event.target.files);
        event.target.value = "";
      }}
    />
  );

  const dropHandlers = {
    onDrop,
    onDragOver,
    onDragLeave: () => setDragging(false),
    onPaste,
  };

  return (
    <div className="flex flex-col gap-3" aria-invalid={error ? true : undefined}>
      {picker}
      <p id={hintId} className="t-meta text-ink-2">
        Projeni gösteren bir görsel ekle: ekran görüntüsü, prototip fotoğrafı, tasarım taslağı ya da afiş. En fazla{" "}
        {MAX_PROJECT_IMAGES} görsel; ilki kapak olur ve başlığın üstünde görünür. JPEG, PNG ya da WebP, her biri en
        fazla {PROJECT_IMAGE_MAX_MB} MB. Fotoğraftaki konum ve cihaz bilgisi yüklerken silinir.
      </p>

      {items.length === 0 || !active ? (
        <button
          type="button"
          aria-describedby={hintId}
          onClick={() => inputRef.current?.click()}
          {...dropHandlers}
          className={cn(
            "flex aspect-[16/9] w-full flex-col items-center justify-center gap-3 rounded-card border-[1.5px] border-dashed px-6 text-center transition-colors sm:aspect-[21/9]",
            dragging ? "border-pen bg-pen-soft" : "border-perf bg-surface-2 hover:border-pen",
            focusRing,
          )}
        >
          <span className="flex size-12 items-center justify-center rounded-full bg-surface text-pen">
            <ImagePlus aria-hidden="true" strokeWidth={1.75} className="size-6" />
          </span>
          <span className="t-label text-ink">{dragging ? "Bırak, yükleyelim" : "Görsel ekle"}</span>
          <span className="t-meta max-w-[42ch] text-ink-2">
            Dosyayı buraya sürükle, kopyaladığın görseli yapıştır ya da tıklayıp seç.
          </span>
        </button>
      ) : (
        <div className="flex flex-col gap-3" {...dropHandlers}>
          <figure
            className={cn(
              "relative overflow-hidden rounded-card border bg-surface-2",
              dragging ? "border-pen" : "border-line",
            )}
          >
            <div className="flex aspect-[16/9] w-full items-center justify-center">
              {active.status === "error" ? (
                <div className="flex max-w-[40ch] flex-col items-center gap-2 px-6 text-center">
                  <TriangleAlert aria-hidden="true" strokeWidth={1.75} className="size-6 text-danger" />
                  <p className="t-body text-danger">{active.error}</p>
                </div>
              ) : (
                // eslint-disable-next-line @next/next/no-img-element -- yerel önizleme ve korumalı adres; next/image uygun değil
                <img
                  src={active.src}
                  alt={active.alt || "Proje görseli önizlemesi"}
                  className={cn("size-full object-contain", active.status === "uploading" && "opacity-60")}
                />
              )}
            </div>
            {active.status === "uploading" ? (
              <span className="absolute inset-x-0 bottom-0 flex items-center justify-center gap-2 bg-surface/90 py-2 t-meta text-ink">
                <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
                Yükleniyor
              </span>
            ) : null}
            {items[0]?.key === active.key && active.status !== "error" ? (
              <span className="absolute top-3 left-3 inline-flex items-center gap-1 rounded-chip bg-surface px-2.5 py-1 text-[12px] font-[650] text-ink shadow-sm">
                <Star aria-hidden="true" strokeWidth={2} className="size-3.5 fill-current text-stamp" />
                Kapak
              </span>
            ) : null}
          </figure>

          <div className="flex flex-wrap items-center gap-2">
            {items[0]?.key !== active.key && active.status === "ready" ? (
              <button type="button" onClick={() => makeCover(active.key)} className={buttonClasses("secondary", "md", "h-11")}>
                <Star aria-hidden="true" strokeWidth={1.75} className="size-4" />
                Kapak yap
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => remove(active.key)}
              className={buttonClasses("ghost", "md", "h-11 px-3 text-danger")}
            >
              <Trash2 aria-hidden="true" strokeWidth={1.75} className="size-4" />
              Görseli kaldır
            </button>
          </div>

          {active.status === "ready" ? (
            <div className="flex flex-col gap-1.5">
              <label htmlFor={altId} className="t-label text-ink">
                Görselde ne var?
              </label>
              <Input
                id={altId}
                key={active.key}
                value={active.alt}
                maxLength={IMAGE_ALT_MAX}
                placeholder="Örnek: uygulamanın ana ekranı, devrenin ilk prototipi"
                onChange={(event) => patch(active.key, { alt: event.target.value })}
                autoComplete="off"
              />
              <p className="t-meta text-ink-2">
                İsteğe bağlı. Görseli göremeyenlere ekran okuyucu bunu okur. {active.alt.trim().length}/{IMAGE_ALT_MAX}
              </p>
            </div>
          ) : null}

          <ul aria-label="Eklenen görseller" className="grid grid-cols-4 gap-2">
            {items.map((item, index) => {
              const selected = item.key === active.key;
              return (
                <li key={item.key}>
                  <button
                    type="button"
                    aria-pressed={selected}
                    aria-label={`${index + 1}. görsel${index === 0 ? ", kapak" : ""}${item.status === "uploading" ? ", yükleniyor" : ""}${item.status === "error" ? ", yüklenemedi" : ""}`}
                    onClick={() => setActiveKey(item.key)}
                    className={cn(
                      "relative flex aspect-[4/3] w-full items-center justify-center overflow-hidden rounded-control border-2 bg-surface-2",
                      selected ? "border-pen" : "border-transparent",
                      focusRing,
                    )}
                  >
                    {item.status === "error" ? (
                      <TriangleAlert aria-hidden="true" strokeWidth={1.75} className="size-5 text-danger" />
                    ) : (
                      // eslint-disable-next-line @next/next/no-img-element -- küçük önizleme
                      <img src={item.src} alt="" className={cn("size-full object-cover", item.status === "uploading" && "opacity-50")} />
                    )}
                    {item.status === "uploading" ? (
                      <LoaderCircle aria-hidden="true" className="absolute size-5 animate-spin text-ink" />
                    ) : null}
                    {index === 0 && item.status !== "error" ? (
                      <Star aria-hidden="true" strokeWidth={2} className="absolute top-1.5 left-1.5 size-4 fill-current text-stamp drop-shadow" />
                    ) : null}
                  </button>
                </li>
              );
            })}
            {room > 0 ? (
              <li>
                <button
                  type="button"
                  onClick={() => inputRef.current?.click()}
                  aria-label={`Görsel ekle (${room} yer kaldı)`}
                  className={cn(
                    "flex aspect-[4/3] w-full flex-col items-center justify-center gap-1 rounded-control border-[1.5px] border-dashed border-perf bg-surface text-ink-2 hover:border-pen hover:text-pen",
                    focusRing,
                  )}
                >
                  <ImagePlus aria-hidden="true" strokeWidth={1.75} className="size-5" />
                  <span className="text-[12px] font-[600]">Ekle</span>
                </button>
              </li>
            ) : null}
          </ul>
        </div>
      )}

      {error ? <p className="t-meta text-danger">{error}</p> : null}
      <p aria-live="polite" className="sr-only">
        {notice}
      </p>
    </div>
  );
}
