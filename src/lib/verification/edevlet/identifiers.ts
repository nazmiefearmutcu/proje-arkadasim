// e-Devlet sorgusu için kullanıcı girdileri (spec 2026-11-27 §4). Saf işlevler.

/** e-Devlet formundaki barkod alanının üst sınırı (maxlength="50"). */
export const BARCODE_MAX_LENGTH = 50;
const BARCODE_MIN_LENGTH = 8;

/**
 * Barkodu sorgulanabilir biçime getirir: boşluklar atılır, harfler büyütülür. Yalnız ASCII harf, rakam
 * ve tire kabul edilir; uymayan girdi için null döner.
 */
export function normalizeBarcode(raw: string): string | null {
  // e-Devlet barkodları ASCII harf ve rakamdır. Türkçe büyütme kullanılmaz: küçük "i" "İ" olmamalı.
  const value = raw.replace(/\s+/g, "").toUpperCase();
  if (value.length < BARCODE_MIN_LENGTH || value.length > BARCODE_MAX_LENGTH) return null;
  // Rakam şartı yok: YÖK barkodları (ör. "YOKOG...") yalnız harften de oluşabilir.
  if (!/^[A-Z0-9-]+$/.test(value)) return null;
  return value;
}

// --- Belgeden otomatik okuma -------------------------------------------------------------------
// e-Devlet belgesinin (PDF metni ya da fotoğrafın OCR metni) içinden barkod numarası ve T.C. kimlik no
// bulunur; kullanıcı elle yazmaz. Emin olunamayan durumda null döner (yanlış barkodla e-Devlet'e sorup
// deneme hakkı yakmaktansa kullanıcıya düzeltmesi için gösterilir).

/** Barkoda benzeyen ASCII büyük harf/rakam/tire dizileri (Türkçe harfli kelimeler zaten eşleşmez). */
const BARCODE_TOKEN = /(?<![A-Za-z0-9-])[A-Z0-9][A-Z0-9-]{6,48}[A-Z0-9](?![A-Za-z0-9-])/g;
/** "Barkod", "BARKOD NO", "Barkod Numarası" gibi etiketler. */
const BARCODE_LABEL = /barkod/giu;
const TCKN_TOKEN = /(?<!\d)[1-9]\d{10}(?!\d)/g;
/** "T.C. Kimlik No", "TC KİMLİK NO" (Türkçe büyük İ dahil). */
const TCKN_LABEL = /k[iİıI]ml[iİıI]k/giu;
/** Etiketten sonra değerin aranacağı uzaklık (karakter). */
const LABEL_WINDOW = 120;

function labelPositions(text: string, label: RegExp): number[] {
  return [...text.matchAll(label)].map((match) => (match.index ?? 0) + match[0].length);
}

function nearLabel(index: number, labels: number[]): boolean {
  return labels.some((end) => index >= end && index - end <= LABEL_WINDOW);
}

/** Etiketin hemen ardından boşlukla bölünmüş barkod (ör. "Barkod: YOKOB 1234 ABCD 5678"). */
function labelledSplitBarcodes(text: string): string[] {
  const found: string[] = [];
  for (const end of labelPositions(text, BARCODE_LABEL)) {
    const after = text.slice(end, end + LABEL_WINDOW).replace(/^\s*(?:no|numaras[ıi])?\.?\s*[:：]?\s*/iu, "");
    const match = /^([A-Z0-9]{2,}(?:[ -][A-Z0-9]{2,}){1,7})/.exec(after);
    const value = match ? normalizeBarcode(match[1]) : null;
    if (value && /\d/.test(value) && /[A-Z]/.test(value)) found.push(value);
  }
  return found;
}

