import { randomBytes } from "node:crypto";
import { mkdir, readFile, readdir, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { stripImageMetadata } from "@/lib/image-metadata";
import { sniffFileType } from "@/lib/verification/sniff";

// Proje görseli dosyaları. Dosya adı `<24 hex>.<uzantı>` biçimindedir: tahmin edilemez, kullanıcı ya da
// proje kimliği taşımaz. Tür sihirli baytlardan belirlenir (istemcinin MIME'ına güvenilmez) ve EXIF
// konum/cihaz bilgisi yazılmadan önce atılır; görseller misafirlere de sunulur.

export const PROJECT_IMAGE_MAX_BYTES = 5 * 1024 * 1024;

// Testler PROJECT_IMAGE_DIR ile geçici bir klasöre yönlendirir.
export function projectImageDir(): string {
  const fromEnv = process.env.PROJECT_IMAGE_DIR?.trim();
  return fromEnv ? fromEnv : path.join(process.cwd(), "storage", "project-images");
}

export const PROJECT_IMAGE_FILE_PATTERN = /^[a-f0-9]{24}\.(jpg|png|webp)$/;

const EXTENSION = { jpeg: "jpg", png: "png", webp: "webp" } as const;
const CONTENT_TYPE = { jpg: "image/jpeg", png: "image/png", webp: "image/webp" } as const;

/** Kullanıcıya gösterilebilecek (Türkçe) yükleme hatası. */
export class ProjectImageError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ProjectImageError";
  }
}

/** Ad yalnız bizim ürettiğimiz biçimdeyse true; yol ayırıcı ve ".." içeremez. */
export function isProjectImageFileName(name: string): boolean {
  if (name.includes("/") || name.includes("\\") || name.includes("..")) return false;
  return PROJECT_IMAGE_FILE_PATTERN.test(name);
}

/** Görseli doğrular, meta verisini atar, diske yazar ve dosya adını döner. */
export async function writeProjectImageFile(bytes: Uint8Array): Promise<string> {
  if (bytes.byteLength === 0) throw new ProjectImageError("Seçtiğin dosya boş görünüyor.");
  if (bytes.byteLength > PROJECT_IMAGE_MAX_BYTES) throw new ProjectImageError("Görsel en fazla 5 MB olabilir.");
  const type = sniffFileType(bytes);
  if (type !== "jpeg" && type !== "png" && type !== "webp") {
    throw new ProjectImageError("Yalnızca JPEG, PNG veya WebP görsel yükleyebilirsin.");
  }

  const clean = stripImageMetadata(bytes, type);
  const fileName = `${randomBytes(12).toString("hex")}.${EXTENSION[type]}`;
  const dir = projectImageDir();
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, fileName), clean, { flag: "wx" });
  return fileName;
}

/** Verilen dosyaları siler. Geçersiz adları atlar; olmayan dosya hata vermez. */
export async function deleteProjectImageFiles(names: Iterable<string>): Promise<void> {
  const dir = projectImageDir();
  await Promise.all(
    [...names].filter(isProjectImageFileName).map((name) => rm(path.join(dir, name), { force: true })),
  );
}

/** Görseli okur. Ad geçersiz ya da dosya yoksa null. */
export async function readProjectImageFile(
  name: string,
): Promise<{ bytes: ArrayBuffer; contentType: string } | null> {
  if (!isProjectImageFileName(name)) return null;
  try {
    const buffer = await readFile(path.join(projectImageDir(), name));
    const bytes = buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength) as ArrayBuffer;
    const ext = name.slice(name.lastIndexOf(".") + 1) as keyof typeof CONTENT_TYPE;
    return { bytes, contentType: CONTENT_TYPE[ext] };
  } catch {
    return null;
  }
}

/**
 * Veritabanında karşılığı olmayan dosyaları siler (proje ya da hesap silinirken dosya silme adımı
 * yarıda kaldıysa). Yeni yazılmış dosyalar, satırı henüz oluşmamış olabileceği için `minAgeMs`
 * dolana kadar bırakılır. Silinen dosya sayısını döner.
 */
export async function sweepOrphanProjectImageFiles(
  known: ReadonlySet<string>,
  now: Date = new Date(),
  minAgeMs = 60 * 60 * 1000,
): Promise<number> {
  const dir = projectImageDir();
  let names: string[];
  try {
    names = await readdir(dir);
  } catch {
    return 0;
  }
  let removed = 0;
  for (const name of names) {
    if (!isProjectImageFileName(name) || known.has(name)) continue;
    try {
      const info = await stat(path.join(dir, name));
      if (now.getTime() - info.mtimeMs < minAgeMs) continue;
      await rm(path.join(dir, name), { force: true });
      removed += 1;
    } catch {
      // Başka bir istek bu arada silmiş olabilir.
    }
  }
  return removed;
}
