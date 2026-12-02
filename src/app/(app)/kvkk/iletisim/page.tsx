import Link from "next/link";
import { LEGAL, optionalControllerDetails } from "@/config/legal";
import { LegalDocument, LegalList, LegalSection } from "@/components/legal/legal-document";
import { RevealEmail } from "@/components/legal/reveal-email";

// İletişim bilgisi tek bu sayfada durur; diğer sayfalar buraya bağlantı verir. Arama motorlarında
// listelenmez (site haritasında da yoktur); e-posta adresi düğmeye basınca görünür.
export const metadata = {
  title: "İletişim ve KVKK başvurusu",
  robots: { index: false, follow: true },
};

export default function Page() {
  const details = optionalControllerDetails();
  return (
    <LegalDocument
      title="İletişim ve KVKK başvurusu"
      description="Veri sorumlusuna nasıl ulaşacağını ve kişisel verilerinle ilgili nasıl başvuracağını anlatır."
    >
      <LegalSection title="Veri sorumlusu">
        <p>
          {LEGAL.controllerName} ({LEGAL.controllerKind}). Platformu kendi adına işletir ve platformda işlenen
          kişisel verilerin veri sorumlusudur.
        </p>
        {details.length > 0 && <LegalList items={details} />}
      </LegalSection>

      <LegalSection title="E-posta">
        <p>Sorularını ve KVKK başvurularını bu adrese gönderebilirsin:</p>
        <RevealEmail user={LEGAL.emailUser} domain={LEGAL.emailDomain} />
      </LegalSection>

      <LegalSection title="Başvuru">
        <p>
          KVKK m.11&apos;deki haklarını (verilerine erişme, düzeltme, silme gibi) kullanmak için bu adrese, platforma
          kayıtlı e-posta adresinden yaz; böylece başvurunun sana ait olduğu doğrulanabilir. Başvurular en geç 30 gün
          içinde yanıtlanır (KVKK m.13). Hangi haklara sahip olduğun{" "}
          <Link href="/kvkk/aydinlatma" className="text-pen underline">
            aydınlatma metninde
          </Link>{" "}
          yazılıdır.
        </p>
        <p>
          Verilerinin dökümünü indirmek, açık rızanı geri almak ya da hesabını silmek için başvuru gerekmez; bunları{" "}
          <Link href="/ayarlar" className="text-pen underline">
            Ayarlar
          </Link>{" "}
          sayfasından kendin yapabilirsin.
        </p>
      </LegalSection>
    </LegalDocument>
  );
}
