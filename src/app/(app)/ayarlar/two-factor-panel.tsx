"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useActionState, useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input, type InputProps } from "@/components/ui/input";
import { focusRing } from "@/components/ui/styles";
import type { ActionResult } from "@/lib/action-result";
import type { TwoFactorSetup } from "@/lib/auth/two-factor/service";
import { androidBridge } from "@/lib/mobile-bridge";
import {
  confirmTwoFactorSetupAction,
  disableTwoFactorAction,
  regenerateRecoveryCodesAction,
  startTwoFactorSetupAction,
} from "@/lib/settings/two-factor-actions";

type CodesResult = ActionResult<{ recoveryCodes: string[] }>;

interface TwoFactorPanelProps {
  configured: boolean;
  enabled: boolean;
  enabledAtText: string | null;
  remainingRecoveryCodes: number;
}

/**
 * Ayarlar > İki adımlı doğrulama. Kapalıyken kurulum (şifre → QR kodu → kod), açıkken kurtarma kodlarını
 * yenileme ve kapatma. Kurtarma kodları yalnız üretildikleri anda bir kez gösterilir.
 */
export function TwoFactorPanel({ configured, enabled, enabledAtText, remainingRecoveryCodes }: TwoFactorPanelProps) {
  const router = useRouter();
  const [codes, setCodes] = useState<string[] | null>(null);
  // Alt formları baştan kurmak için: kodlar kaydedilince ya da kapatılınca eski form durumları silinir.
  const [round, setRound] = useState(0);
  const restart = useCallback(() => {
    setRound((value) => value + 1);
    router.refresh();
  }, [router]);

  if (!configured) {
    return <p className="t-body text-ink-2">İki adımlı doğrulama bu sunucuda henüz kullanılamıyor.</p>;
  }
  if (codes) {
    return (
      <RecoveryCodes
        codes={codes}
        onDone={() => {
          setCodes(null);
          restart();
        }}
      />
    );
  }
  return enabled ? (
    <EnabledView
      key={`on-${round}`}
      enabledAtText={enabledAtText}
      remainingRecoveryCodes={remainingRecoveryCodes}
      onCodes={setCodes}
      onDisabled={restart}
    />
  ) : (
    <SetupFlow key={`off-${round}`} onCodes={setCodes} />
  );
}

function ErrorText({ state }: { state: ActionResult<unknown> | null }) {
  if (!state || state.ok || state.fieldErrors) return null;
  return (
    <p role="alert" className="t-meta text-danger">
      {state.error}
    </p>
  );
}

function fieldErrorsOf(state: ActionResult<unknown> | null): Record<string, string> {
  return state && !state.ok ? (state.fieldErrors ?? {}) : {};
}

/**
 * Kod alanı: uygulama kodu ya da (açıkken) kurtarma kodu. Field'ın verdiği id ve aria özniteliklerini
 * input'a geçirir; yoksa etiket alana bağlanmaz ve hata mesajı ekran okuyucuya ulaşmaz.
 */
function CodeInput({ allowRecovery, ...rest }: { allowRecovery: boolean } & InputProps) {
  return (
    <Input
      {...rest}
      name="code"
      autoComplete="one-time-code"
      inputMode={allowRecovery ? "text" : "numeric"}
      autoCapitalize="none"
      spellCheck={false}
      maxLength={allowRecovery ? 16 : 6}
    />
  );
}

