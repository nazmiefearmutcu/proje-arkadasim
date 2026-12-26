import { getSessionUser } from "@/lib/auth/session";
import { waitForActivity } from "@/lib/mobile/live";
import { rateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Yalnız kullanıcı tarafından açıkça başlatılan bağlantı için. Gövde ve kişisel veri yoktur. */
export async function POST(request: Request) {
  const reply = (status: number) => new Response(null, { status, headers: { "Cache-Control": "no-store" } });
  if (request.headers.get("x-probuddy-android") !== "1" || request.headers.has("origin")) return reply(403);
  const session = await getSessionUser();
  if (!session) return reply(401);
  if (!rateLimit("live:" + session.sessionId, 60, 60_000).ok) return reply(429);
  const changed = await waitForActivity(session.sessionId, session.user.id, request.signal);
  return reply(changed ? 200 : 204);
}
