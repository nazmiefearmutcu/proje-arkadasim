import { verifyPassword } from "@/lib/auth/password";
import { db } from "@/lib/db";
import { LIMITS, rateLimit } from "@/lib/rate-limit";

/**
 * Mevcut şifre denetimlerinin hız sınırı (kullanıcı başına; şifre değiştirme, hesap silme ve iki adımlı
 * doğrulama ayarları ortak). Çalınmış bir oturum çereziyle şifrenin deneme yanılmayla bulunmasını engeller.
 * Sınır aşıldıysa kullanıcıya gösterilecek hata metnini, aşılmadıysa null döner.
 */
export function passwordCheckLimited(userId: string): string | null {
  const [limit, windowMs] = LIMITS.passwordCheck;
  const limited = rateLimit(`passwordCheck:${userId}`, limit, windowMs);
  if (limited.ok) return null;
  const minutes = Math.ceil(limited.retryAfterSec / 60);
  return `Çok fazla deneme yaptın. ${minutes} dakika sonra tekrar dene.`;
}

/** Oturumdaki kullanıcının mevcut şifresi doğru mu. */
export async function isCurrentPassword(userId: string, password: string): Promise<boolean> {
  if (!password) return false;
  const row = await db.user.findUnique({ where: { id: userId }, select: { passwordHash: true } });
  return Boolean(row && (await verifyPassword(password, row.passwordHash)));
}