function SetupFlow({ onCodes }: { onCodes: (codes: string[]) => void }) {
  const [startState, startAction, startPending] = useActionState<ActionResult<TwoFactorSetup> | null, FormData>(
    startTwoFactorSetupAction,
    null,
  );
  const [confirmState, confirmAction, confirmPending] = useActionState<CodesResult | null, FormData>(
    confirmTwoFactorSetupAction,
    null,
  );

  useEffect(() => {
    if (confirmState?.ok && confirmState.data) onCodes(confirmState.data.recoveryCodes);
  }, [confirmState, onCodes]);

  const setup = startState?.ok ? startState.data : undefined;

  if (!setup) {
    const errors = fieldErrorsOf(startState);
    return (
      <div className="flex flex-col gap-4">
        <p className="t-body text-ink-2">
          Girişte şifrene ek olarak telefonundaki doğrulama uygulamasının ürettiği kod da istenir. Şifren ele
          geçse bile hesabına girilemez. Google Authenticator, Microsoft Authenticator, 1Password gibi herhangi bir
          doğrulama uygulaması kullanılabilir.
        </p>
        <form action={startAction} className="flex flex-col gap-4" noValidate>
          <Field id="two-factor-start-password" label="Mevcut şifre" error={errors.password}>
            <Input name="password" type="password" autoComplete="current-password" />
          </Field>
          <ErrorText state={startState} />
          <div>
            <Button type="submit" variant="secondary" loading={startPending}>
              Kurulumu başlat
            </Button>
          </div>
        </form>
      </div>
    );
  }

  const errors = fieldErrorsOf(confirmState);
  return (
    <div className="flex flex-col gap-5">
      <ol className="flex list-decimal flex-col gap-2 pl-5 t-body text-ink-2">
        <li>Telefonunda doğrulama uygulamasını aç ve yeni hesap ekle.</li>
        <li>Aşağıdaki QR kodunu okut. Okutamıyorsan anahtarı elle yaz.</li>
        <li>Uygulamada görünen 6 haneli kodu aşağıya yaz.</li>
      </ol>
      <div className="flex flex-col items-start gap-3">
        <Image
          src={setup.qrSvgDataUrl}
          alt="İki adımlı doğrulama için QR kodu"
          width={200}
          height={200}
          unoptimized
          className="rounded-control border border-line bg-white p-1"
        />
        <a href={setup.otpauthUri} className={`inline-flex min-h-11 items-center rounded-control t-label text-pen ${focusRing}`}>
          Bu cihazdaki doğrulama uygulamasında aç
        </a>
        <div className="flex flex-col gap-1">
          <span className="t-meta text-ink-3">Elle giriş anahtarı</span>
          <code className="break-all rounded-control bg-surface-2 px-2 py-1 font-mono text-[14px] text-ink">
            {setup.secretDisplay}
          </code>
        </div>
      </div>
      <form action={confirmAction} className="flex flex-col gap-4" noValidate>
        <Field id="two-factor-confirm-code" label="Uygulamadaki kod" error={errors.code}>
          <CodeInput allowRecovery={false} />
        </Field>
        <ErrorText state={confirmState} />
        <div>
          <Button type="submit" loading={confirmPending}>
            Doğrula ve aç
          </Button>
        </div>
      </form>
    </div>
  );
}

