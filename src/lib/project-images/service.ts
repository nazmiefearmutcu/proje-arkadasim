import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import {
  ProjectImageError,
  deleteProjectImageFiles,
  sweepOrphanProjectImageFiles,
  writeProjectImageFile,
} from "./storage";
import { MAX_PROJECT_IMAGES, toProjectImageView, type ProjectImageView } from "./view";

// Proje içerik görselleri. Akış: kullanıcı formda görsel seçer, görsel hemen yüklenir ve projeye
// bağlanmamış (projectId boş) bir satır olur; form kaydedilince seçili görseller sırasıyla projeye
// bağlanır, formdan çıkarılanlar silinir. Hiç kaydedilmeyen görseller 24 saat sonra temizlenir.

export { MAX_PROJECT_IMAGES, IMAGE_ALT_MAX, projectImageUrl, toProjectImageView, projectImagesSelect } from "./view";
export type { ProjectImageView } from "./view";

/** Henüz projeye bağlanmamış görsel sınırı (kişi başına): sınırsız yükleme diski doldurmasın. */
export const MAX_PENDING_IMAGES = 12;
export const PENDING_IMAGE_TTL_MS = 24 * 60 * 60 * 1000;

export interface ProjectImageInput {
  id: string;
  alt: string;
}

/** Görseli yükler ve projeye bağlanmamış satır olarak kaydeder. */
export async function uploadPendingImage(userId: string, bytes: Uint8Array): Promise<ProjectImageView> {
  const pending = await db.projectImage.count({ where: { ownerId: userId, projectId: null } });
  if (pending >= MAX_PENDING_IMAGES) {
    throw new ProjectImageError(
      "Kaydedilmemiş çok fazla görsel var. Formu kaydet ya da birkaç görseli kaldırıp tekrar dene.",
    );
  }

  const fileName = await writeProjectImageFile(bytes);
  try {
    const row = await db.projectImage.create({
      data: { ownerId: userId, fileName },
      select: { id: true, fileName: true, alt: true },
    });
    return toProjectImageView(row);
  } catch (error) {
    await deleteProjectImageFiles([fileName]);
    throw error;
  }
}

/** Projeye bağlanmamış kendi görselini siler (formda kaldırılan yeni görsel). Silindiyse true. */
export async function discardPendingImage(userId: string, imageId: string): Promise<boolean> {
  const row = await db.projectImage.findFirst({
    where: { id: imageId, ownerId: userId, projectId: null },
    select: { id: true, fileName: true },
  });
  if (!row) return false;
  const deleted = await db.projectImage.deleteMany({ where: { id: row.id, projectId: null } });
  if (deleted.count === 0) return false;
  await deleteProjectImageFiles([row.fileName]);
  return true;
}

/** Görsel kaydı reddi; transaction geri alınır ve mesaj kullanıcıya gösterilir. */
export class ImageSaveError extends Error {}

const IMAGE_MISSING = "Görsellerden biri bulunamadı. Görseli kaldırıp yeniden yükle.";

/**
 * Formdaki görselleri projeye bağlar: sıra `position` olur (ilk görsel kapak), açıklama yazılır,
 * formdan çıkarılan eski görsellerin satırları silinir. Yalnız görüntüleyicinin kendi bağlanmamış
 * görselleri ya da zaten bu projede olan görseller kabul edilir. Silinen dosya adlarını döner;
 * çağıran, transaction bittikten sonra `deleteProjectImageFiles` ile dosyaları siler.
 */
export async function saveProjectImagesInTx(
  tx: Prisma.TransactionClient,
  ownerId: string,
  projectId: string,
  images: ProjectImageInput[],
): Promise<string[]> {
  const ids = images.map((image) => image.id);
  if (new Set(ids).size !== ids.length) throw new ImageSaveError("Aynı görsel iki kez gönderildi. Sayfayı yenileyip tekrar dene.");
  if (images.length > MAX_PROJECT_IMAGES) throw new ImageSaveError(`En fazla ${MAX_PROJECT_IMAGES} görsel ekleyebilirsin.`);

  const removed = await tx.projectImage.findMany({
    where: { projectId, id: { notIn: ids } },
    select: { id: true, fileName: true },
  });
  if (removed.length > 0) {
    await tx.projectImage.deleteMany({ where: { id: { in: removed.map((row) => row.id) } } });
  }

  for (const [position, image] of images.entries()) {
    const updated = await tx.projectImage.updateMany({
      where: { id: image.id, ownerId, OR: [{ projectId: null }, { projectId }] },
      data: { projectId, position, alt: image.alt },
    });
    if (updated.count === 0) throw new ImageSaveError(IMAGE_MISSING);
  }

  return removed.map((row) => row.fileName);
}

/** Projenin görsel dosya adları (proje silinmeden önce okunur). */
export async function imageFilesOfProject(projectId: string): Promise<string[]> {
  const rows = await db.projectImage.findMany({ where: { projectId }, select: { fileName: true } });
  return rows.map((row) => row.fileName);
}

/** Kullanıcının yüklediği tüm görsellerin dosya adları (hesap silinmeden önce okunur). */
export async function imageFilesOfUser(userId: string): Promise<string[]> {
  const rows = await db.projectImage.findMany({
    where: { OR: [{ ownerId: userId }, { project: { ownerId: userId } }] },
    select: { fileName: true },
  });
  return rows.map((row) => row.fileName);
}

export type ImageAccess = "public" | "private" | "denied";

/**
 * Görseli kim görebilir: yayındaki projenin görseli herkese açıktır. Bağlanmamış görseli yalnız
 * yükleyen, editör onayı bekleyen projenin görselini sahibi ve editör görür.
 */
export async function projectImageAccess(
  fileName: string,
  viewer: { id: string; role: string } | null,
): Promise<ImageAccess> {
  const row = await db.projectImage.findUnique({
    where: { fileName },
    select: { ownerId: true, project: { select: { ownerId: true, moderationStatus: true } } },
  });
  if (!row) return "denied";
  if (row.project && row.project.moderationStatus === "APPROVED") return "public";
  if (!viewer) return "denied";
  if (viewer.role === "ADMIN" && row.project) return "private";
  const owner = row.project ? row.project.ownerId : row.ownerId;
  return owner === viewer.id ? "private" : "denied";
}

/**
 * Saklama temizliği: 24 saatten eski bağlanmamış görselleri ve veritabanında karşılığı kalmamış
 * dosyaları siler. Silinen görsel sayısını döner.
 */
export async function purgeProjectImages(now: Date = new Date()): Promise<number> {
  const cutoff = new Date(now.getTime() - PENDING_IMAGE_TTL_MS);
  const stale = await db.projectImage.findMany({
    where: { projectId: null, createdAt: { lt: cutoff } },
    select: { id: true, fileName: true },
  });
  let removed = 0;
  if (stale.length > 0) {
    const deleted = await db.projectImage.deleteMany({
      where: { id: { in: stale.map((row) => row.id) }, projectId: null },
    });
    removed = deleted.count;
    // Bu arada bir forma bağlanan görselin dosyası kalır: yalnız satırı silinenler gider.
    const survivors = new Set(
      (
        await db.projectImage.findMany({
          where: { id: { in: stale.map((row) => row.id) } },
          select: { fileName: true },
        })
      ).map((row) => row.fileName),
    );
    await deleteProjectImageFiles(stale.map((row) => row.fileName).filter((name) => !survivors.has(name)));
  }

  const known = new Set((await db.projectImage.findMany({ select: { fileName: true } })).map((row) => row.fileName));
  removed += await sweepOrphanProjectImageFiles(known, now);
  return removed;
}
