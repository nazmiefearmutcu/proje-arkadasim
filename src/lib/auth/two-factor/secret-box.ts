import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

// TOTP sırları veritabanında AES-256-GCM ile şifreli durur. Anahtar TWO_FACTOR_KEY ortam değişkenidir
// (64 haneli hex, 32 bayt). Veritabanı tek başına sızsa bile sırlar okunamaz. Şifreli metin kullanıcı
// kimliğine bağlanır (AAD): bir kullanıcının sırrı başka bir kullanıcının satırına taşınırsa açılmaz.
// Anahtar değişir ya da kaybolursa açık iki adımlı doğrulamalar çözülemez; anahtar yedeklenmelidir.

const FORMAT_VERSION = "v1";

export class TwoFactorConfigError extends Error {
  constructor() {
    super("TWO_FACTOR_KEY tanımlı değil ya da 64 haneli hex değil.");
    this.name = "TwoFactorConfigError";
  }
}

function key(): Buffer {
  const hex = (process.env.TWO_FACTOR_KEY ?? "").trim();
  if (!/^[0-9a-fA-F]{64}$/.test(hex)) throw new TwoFactorConfigError();
  return Buffer.from(hex, "hex");
}

/** Sunucuda iki adımlı doğrulama anahtarı tanımlı mı (değilse kurulum ve doğrulama kapalıdır). */
export function isTwoFactorConfigured(): boolean {
  try {
    key();
    return true;
  } catch {
    return false;
  }
}

/** Sırrı şifreler: "v1.<iv>.<etiket>.<şifreli metin>" (base64url). */
export function sealSecret(plain: string, userId: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  cipher.setAAD(Buffer.from(userId, "utf8"));
  const encrypted = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [FORMAT_VERSION, iv.toString("base64url"), tag.toString("base64url"), encrypted.toString("base64url")].join(
    ".",
  );
}

/** Şifreli sırrı açar. Biçim bozuksa, anahtar ya da kullanıcı uymuyorsa hata fırlatır. */
export function openSecret(sealed: string, userId: string): string {
  const [version, iv, tag, encrypted] = sealed.split(".");
  if (version !== FORMAT_VERSION || !iv || !tag || !encrypted) {
    throw new Error("Şifreli iki adımlı doğrulama sırrının biçimi tanınmadı.");
  }
  const decipher = createDecipheriv("aes-256-gcm", key(), Buffer.from(iv, "base64url"));
  decipher.setAAD(Buffer.from(userId, "utf8"));
  decipher.setAuthTag(Buffer.from(tag, "base64url"));
  return Buffer.concat([decipher.update(Buffer.from(encrypted, "base64url")), decipher.final()]).toString("utf8");
}