function EnabledView({
  enabledAtText,
  remainingRecoveryCodes,
  onCodes,
  onDisabled,
}: {
  enabledAtText: string | null;
  remainingRecoveryCodes: number;
  onCodes: (codes: string[]) => void;
  onDisabled: () => void;
}) {
  const [mode, setMode] = useState<"regenerate" | "disable" | null>(null);
  const [regenState, regenAction, regenPending] = useActionState<CodesResult | null, FormData>(
    regenerateRecoveryCodesAction,
    null,
  );
  const [disableState, disableAction, disablePending] = useActionState<ActionResult | null, FormData>(
    disableTwoFactorAction,
    null,
  );

  useEffect(() => {
    if (regenState?.ok && regenState.data) onCodes(regenState.data.recoveryCodes);
  }, [regenState, onCodes]);
  useEffect(() => {
    if (disableState?.ok) onDisabled();
  }, [disableState, onDisabled]);

  const state = mode === "regenerate" ? regenState : mode === "disable" ? disableState : null;
  const errors = fieldErrorsOf(state);

  return (
    <div className="flex flex-col gap-4">
      <p className="t-body text-ink-2">
        <span className="font-[650] text-ok">Açık.</span>{" "}
        {enabledAtText ? `${enabledAtText} tarihinden beri girişte doğrulama kodu isteniyor. ` : null}
        Kalan kurtarma kodu: {remainingRecoveryCodes}.
      </p>
      {remainingRecoveryCodes <= 3 ? (
        <p className="t-meta text-warn">Kurtarma kodun azaldı. Yeni kodlar oluşturman önerilir.</p>
      ) : null}

      {mode === null ? (
        <div className="flex flex-wrap gap-3">
          <Button type="button" variant="secondary" onClick={() => setMode("regenerate")}>
            Yeni kurtarma kodları
          </Button>
          <Button type="button" variant="ghost" onClick={() => setMode("disable")}>
            Kapat
          </Button>
        </div>
      ) : (
        <form action={mode === "regenerate" ? regenAction : disableAction} className="flex flex-col gap-4" noValidate>
          <p className="t-meta text-ink-3">
            {mode === "regenerate"
              ? "Eski kurtarma kodların geçersiz olur. Onaylamak için şifreni ve uygulamadaki kodu yaz."
              : "Kapatırsan girişte yalnız şifren istenir. Onaylamak için şifreni ve uygulamadaki kodu (ya da bir kurtarma kodunu) yaz."}
          </p>
          <Field id={`two-factor-${mode}-password`} label="Mevcut şifre" error={errors.password}>
            <Input name="password" type="password" autoComplete="current-password" />
          </Field>
          <Field id={`two-factor-${mode}-code`} label="Doğrulama kodu" error={errors.code}>
            <CodeInput allowRecovery />
          </Field>
          <ErrorText state={state} />
          <div className="flex flex-wrap gap-3">
            <Button
              type="submit"
              variant={mode === "disable" ? "danger" : "primary"}
              loading={mode === "regenerate" ? regenPending : disablePending}
            >
              {mode === "regenerate" ? "Kodları yenile" : "İki adımlı doğrulamayı kapat"}
            </Button>
            <Button type="button" variant="ghost" onClick={() => setMode(null)}>
              Vazgeç
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}

function RecoveryCodes({ codes, onDone }: { codes: string[]; onDone: () => void }) {
  const [copied, setCopied] = useState(false);
  const text = `ProBuddy kurtarma kodları (her biri bir kez kullanılır)\n\n${codes.join("\n")}\n`;

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      // Android uygulamasının WebView'unda pano API'si kapalı olabilir: köprü kopyalar.
      const bridge = androidBridge();
      if (bridge) {
        bridge.copyText(text);
        setCopied(true);
      } else {
        setCopied(false);
      }
    }
  }

  function download() {
    const fileName = "probuddy-kurtarma-kodlari.txt";
    // WebView blob indirmesini desteklemez: uygulamanın içinde dosyayı köprü kaydeder.
    const bridge = androidBridge();
    if (bridge) {
      bridge.saveText(fileName, text);
      return;
    }
    const url = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = fileName;
    link.click();
    // Hemen iptal edilirse bazı tarayıcılar indirmeyi başlatamaz.
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }

  return (
    <div className="flex flex-col gap-4">
      <p role="status" className="t-body text-ink">
        <span className="font-[650] text-ok">İki adımlı doğrulama hazır.</span> Kurtarma kodlarını şimdi kaydet: bir
        daha gösterilmeyecekler. Telefonuna ulaşamazsan her biri girişte bir kez kullanılabilir.
      </p>
      <ul className="grid grid-cols-2 gap-2 rounded-control bg-surface-2 p-3 font-mono text-[15px] text-ink">
        {codes.map((code) => (
          <li key={code}>{code}</li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-3">
        <Button type="button" variant="secondary" onClick={copy}>
          {copied ? "Kopyalandı" : "Kopyala"}
        </Button>
        <Button type="button" variant="secondary" onClick={download}>
          İndir (.txt)
        </Button>
        <Button type="button" onClick={onDone}>
          Kaydettim
        </Button>
      </div>
    </div>
  );
}
