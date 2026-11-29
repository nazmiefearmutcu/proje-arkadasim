import { getCurrentUser } from "@/lib/auth/guards";
import { assertSameOrigin } from "@/lib/origin";
import { LIMITS, rateLimit } from "@/lib/rate-limit";
import { discardPendingImage, uploadPendingImage } from "@/lib/project-images/service";
import { PROJECT_IMAGE_MAX_BYTES, ProjectImageError } from "@/lib/project-images/storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" };

function errorResponse(message: string, status: number): Response {
  return Response.json({ ok: false, error: message }, { status, headers: NO_STORE });
}

/** Proje görselini yükler (alan adı `image`). Görsel, form kaydedilene kadar projeye bağlanmaz. */
export async function POST(req: Request): Promise<Response> {
  try {
    assertSameOrigin(req);
  } catch (error) {
    if (error instanceof Response) return error;
    throw error;
  }

  const user = await getCurrentUser();
  if (!user) return errorResponse("Görsel yüklemek için giriş yapmalısın.", 401);
  if (user.verificationStatus !== "VERIFIED") return errorResponse("Görsel yüklemek için belgeni doğrulaman gerekiyor.", 403);

  const [uploadLimit, uploadWindowMs] = LIMITS.projectImageUpload;
  const limited = rateLimit(`upload:project-image:${user.id}`, uploadLimit, uploadWindowMs);
  if (!limited.ok) {
    return errorResponse(`Çok fazla yükleme yaptın. ${Math.ceil(limited.retryAfterSec / 60)} dakika sonra tekrar dene.`, 429);
  }

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return errorResponse("Görsel okunamadı. Dosyayı seçip tekrar dene.", 400);
  }

  const file = form.get("image");
  if (!(file instanceof File)) return errorResponse("Yüklemek için bir görsel seç.", 400);
  if (file.size > PROJECT_IMAGE_MAX_BYTES) return errorResponse("Görsel en fazla 5 MB olabilir.", 400);

  try {
    const image = await uploadPendingImage(user.id, new Uint8Array(await file.arrayBuffer()));
    return Response.json({ ok: true, image }, { headers: NO_STORE });
  } catch (error) {
    if (error instanceof ProjectImageError) return errorResponse(error.message, 400);
    return errorResponse("Görsel kaydedilemedi. Birazdan tekrar dene.", 500);
  }
}

/** Henüz projeye bağlanmamış kendi görselini siler (`?id=`). Bağlı görseller form kaydında silinir. */
export async function DELETE(req: Request): Promise<Response> {
  try {
    assertSameOrigin(req);
  } catch (error) {
    if (error instanceof Response) return error;
    throw error;
  }

  const user = await getCurrentUser();
  if (!user) return errorResponse("Bu işlem için giriş yapmalısın.", 401);

  const id = new URL(req.url).searchParams.get("id") ?? "";
  if (id.length === 0 || id.length > 64) return errorResponse("Görsel bulunamadı.", 404);

  try {
    await discardPendingImage(user.id, id);
    return Response.json({ ok: true }, { headers: NO_STORE });
  } catch {
    return errorResponse("Görsel kaldırılamadı. Birazdan tekrar dene.", 500);
  }
}
