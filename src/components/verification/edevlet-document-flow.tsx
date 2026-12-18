"use client";

import { CircleAlert, CircleCheck, Clock3, ExternalLink, FileUp, Info } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { focusRing } from "@/components/ui/styles";
import { cn } from "@/lib/cn";
import {
  EDEVLET_DOCUMENT_LINKS,
  EDEVLET_UPLOAD_MESSAGES,
  type EDevletUploadResponse,
} from "@/lib/verification/edevlet/upload";
import { BarcodeForm } from "./barcode-form";
import { precheckFile } from "./uploader";
import { useVerificationName } from "./verification-name";

const ACCEPT = "application/pdf,image/jpeg,image/png,image/webp";
/** Okuma + e-Devlet sorgusu birlikte en fazla bu kadar sürer (sunucu sınırı 90 sn). */
const REQUEST_TIMEOUT_MS = 100_000;
const REFRESH_DELAY_MS = 1200;

const linkClass = cn(
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-control border-[1.5px] border-pen bg-surface px-4 text-[14px] font-[650] text-pen hover:bg-pen-soft",
  focusRing,
);

/**
 * e-Devlet belgesiyle doğrulama: 1) e-Devlet'ten belgeyi al (doğrudan bağlantı), 2) PDF'i yükle. Barkod ve
 * T.C. kimlik no belgeden okunur ve belge e-Devlet'e sorulur; kullanıcı bir şey yazmaz. Okunamayan ya da
 * fotoğraftan okunan değerler elle giriş formuna doldurulur, kullanıcı yalnız kontrol eder.
 */
