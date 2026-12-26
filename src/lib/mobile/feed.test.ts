import { beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/lib/db";
import { createUser, resetDb } from "../../../tests/helpers/db";
import { mobileFeed } from "./feed";
import { wakeMessage } from "./delivery";
import { notify } from "@/lib/notify";
import { POST } from "@/app/api/me/mobile/route";

const access = vi.hoisted(() => ({ session: null as null | { sessionId: string; user: { id: string } } }));
vi.mock("@/lib/auth/session", () => ({ getSessionUser: () => access.session }));

function request(body: unknown, extra = {}) {
  return POST(new Request("https://projearkadasim.com.tr/api/me/mobile", {
    method: "POST", headers: { "x-probuddy-android": "1", "content-type": "application/json", ...extra },
    body: JSON.stringify(body),
  }));
}

describe("Android olayları", () => {
  beforeEach(async () => {
    await resetDb();
    access.session = null;
    vi.unstubAllEnvs();
  });

  it("aynı sohbetin yeni mesajını ayırır, okunmuş, engelli, istek ve diğer hesapları dışarıda tutar", async () => {
    const me = await createUser();
    const actor = await createUser({ preferredName: "Panda" });
    const other = await createUser();
    const c = await db.conversation.create({ data: { userAId: me.id, userBId: actor.id, initiatorId: actor.id } });
    const since = new Date(Date.now() - 5000);
    const write = (senderId: string, t: number) => db.message.create({ data: {
      senderId, conversationId: c.id, body: "Özel konuşma", createdAt: new Date(+since + t),
    } });
    await write(actor.id, -50);
    expect(await mobileFeed(me.id, since)).toEqual([]);
    const first = await write(actor.id, 100);
    const events = await mobileFeed(me.id, since);
    expect(events).toMatchObject([{ id: "m-" + first.id, path: "/mesajlar/" + c.id, text: "Panda sana bir mesaj gönderdi." }]);
    expect(JSON.stringify(events)).not.toContain("Özel konuşma");
    const second = await write(actor.id, 200);
    await write(me.id, 300);
    expect((await mobileFeed(me.id, since)).map(e => e.id)).toEqual(["m-" + second.id]);
    expect(await mobileFeed(other.id, since)).toEqual([]);
    await db.conversation.update({ where: { id: c.id }, data: { status: "REQUEST" } });
    expect(await mobileFeed(me.id, since)).toEqual([]);
    await db.conversation.update({ where: { id: c.id }, data: { status: "ACTIVE" } });
    await db.conversationRead.create({ data: { userId: me.id, conversationId: c.id, lastReadAt: new Date(+since + 500) } });
    expect(await mobileFeed(me.id, since)).toEqual([]);
    await write(actor.id, 600);
    await db.block.create({ data: { blockerId: actor.id, blockedId: me.id } });
    expect(await mobileFeed(me.id, since)).toEqual([]);
  });

  it("bildirim türlerini gruplayıp okunanları ve sonradan engellenenleri gizler", async () => {
    const me = await createUser();
    const actor = await createUser({ preferredName: "Panda" });
    const since = new Date(Date.now() - 2000);
    await notify({ userId: me.id, actorId: actor.id, type: "FOLLOW" });
    await notify({ userId: me.id, type: "VERIFICATION_RESULT", data: { status: "REJECTED" } });
    const events = await mobileFeed(me.id, since);
    expect(events).toHaveLength(2);
    expect(events.every(e => e.path.startsWith("/bildirimler/git/"))).toBe(true);
    expect(JSON.stringify(events)).not.toContain("REJECTED");
    await db.block.create({ data: { blockerId: me.id, blockedId: actor.id } });
    expect(await mobileFeed(me.id, since)).toHaveLength(1);
    await db.notification.updateMany({ data: { readAt: new Date() } });
    expect(await mobileFeed(me.id, since)).toHaveLength(0);
  });

  it("yalnız geçerli oturuma kaydeder, devredilen cihazı tek hesaba bağlar ve izinsiz siler", async () => {
    expect((await request({ enabled: true })).status).toBe(401);
    expect((await request({}, { origin: "https://example.invalid" })).status).toBe(403);
    const a = await createUser(), b = await createUser();
    const session = async (userId: string) => db.session.create({ data: {
      userId, tokenHash: userId, expiresAt: new Date(Date.now() + 60_000),
    } });
    const first = await session(a.id), second = await session(b.id);
    access.session = { user: a, sessionId: first.id };
    expect((await request({ enabled: true, token: "bad" })).status).toBe(400);
    vi.stubEnv("FCM_PROJECT_ID", "example");
    vi.stubEnv("FCM_CREDENTIALS_BASE64", "test");
    vi.stubEnv("FCM_ANDROID_APP_ID", "example");
    vi.stubEnv("FCM_ANDROID_API_KEY", "example");
    vi.stubEnv("FCM_SENDER_ID", "123");
    const token = "t".repeat(22);
    const response = await request({ enabled: true, token });
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(await response.json()).toMatchObject({ push: true, events: [] });
    access.session = { user: b, sessionId: second.id };
    await request({ enabled: true, token });
    expect((await db.session.findUnique({ where: { mobileToken: token } }))?.id).toBe(second.id);
    expect((await request({ enabled: false })).status).toBe(204);
    expect(await db.session.count({ where: { mobileToken: token } })).toBe(0);
    vi.unstubAllEnvs();
  });

  it("Google üzerinden yalnız uyandırma sinyali yollar", () => {
    const body = wakeMessage("token");
    expect(body.message.data).toEqual({ sync: "1" });
    expect(body.message.fid).toBe("token");
    expect(body.message).not.toHaveProperty("notification");
  });
});
