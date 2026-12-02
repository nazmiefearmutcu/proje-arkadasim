"use client";

import { useActionState, useState } from "react";
import type { ActionResult } from "@/lib/action-result";
import { cancelTwoFactorLoginAction, verifyTwoFactorLoginAction } from "@/lib/auth/two-factor-login-action";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { focusRing } from "@/components/ui/styles";
import { FormAlert } from "./form-alert";

const linkButton = `inline-flex min-h-11 w-fit items-center rounded-control px-1 t-label text-pen ${focusRing}`;

/** Girişin ikinci adımı: doğrulama uygulaması kodu ya da kurtarma kodu. */
export function TwoFactorLoginForm() {
  const [state, formAction, pending] = useActionState<ActionResult | null, FormData>(
    verifyTwoFactorLoginAction,
    null,
  );
  const [useRecovery, setUseRecovery] = useState(false);

  const fieldErrors = state && !state.ok ? (state.fieldErrors ?? {}) : {};
  const generalError = state && !state.ok && !state.fieldErrors ? state.error : null;

  return (
    <div className="flex flex-col gap-6">
      <form action={formAction} noValidate className="flex flex-col gap-5">
        {generalError ? <FormAlert tone="danger">{generalError}</FormAlert> : null}

        <Field
          id="two-factor-code"
          label={useRecovery ? "Kurtarma kodu" : "Doğrulama kodu"}
          hint={
            useRecovery
              ? "Kurulumda kaydettiğin kodlardan birini yaz (ör. abcde-fghjk). Her kod yalnız bir kez kullanılır."
              : "Doğrulama uygulamandaki (Google Authenticator, Microsoft Authenticator vb.) 6 haneli kod."
          }
          error={fieldErrors.code}
        >
          <Input
            key={useRecovery ? "recovery" : "app"}
            name="code"
            autoComplete={useRecovery ? "off" : "one-time-code"}
            inputMode={useRecovery ? "text" : "numeric"}
            autoCapitalize="none"
            spellCheck={false}
            maxLength={useRecovery ? 16 : 6}
          />
        </Field>

        <Button type="submit" loading={pending} className="w-full">
          Doğrula ve giriş yap
        </Button>
      </form>

      <div className="flex flex-col gap-1 border-t border-line pt-5">
        <button type="button" className={linkButton} onClick={() => setUseRecovery((value) => !value)}>
          {useRecovery ? "Uygulama kodunu kullan" : "Telefonuna ulaşamıyor musun? Kurtarma kodu kullan"}
        </button>
        <form action={cancelTwoFactorLoginAction}>
          <button type="submit" className={linkButton}>
            Başka bir hesapla giriş yap
          </button>
        </form>
      </div>
    </div>
  );
}
