import type { MetadataRoute } from "next";
import { db } from "@/lib/db";
import { publicSiteUrl } from "@/lib/site-url";

// Veritabanı ve APP_URL çalışma anında okunur; derlemede veritabanı yoktur.
export const dynamic = "force-dynamic";

const STATIC_PATHS = ["/", "/projeler", "/uygulama", "/yardim", "/kullanim-kosullari", "/gizlilik", "/kvkk/aydinlatma", "/cerezler"];

/** Herkese açık sayfalar ve yayındaki (onaylı, açık) projeler. APP_URL yoksa boş döner. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = publicSiteUrl();
  if (!base) return [];

  const projects = await db.project.findMany({
    where: { status: "OPEN", moderationStatus: "APPROVED" },
    orderBy: { updatedAt: "desc" },
    take: 5000,
    select: { id: true, updatedAt: true },
  });

  return [
    ...STATIC_PATHS.map((path) => ({ url: path === "/" ? base : `${base}${path}` })),
    ...projects.map((project) => ({ url: `${base}/projeler/${project.id}`, lastModified: project.updatedAt })),
  ];
}
