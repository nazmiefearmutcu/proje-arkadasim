import type { Prisma } from "@prisma/client";

// Proje görsellerinin saf yardımcıları (istemci ve sunucu ortak; db ya da dosya sistemi içe aktarmaz).

export const MAX_PROJECT_IMAGES = 4;
export const IMAGE_ALT_MAX = 120;
export const PROJECT_IMAGE_MAX_MB = 5;

export interface ProjectImageView {
  id: string;
  url: string;
  alt: string;
}

/** Görseli sunan rotanın adresi. */
export function projectImageUrl(fileName: string): string {
  return `/api/project-images/${encodeURIComponent(fileName)}`;
}

export function toProjectImageView(row: { id: string; fileName: string; alt: string }): ProjectImageView {
  return { id: row.id, url: projectImageUrl(row.fileName), alt: row.alt };
}

/** Proje görsellerini sırasıyla (ilki kapak) seçmek için ortak Prisma parçası. */
export const projectImagesSelect = {
  orderBy: [{ position: "asc" }, { createdAt: "asc" }],
  select: { id: true, fileName: true, alt: true },
} satisfies Prisma.Project$imagesArgs;
