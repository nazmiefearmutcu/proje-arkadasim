// `npm run reset-2fa -- <e-posta>`: bir hesabın iki adımlı doğrulamasını kapatır (telefonunu ve kurtarma
// kodlarını kaybeden kullanıcı için). Yalnız sunucuya erişimi olan kişi çalıştırabilir; kullanıcı şifresiyle
// girip Ayarlar'dan yeniden kurar. Çalıştırmadan önce isteğin gerçekten hesap sahibinden geldiğini doğrulayın
// (ör. hesaba kayıtlı e-posta adresinden yazışma).
import { db } from "../src/lib/db";

async function main(): Promise<void> {
  const args = process.argv.slice(2).filter((arg) => arg !== "--");
  if (args.length !== 1) {
    console.error("Kullanım: npm run reset-2fa -- <e-posta>");
    process.exitCode = 1;
    return;
  }
  const email = args[0].trim().toLowerCase();
  const user = await db.user.findUnique({ where: { email }, select: { id: true, twoFactorEnabledAt: true } });
  if (!user) {
    console.error("Bu e-postayla bir hesap yok.");
    process.exitCode = 1;
    return;
  }

  await db.$transaction([
    db.user.update({
      where: { id: user.id },
      data: { twoFactorSecret: null, twoFactorEnabledAt: null, twoFactorLastStep: null },
    }),
    db.twoFactorRecoveryCode.deleteMany({ where: { userId: user.id } }),
    db.loginChallenge.deleteMany({ where: { userId: user.id } }),
  ]);
  console.info(
    user.twoFactorEnabledAt
      ? "İki adımlı doğrulama kapatıldı. Kullanıcı şifresiyle girip Ayarlar'dan yeniden kurabilir."
      : "Bu hesapta iki adımlı doğrulama zaten kapalıydı; bekleyen kurulum varsa silindi.",
  );
}

main()
  .catch((error: unknown) => {
    const name = error instanceof Error ? error.name : "bilinmeyen";
    console.error(`İki adımlı doğrulama sıfırlanamadı (${name}). DATABASE_URL değerini kontrol edin.`);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