/**
 * Metindeki e-Devlet barkodunu bulur. Aday: 8–50 karakter, ASCII büyük harf/rakam/tire; yalnız rakam
 * değil (öğrenci no, T.C. no) ve harften oluşuyorsa YÖK barkodu ("YOK…") olmalı (büyük harfli
 * İngilizce kelimeler barkod sayılmaz). "Barkod" etiketine yakın, "YOK" ile başlayan ve harf+rakam
 * karışık adaylar öne alınır. En iyi puanda birden çok farklı aday kalırsa null döner.
 */
export function findBarcode(text: string): string | null {
  const labels = labelPositions(text, BARCODE_LABEL);
  const scores = new Map<string, number>();
  const add = (value: string, score: number) => scores.set(value, Math.max(scores.get(value) ?? 0, score));

  for (const match of text.matchAll(BARCODE_TOKEN)) {
    const value = normalizeBarcode(match[0]);
    if (!value || /^[\d-]+$/.test(value)) continue;
    const hasDigit = /\d/.test(value);
    if (!hasDigit && !value.startsWith("YOK")) continue;
    let score = 1;
    if (nearLabel(match.index ?? 0, labels)) score += 4;
    if (value.startsWith("YOK")) score += 3;
    if (hasDigit && /[A-Z]/.test(value)) score += 1;
    if (value.length >= 12 && value.length <= 30) score += 1;
    add(value, score);
  }
  for (const value of labelledSplitBarcodes(text)) add(value, 6);

  let best: string | null = null;
  let bestScore = 0;
  let tie = false;
  for (const [value, score] of scores) {
    if (score > bestScore) {
      best = value;
      bestScore = score;
      tie = false;
    } else if (score === bestScore) {
      tie = true;
    }
  }
  // Etikete yakın ya da YOK önekli olmayan aday (ör. belge no) barkod sayılmaz: yanlış barkodla e-Devlet'e
  // sormak kullanıcının deneme hakkını yakar.
  if (!best || tie || bestScore < 4) return null;
  return best;
}

/**
 * Metindeki T.C. kimlik numarasını bulur: kontrol haneleri tutan 11 haneli sayı. Birden çok farklı
 * numara varsa "Kimlik" etiketine yakın olan seçilir; yine de belirsizse null döner.
 */
export function findTckn(text: string): string | null {
  const labels = labelPositions(text, TCKN_LABEL);
  const valid = new Map<string, boolean>();
  for (const match of text.matchAll(TCKN_TOKEN)) {
    const value = normalizeTckn(match[0]);
    if (!value) continue;
    valid.set(value, (valid.get(value) ?? false) || nearLabel(match.index ?? 0, labels));
  }
  if (valid.size === 0) return null;
  if (valid.size === 1) return [...valid.keys()][0];
  const labelled = [...valid].filter(([, near]) => near).map(([value]) => value);
  return labelled.length === 1 ? labelled[0] : null;
}

export interface DocumentIdentifiers {
  barcode: string | null;
  tckn: string | null;
}

/** Belge metninden e-Devlet sorgusu için gereken iki bilgiyi okur. */
export function readDocumentIdentifiers(text: string): DocumentIdentifiers {
  return { barcode: findBarcode(text), tckn: findTckn(text) };
}

/**
 * T.C. kimlik numarası doğrulaması: 11 hane, ilk hane 0 değil, 10. ve 11. hane kontrol haneleri tutar.
 * Geçerliyse rakamlardan oluşan dizeyi, değilse null döner.
 */
export function normalizeTckn(raw: string): string | null {
  const value = raw.replace(/\s+/g, "");
  if (!/^[1-9]\d{10}$/.test(value)) return null;
  const digits = value.split("").map(Number);
  const odd = digits[0] + digits[2] + digits[4] + digits[6] + digits[8];
  const even = digits[1] + digits[3] + digits[5] + digits[7];
  const tenth = (((odd * 7 - even) % 10) + 10) % 10;
  if (tenth !== digits[9]) return null;
  const eleventh = digits.slice(0, 10).reduce((sum, digit) => sum + digit, 0) % 10;
  if (eleventh !== digits[10]) return null;
  return value;
}
