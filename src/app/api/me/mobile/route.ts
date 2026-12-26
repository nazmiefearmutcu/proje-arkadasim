import { getSessionUser } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { rateLimit } from "@/lib/rate-limit";
import { mobileFeed } from "@/lib/mobile/feed";
import { androidConfig, pushConfigured } from "@/lib/mobile/delivery";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
const empty = (status: number) => new Response(null, { status, headers });

/** Uygulamanın yerel HTTPS istemcisi. Tarayıcı istekleri ile cihaz kaydı yapılamaz. */
export async function POST(request: Request) {
  if (request.headers.get("x-probuddy-android") !== "1" || request.headers.has("origin") ||
      !request.headers.get("content-type")?.startsWith("application/json")) return empty(403);
  const session = await getSessionUser();
  if (!session) return empty(401);
  if (!rateLimit("android:" + session.sessionId, 90, 60_000).ok) return empty(429);
  if (Number(request.headers.get("content-length")) > 8192) return empty(413);
  const body = await request.json().catch(() => null);
  if (typeof body?.enabled !== "boolean") return empty(400);
  const id = session.sessionId;
  if (!body.enabled) {
    await db.session.updateMany({ where: { id }, data: { mobileSince: null, mobileToken: null } });
    return empty(204);
  }
  if (body.token != null && (typeof body.token !== "string" || !/^[A-Za-z0-9_-]{22}$/.test(body.token))) {
    return empty(400);
  }
  const current = await db.session.findUnique({
    where: { id }, select: { mobileSince: true, mobileToken: true, createdAt: true },
  });
  if (!current) return empty(401);
  // Yeni oturumda ilk bağlantı birkaç saniye gecikebilir. Eski kurulumlarda geçmişi yeniden bildirme.
  const since = current.mobileSince ?? new Date(Math.max(current.createdAt.getTime(), Date.now() - 15_000));
  const token = pushConfigured() ? (body.token ?? current.mobileToken) : null;
  if (!current.mobileSince || current.mobileToken !== token) {
    await db.$transaction(async (tx) => {
      if (token) {
        await tx.session.updateMany({
          where: { mobileToken: token, id: { not: id } }, data: { mobileToken: null },
        });
      }
      await tx.session.updateMany({ where: { id }, data: { mobileSince: since, mobileToken: token } });
    });
  }
  const events = await mobileFeed(session.user.id, since);
  return Response.json({ events, push: !!token, firebase: androidConfig() }, { headers });
}
