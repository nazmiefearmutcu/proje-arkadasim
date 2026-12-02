import { randomInt } from "node:crypto";
import { hashToken } from "../tokens";

// Kurtarma kodları: telefon kaybolursa doğrulama uygulaması yerine bir kez kullanılır. Karışan harfler
// (i, l, o) ve rakamlar (0, 1) yoktur. Her kod 10 karakter (~49 bit); veritabanında yalnız SHA-256 özeti durur.

export const RECOVERY_CODE_COUNT = 10;
const ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789";
const CODE_LENGTH = 10;

/** Yeni kurtarma kodları ("abcde-fghjk" biçiminde, birbirinden farklı). */
export function generateRecoveryCodes(count: number = RECOVERY_CODE_COUNT): string[] {
  const codes = new Set<string>();
  while (codes.size < count) {
    let raw = "";
    for (let i = 0; i < CODE_LENGTH; i += 1) raw += ALPHABET[randomInt(ALPHABET.length)];
    codes.add(`${raw.slice(0, 5)}-${raw.slice(5)}`);
  }
  return [...codes];
}

/** Girilen kodu karşılaştırılabilir biçime indirger (büyük/küçük harf, boşluk, tire önemsiz); uymuyorsa null. */
export function normalizeRecoveryCode(input: string): string | null {
  const clean = input.toLowerCase().replace(/[\s-]/g, "");
  if (clean.length !== CODE_LENGTH) return null;
  for (const char of clean) {
    if (!ALPHABET.includes(char)) return null;
  }
  return clean;
}

/** Kurtarma kodunun özeti (normalize edilmiş biçimden). */
export function hashRecoveryCode(normalized: string): string {
  return hashToken(`recovery:${normalized}`);
}
