/**
 * Sitenin dışarıdan erişilen kök adresi (`APP_URL`, sondaki eğik çizgi olmadan). Tanımsız ya da geçersizse
 * null döner; çağıran taraf mutlak adres üretmekten vazgeçer. İstek başlıklarından türetilmez.
 */
export function publicSiteUrl(): string | null {
  const raw = (process.env.APP_URL ?? "").trim().replace(/\/+$/, "");
  if (raw.length === 0) return null;
  try {
    const url = new URL(raw);
    return url.protocol === "http:" || url.protocol === "https:" ? raw : null;
  } catch {
    return null;
  }
}
