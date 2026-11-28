"use client";

import { Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { buttonClasses } from "@/components/ui/button";
import { focusRing } from "@/components/ui/styles";
import { cn } from "@/lib/cn";
import { removeProjectImageAction } from "@/lib/moderation/actions";
import type { ProjectImageView } from "@/lib/project-images/view";

/**
 * Editör kartında ilanın görselleri. Görsele basınca tam boyutu yeni sekmede açılır. Uygunsuz bir
 * görsel, ilan silinmeden tek başına kaldırılabilir (önce onay sorulur).
 */
export function ProjectImageStrip({ images }: { images: ProjectImageView[] }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [confirming, setConfirming] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  function remove(id: string) {
    setError(null);
    startTransition(async () => {
      const result = await removeProjectImageAction(id);
      setConfirming(null);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      router.refresh();
    });
  }

  return (
    <div className="flex flex-col gap-2">
      <p className="t-meta text-ink-3">İçerik görselleri ({images.length})</p>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {images.map((image, index) => (
          <li key={image.id} className="flex flex-col gap-1.5">
            <a
              href={image.url}
              target="_blank"
              rel="noreferrer"
              className={cn("block overflow-hidden rounded-control border border-line bg-surface-2", focusRing)}
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- korumalı adres */}
              <img src={image.url} alt={image.alt || `Görsel ${index + 1}`} className="aspect-[4/3] w-full object-cover" />
            </a>
            {index === 0 ? <span className="t-meta text-ink-3">Kapak</span> : null}
            {image.alt ? <span className="t-meta line-clamp-2 text-ink-2">{image.alt}</span> : null}
            {confirming === image.id ? (
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => remove(image.id)}
                  className={buttonClasses("danger", "md", "h-11 px-3")}
                >
                  Evet, kaldır
                </button>
                <button type="button" onClick={() => setConfirming(null)} className={buttonClasses("ghost", "md", "h-11 px-3")}>
                  Vazgeç
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirming(image.id)}
                className={buttonClasses("ghost", "md", "h-11 w-fit px-2 text-danger")}
              >
                <Trash2 aria-hidden="true" strokeWidth={1.75} className="size-4" />
                Görseli kaldır
              </button>
            )}
          </li>
        ))}
      </ul>
      {error ? (
        <p role="alert" className="t-meta text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}
