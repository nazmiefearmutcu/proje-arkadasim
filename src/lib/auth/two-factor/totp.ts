import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

// Zamana dayalı tek kullanımlık şifre (TOTP, RFC 6238). Google Authenticator, Microsoft Authenticator,
// 1Password gibi uygulamaların varsayılanı: HMAC-SHA1, 6 hane, 30 saniye.

export const TOTP_PERIOD_SECONDS = 30;
export const TOTP_DIGITS = 6;
export const TOTP_ISSUER = "ProBuddy";
/** Saat kayması için kabul edilen komşu adım sayısı (±30 sn). */
const WINDOW_STEPS = 1;
/** 160 bit sır (RFC 4226 önerisi). */
const SECRET_BYTES = 20;
const BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

/** RFC 4648 base32, dolgu karakteri olmadan (doğrulama uygulamalarının beklediği biçim). */
export function base32Encode(bytes: Uint8Array): string {
  let value = 0;
  let bits = 0;
  let out = "";
  for (const byte of bytes) {
    value = ((value << 8) | byte) & 0xffff;
    bits += 8;
    while (bits >= 5) {
      out += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  return out;
}

/** Base32 çözer; boşluk, tire ve dolgu yok sayılır. Geçersiz karakterde null döner. */
export function base32Decode(input: string): Buffer | null {
  const clean = input.toUpperCase().replace(/[\s=-]/g, "");
  if (clean.length === 0) return null;
  let value = 0;
  let bits = 0;
  const out: number[] = [];
  for (const char of clean) {
    const index = BASE32_ALPHABET.indexOf(char);
    if (index === -1) return null;
    value = ((value << 5) | index) & 0xffff;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

/** Yeni, rastgele bir TOTP sırrı (base32, 32 karakter). */
export function generateTotpSecret(): string {
  return base32Encode(randomBytes(SECRET_BYTES));
}

/** HOTP (RFC 4226): sayaç için kodu üretir. */
export function hotp(secret: Buffer, counter: number, digits: number = TOTP_DIGITS): string {
  const message = Buffer.alloc(8);
  message.writeBigUInt64BE(BigInt(counter));
  const hmac = createHmac("sha1", secret).update(message).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const binary =
    ((hmac[offset] & 0x7f) << 24) | (hmac[offset + 1] << 16) | (hmac[offset + 2] << 8) | hmac[offset + 3];
  return String(binary % 10 ** digits).padStart(digits, "0");
}

/** Zamanın 30 saniyelik adımı. */
export function totpStep(nowMs: number = Date.now()): number {
  return Math.floor(nowMs / 1000 / TOTP_PERIOD_SECONDS);
}

/** Girilen kodu 6 haneye indirger (boşluklar atılır); biçim uymuyorsa null. */
export function normalizeTotpCode(input: string): string | null {
  const code = input.replace(/\s/g, "");
  return new RegExp(`^\\d{${TOTP_DIGITS}}$`).test(code) ? code : null;
}

/**
 * Kodu doğrular ve eşleşen adımı döner; eşleşmezse null. ±1 adım saat kaymasına izin verilir.
 * `lastStep` verilirse o adım ve öncesi reddedilir: aynı kod (ya da daha eski bir kod) ikinci kez geçmez.
 */
export function verifyTotp(
  secretBase32: string,
  input: string,
  { nowMs = Date.now(), lastStep = null }: { nowMs?: number; lastStep?: number | null } = {},
): number | null {
  const code = normalizeTotpCode(input);
  const secret = base32Decode(secretBase32);
  if (!code || !secret) return null;

  const current = totpStep(nowMs);
  let matched: number | null = null;
  for (let step = current - WINDOW_STEPS; step <= current + WINDOW_STEPS; step += 1) {
    if (lastStep !== null && step <= lastStep) continue;
    // Sabit zamanlı karşılaştırma; eşleşme bulunsa da döngü bitirilir (zamanlama farkı oluşmasın).
    if (timingSafeEqual(Buffer.from(hotp(secret, step)), Buffer.from(code)) && matched === null) matched = step;
  }
  return matched;
}

/** Doğrulama uygulamasının QR kodundan okuduğu adres (otpauth://totp/...). */
export function otpauthUri(secretBase32: string, account: string): string {
  const label = `${encodeURIComponent(TOTP_ISSUER)}:${encodeURIComponent(account)}`;
  const params = new URLSearchParams({
    secret: secretBase32,
    issuer: TOTP_ISSUER,
    algorithm: "SHA1",
    digits: String(TOTP_DIGITS),
    period: String(TOTP_PERIOD_SECONDS),
  });
  return `otpauth://totp/${label}?${params.toString()}`;
}

/** Elle girişte okunaklı olsun diye sırrı dörtlü gruplara böler. */
export function formatSecretForDisplay(secretBase32: string): string {
  return secretBase32.replace(/(.{4})/g, "$1 ").trim();
}