export function EDevletDocumentFlow({ disabled = false }: { disabled?: boolean }) {
  const router = useRouter();
  const readName = useVerificationName();
  const inputRef = useRef<HTMLInputElement>(null);
  const [reading, setReading] = useState(false);
  const [waitingFile, setWaitingFile] = useState<File | null>(null);
  const [result, setResult] = useState<EDevletUploadResponse | null>(null);
  const [manual, setManual] = useState(false);

  // Deneme hakkını etkileyen her sonuçtan sonra durum kartı ve kalan hak sunucudan yenilenir.
  useEffect(() => {
    if (!result || !["APPROVED", "MANUAL_REVIEW", "REJECTED"].includes(result.status)) return;
    const timer = setTimeout(() => router.refresh(), REFRESH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [result, router]);

  async function upload(file: File) {
    const problem = precheckFile(file);
    if (problem) {
      setResult({ status: "ERROR", message: problem });
      return;
    }
    // Ad ve soyad eksikse alan işaretlenir; belge kaybolmaz, ad yazılınca tek dokunuşla gönderilir.
    const name = readName();
    if (!name) {
      setWaitingFile(file);
      return;
    }
    setWaitingFile(null);
    setResult(null);
    setReading(true);

    const body = new FormData();
    body.append("belge", file);
    body.append("firstName", name.firstName);
    body.append("lastName", name.lastName);
    try {
      const response = await fetch("/api/verification/edevlet", {
        method: "POST",
        body,
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
      const json = (await response.json()) as EDevletUploadResponse;
      setResult(json);
      // Sorgu yapılamadıysa ya da olumsuzsa okunan değerlerle elle giriş açılır (kullanıcı düzeltebilir).
      if (json.status === "NEEDS_INPUT" || (json.read && (json.status === "REJECTED" || json.status === "ERROR"))) {
        setManual(true);
      }
    } catch {
      setResult({ status: "ERROR", message: EDEVLET_UPLOAD_MESSAGES.NETWORK });
    } finally {
      setReading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  const read = result?.read;
  return (
    <div className="flex flex-col gap-5" aria-live="polite">
      <ol className="flex flex-col gap-5">
        <li className="flex flex-col gap-2">
          <p className="t-label text-ink">1. e-Devlet&apos;ten belgeni al</p>
          <p className="t-meta t-prose text-ink-3">
            e-Devlet şifrenle giriş yap, belgeyi oluştur ve PDF olarak indir. Sayfa yeni sekmede açılır.
          </p>
          <div className="flex flex-col gap-2 sm:flex-row">
            <a href={EDEVLET_DOCUMENT_LINKS.student} target="_blank" rel="noopener noreferrer" className={linkClass}>
              Öğrenci belgesi al
              <ExternalLink aria-hidden="true" className="size-4" />
            </a>
            <a href={EDEVLET_DOCUMENT_LINKS.graduate} target="_blank" rel="noopener noreferrer" className={linkClass}>
              Mezun belgesi al
              <ExternalLink aria-hidden="true" className="size-4" />
            </a>
          </div>
        </li>

        <li className="flex flex-col gap-2">
          <p className="t-label text-ink">2. İndirdiğin PDF&apos;i yükle</p>
          <p className="t-meta t-prose text-ink-3">
            Barkodu ve T.C. kimlik numaranı belgeden biz okuruz; bir şey yazman gerekmez.
          </p>
          {reading ? (
            <p className="flex min-h-11 items-center gap-2 t-body text-ink">
              <Spinner className="size-4" />
              Belge okunuyor, e-Devlet&apos;e soruluyor…
            </p>
          ) : (
            <label
              className={cn(
                "inline-flex min-h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-control bg-pen px-5 text-[15px] font-[650] text-pen-ink hover:bg-pen-strong sm:w-fit",
                "focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-pen",
                disabled && "pointer-events-none opacity-50",
              )}
            >
              <FileUp aria-hidden="true" className="size-5" />
              Belgeyi seç ve doğrula
              <input
                ref={inputRef}
                type="file"
                accept={ACCEPT}
                disabled={disabled}
                className="sr-only"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file) void upload(file);
                }}
              />
            </label>
          )}
        </li>
      </ol>

      {waitingFile && !reading ? (
        <div className="flex flex-col gap-2 rounded-card bg-warn-soft p-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="t-body text-ink">Önce yukarıya kimliğindeki adını ve soyadını yaz.</p>
          <Button type="button" onClick={() => void upload(waitingFile)} className="self-start sm:self-auto">
            Belgeyi gönder
          </Button>
        </div>
      ) : null}

      {result ? <ResultMessage result={result} /> : null}

      {manual ? (
        <div className="flex flex-col gap-3 border-t border-line pt-4">
          <p className="t-label text-ink">Barkod ve T.C. kimlik numarası</p>
          <BarcodeForm
            key={`${read?.barcode ?? ""}:${read?.tckn ?? ""}`}
            disabled={disabled}
            initialBarcode={read?.barcode ?? ""}
            initialTckn={read?.tckn ?? ""}
          />
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setManual(true)}
          className={cn("inline-flex min-h-11 w-fit items-center rounded-control px-1 t-label text-pen", focusRing)}
        >
          Belgen elinde değil mi? Barkodu elle gir
        </button>
      )}
    </div>
  );
}

function ResultMessage({ result }: { result: EDevletUploadResponse }) {
  const tone =
    result.status === "APPROVED"
      ? { box: "bg-stamp-soft", icon: <CircleCheck aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-stamp" /> }
      : result.status === "MANUAL_REVIEW"
        ? { box: "bg-warn-soft", icon: <Clock3 aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-warn" /> }
        : result.status === "NEEDS_INPUT"
          ? { box: "bg-pen-soft", icon: <Info aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-pen" /> }
          : { box: "bg-danger-soft", icon: <CircleAlert aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-danger" /> };
  return (
    <p
      role={result.status === "REJECTED" || result.status === "ERROR" ? "alert" : "status"}
      className={cn("flex items-start gap-2 rounded-card p-4 t-body text-ink", tone.box)}
    >
      {tone.icon}
      {result.message}
    </p>
  );
}
