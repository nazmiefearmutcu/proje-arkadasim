"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { focusRing } from "@/components/ui/styles";
import { cn } from "@/lib/cn";

/**
 * KVKK başvuru e-postasını düğmeye basınca gösterir. Adres sayfanın HTML'inde düz metin olarak yer almaz
 * (iki parça hâlinde gelir); adres toplayan botlar bulamaz, kullanıcı tek tıkla görür ve e-posta açabilir.
 */
export function RevealEmail({ user, domain }: { user: string; domain: string }) {
  const [shown, setShown] = useState(false);
  const linkRef = useRef<HTMLAnchorElement>(null);

  // Düğme kaybolunca odak sayfanın başına düşmesin; görünen adrese geçsin (ekran okuyucu da okur).
  useEffect(() => {
    if (shown) linkRef.current?.focus();
  }, [shown]);

  if (!shown) {
    return (
      <Button variant="secondary" className="w-fit" onClick={() => setShown(true)}>
        E-posta adresini göster
      </Button>
    );
  }

  const email = `${user}@${domain}`;
  return (
    <a
      ref={linkRef}
      href={`mailto:${email}`}
      className={cn("w-fit break-all rounded-control text-pen underline underline-offset-2", focusRing)}
    >
      {email}
    </a>
  );
}
