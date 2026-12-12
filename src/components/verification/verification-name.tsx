"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import { Card } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { zodFieldErrors } from "@/lib/action-result";
import { verificationNameSchema } from "@/lib/auth/schemas";
import type { VerificationName } from "@/lib/verification/name-match";

export const BARCODE_FORM_ID = "barkod-dogrulama";

const NameContext = createContext<() => VerificationName | null>(() => null);
export function useVerificationName() {
  return useContext(NameContext);
}

/** İki yöntemde de aynı ad ve soyadı kullan. Yöntem değişince tekrar girilmesi gerekmez. */
export function VerificationNameFields({
  barcodeMode,
  disabled,
  children,
}: {
  barcodeMode: boolean;
  disabled: boolean;
  children: ReactNode;
}) {
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const form = barcodeMode ? BARCODE_FORM_ID : undefined;

  function readName() {
    const parsed = verificationNameSchema.safeParse({ firstName, lastName });
    if (parsed.success) {
      setErrors({});
      return parsed.data;
    }
    const issues = zodFieldErrors(parsed.error);
    setErrors(issues);
    document.getElementById(issues.firstName ? "firstName" : "lastName")?.focus();
    return null;
  }

  return (
    <NameContext.Provider value={readName}>
      {!disabled ? (
        <Card id="kimlik-adi" className="flex scroll-mt-20 flex-col gap-3 p-4 sm:p-5">
          <h2 className="t-card text-ink">Kimliğindeki ad ve soyad</h2>
          <p className="t-body t-prose text-ink-2">
            Adını ve soyadını belgende yazdığı gibi gir. Bu bilgileri yalnızca doğrulama için kullanırız.
            Diğer kullanıcılar tercih ettiğin ismi görür.
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field id="firstName" label="Ad" error={errors.firstName}>
              <Input
                name="firstName"
                form={form}
                value={firstName}
                onChange={(event) => setFirstName(event.target.value)}
                autoComplete="given-name"
                maxLength={40}
                required
              />
            </Field>
            <Field id="lastName" label="Soyad" error={errors.lastName}>
              <Input
                name="lastName"
                form={form}
                value={lastName}
                onChange={(event) => setLastName(event.target.value)}
                autoComplete="family-name"
                maxLength={40}
                required
              />
            </Field>
          </div>
        </Card>
      ) : null}
      {children}
    </NameContext.Provider>
  );
}
