import { getCurrentUser } from "@/lib/auth/guards";
import { verificationNameSchema } from "@/lib/auth/schemas";
import { assertSameOrigin } from "@/lib/origin";
import { LIMITS, rateLimit } from "@/lib/rate-limit";
import { DocumentTooLargeError } from "@/lib/verification/extract";
import { edevletEnabled } from "@/lib/verification/edevlet";
import { readIdentifiersFromDocument } from "@/lib/verification/edevlet/document-reader";
import { BARCODE_MESSAGES, verifyBarcode } from "@/lib/verification/edevlet/service";
import { verificationNameFromForm } from "@/lib/verification/name-match";
import { MAX_DOCUMENT_BYTES } from "@/lib/verification/sniff";
import { EDEVLET_UPLOAD_MESSAGES, type EDevletUploadResponse } from "@/lib/verification/edevlet/upload";

export const runtime = "nodejs";
export const maxDuration = 90;
export const dynamic = "force-dynamic";

// e-Devlet belgesini yükle, barkodu ve T.C. kimlik noyu belgeden oku, e-Devlet'e sor (kullanıcı elle yazmaz).
// PDF'ten okunan bilgilerle sorgu hemen yapılır. Fotoğraftan (OCR) okunanlar hata payı yüzünden önce
// kullanıcıya gösterilir: yanlış okunmuş bir barkodla sorgu deneme hakkı yakardı. Belge ve okunan T.C.
// kimlik no hiçbir yere yazılmaz; T.C. no yalnız formu doldurmak için aynı kullanıcıya geri döner.

const BODY_OVERHEAD_BYTES = 64 * 1024;

function respond(body: EDevletUploadResponse, status = 200): Response {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

export async function POST(req: Request): Promise<Response> {
  try {
    assertSameOrigin(req);
  } catch (error) {
    if (error instanceof Response) return error;
    throw error;
  }

  const user = await getCurrentUser();
  if (!user) return respond({ status: "ERROR", message: "Önce giriş yapmalısın." }, 401);
  if (!edevletEnabled()) return respond({ status: "ERROR", message: BARCODE_MESSAGES.DISABLED }, 400);
  if (user.verificationStatus === "MANUAL_REVIEW" || user.verificationStatus === "PENDING") {
    return respond({ status: "MANUAL_REVIEW", message: EDEVLET_UPLOAD_MESSAGES.IN_REVIEW }, 409);
  }

  const declared = Number(req.headers.get("content-length") ?? "0");
  if (Number.isFinite(declared) && declared > MAX_DOCUMENT_BYTES + BODY_OVERHEAD_BYTES) {
    return respond({ status: "ERROR", message: EDEVLET_UPLOAD_MESSAGES.TOO_LARGE }, 413);
  }

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return respond({ status: "ERROR", message: EDEVLET_UPLOAD_MESSAGES.NO_FILE }, 400);
  }
  const file = form.get("belge");
  if (!(file instanceof File)) return respond({ status: "ERROR", message: EDEVLET_UPLOAD_MESSAGES.NO_FILE }, 400);
  if (file.size > MAX_DOCUMENT_BYTES) {
    return respond({ status: "ERROR", message: EDEVLET_UPLOAD_MESSAGES.TOO_LARGE }, 413);
  }
  const name = verificationNameSchema.safeParse(verificationNameFromForm(form));
  if (!name.success) return respond({ status: "ERROR", message: name.error.issues[0].message }, 400);

  const [limit, windowMs] = LIMITS.edevletRead;
  if (!rateLimit(`edevlet-read:${user.id}`, limit, windowMs).ok) {
    return respond({ status: "ERROR", message: EDEVLET_UPLOAD_MESSAGES.RATE_LIMIT }, 429);
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  let read;
  try {
    read = await readIdentifiersFromDocument(bytes);
  } catch (error) {
    if (error instanceof DocumentTooLargeError) {
      return respond({ status: "ERROR", message: EDEVLET_UPLOAD_MESSAGES.TOO_LARGE }, 413);
    }
    // OCR dil verisi yoksa ya da görsel bozuksa elle girişe düşülür; ayrıntı loglanmaz.
    return respond({ status: "NEEDS_INPUT", message: EDEVLET_UPLOAD_MESSAGES.OCR_FAILED, read: { barcode: null, tckn: null } });
  } finally {
    bytes.fill(0);
  }

  if (read.kind === "UNSUPPORTED") return respond({ status: "ERROR", message: EDEVLET_UPLOAD_MESSAGES.UNSUPPORTED }, 400);

  const { barcode, tckn } = read.identifiers;
  if (!barcode || !tckn) {
    const message = barcode
      ? EDEVLET_UPLOAD_MESSAGES.ONLY_BARCODE
      : tckn
        ? EDEVLET_UPLOAD_MESSAGES.ONLY_TCKN
        : EDEVLET_UPLOAD_MESSAGES.NOTHING_READ;
    return respond({ status: "NEEDS_INPUT", message, read: { barcode, tckn } });
  }
  if (read.source === "photo") {
    return respond({ status: "NEEDS_INPUT", message: EDEVLET_UPLOAD_MESSAGES.PHOTO_CONFIRM, read: { barcode, tckn } });
  }

  try {
    const outcome = await verifyBarcode({ userId: user.id, barcode, tckn, name: name.data });
    return respond({ status: outcome.status, message: outcome.message, read: { barcode, tckn } });
  } catch {
    return respond({ status: "ERROR", message: EDEVLET_UPLOAD_MESSAGES.GENERIC, read: { barcode, tckn } }, 500);
  }
}
