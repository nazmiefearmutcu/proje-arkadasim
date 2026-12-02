import { redirect } from "next/navigation";
import { TwoFactorLoginForm } from "@/components/auth/two-factor-login-form";
import { PageHeader } from "@/components/ui/page-header";
import { getCurrentUser } from "@/lib/auth/guards";
import { readLoginChallenge } from "@/lib/auth/two-factor/service";

export const metadata = { title: "İki adımlı doğrulama", robots: { index: false, follow: false } };

/** Girişin ikinci adımı. Yalnız şifresi doğru girilmiş, kodu bekleyen bir giriş varken açılır. */
export default async function Page() {
  if (await getCurrentUser()) redirect("/");
  if (!(await readLoginChallenge())) redirect("/giris?iki-adim=sure");

  return (
    <>
      <PageHeader
        title="İki adımlı doğrulama"
        description="Hesabında iki adımlı doğrulama açık. Girişi tamamlamak için doğrulama uygulamandaki kodu yaz."
      />
      <TwoFactorLoginForm />
    </>
  );
}
