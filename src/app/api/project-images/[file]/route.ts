import { getCurrentUser } from "@/lib/auth/guards";
import { projectImageAccess } from "@/lib/project-images/service";
import { isProjectImageFileName, readProjectImageFile } from "@/lib/project-images/storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NOT_FOUND = { status: 404, headers: { "X-Content-Type-Options": "nosniff", "Cache-Control": "no-store" } };

/**
 * Proje görselini sunar. Yayındaki projenin görseli herkese açıktır ve uzun süre önbelleğe alınabilir
 * (ad değişmez, içerik değişmez). Bağlanmamış ya da editör onayı bekleyen görsel yalnız yetkili
 * kişiye, önbelleğe alınmadan sunulur. Yetkisiz istek ve bilinmeyen ad aynı 404'ü alır.
 */
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ file: string }> },
): Promise<Response> {
  const { file } = await params;
  if (!isProjectImageFileName(file)) return new Response(null, NOT_FOUND);

  const viewer = await getCurrentUser();
  const access = await projectImageAccess(file, viewer ? { id: viewer.id, role: viewer.role } : null);
  if (access === "denied") return new Response(null, NOT_FOUND);

  const loaded = await readProjectImageFile(file);
  if (!loaded) return new Response(null, NOT_FOUND);

  return new Response(loaded.bytes, {
    status: 200,
    headers: {
      "Content-Type": loaded.contentType,
      "Cache-Control": access === "public" ? "public, max-age=86400" : "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
    },
  });
}
