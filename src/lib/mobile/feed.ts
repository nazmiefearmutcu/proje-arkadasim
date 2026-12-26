import { db } from "@/lib/db";
import { displayName } from "@/lib/display-name";
import { formatNotification } from "@/lib/notifications/format";
import type { NotificationType } from "@/lib/notify";

/** Kimlik belgesi, ileti gövdesi ve e-posta telefona gönderilmez. */
export type MobileEvent = {
  id: string;
  group: string;
  channel: "messages" | "projects" | "activity";
  title: string;
  text: string;
  path: string;
};

const kinds: Record<NotificationType, [MobileEvent["channel"], string]> = {
  FOLLOW: ["activity", "Yeni takipçi"],
  JOIN_REQUEST: ["projects", "Yeni ekip başvurusu"],
  JOIN_ACCEPTED: ["projects", "Başvurun kabul edildi"],
  JOIN_REJECTED: ["projects", "Başvurun sonuçlandı"],
  INVITE: ["projects", "Proje daveti"],
  INVITE_ACCEPTED: ["projects", "Davetin kabul edildi"],
  INVITE_DECLINED: ["projects", "Davetin yanıtlandı"],
  MESSAGE_REQUEST: ["messages", "Yeni mesaj isteği"],
  MESSAGE_REQUEST_ACCEPTED: ["messages", "Mesaj isteğin kabul edildi"],
  VERIFICATION_RESULT: ["activity", "Doğrulama durumu güncellendi"],
  INTRODUCTION: ["activity", "Tanışma önerisi"],
  NEW_PROJECT_FROM_FOLLOWING: ["projects", "Takip ettiğin birinden yeni proje"],
  PROJECT_APPROVED: ["projects", "Projen yayında"],
  PROJECT_REMOVED: ["projects", "Proje durumun güncellendi"],
};

type ChatRow = { id: string; conversationId: string; username: string; preferredName: string | null };

export async function mobileFeed(userId: string, since: Date): Promise<MobileEvent[]> {
  const start = new Date(Math.max(since.getTime(), Date.now() - 7 * 86_400_000));
  // Tek sorguda her aktif sohbetin son okunmamış mesajı. Aynı sayıda sohbet olsa da yeni kimlik değişir.
  const [chats, blocks] = await Promise.all([
    db.$queryRaw<ChatRow[]>`
      WITH ranked AS (
        SELECT m.id, m.conversationId, m.createdAt, u.username, u.preferredName,
               ROW_NUMBER() OVER (PARTITION BY c.id ORDER BY m.createdAt DESC, m.id DESC) AS rn
          FROM Conversation c JOIN Message m ON m.conversationId = c.id
          JOIN User u ON u.id = m.senderId
          LEFT JOIN ConversationRead r ON r.conversationId = c.id AND r.userId = ${userId}
         WHERE (c.userAId = ${userId} OR c.userBId = ${userId}) AND c.status = 'ACTIVE'
           AND m.senderId <> ${userId} AND m.createdAt >= ${start}
           AND (r.lastReadAt IS NULL OR m.createdAt > r.lastReadAt)
           AND NOT EXISTS (SELECT 1 FROM Block b
             WHERE (b.blockerId = ${userId} AND b.blockedId = m.senderId)
                OR (b.blockerId = m.senderId AND b.blockedId = ${userId}))
      )
      SELECT id, conversationId, username, preferredName FROM ranked WHERE rn=1 ORDER BY createdAt DESC LIMIT 25
    `,
    db.block.findMany({
      where: { OR: [{ blockerId: userId }, { blockedId: userId }] },
      select: { blockerId: true, blockedId: true },
    }),
  ]);
  const excluded = blocks.map((b) => b.blockerId === userId ? b.blockedId : b.blockerId);
  const rows = await db.notification.findMany({
    where: {
      userId, readAt: null, createdAt: { gte: start },
      OR: [{ actorId: null }, { actorId: { notIn: [userId, ...excluded] } }],
    },
    select: {
      id: true, type: true, conversationId: true,
      actor: { select: { preferredName: true, username: true } },
      project: { select: { id: true, title: true } },
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: 25,
  });
  const messages: MobileEvent[] = chats.map((m) => ({
    id: "m-" + m.id, group: "chat-" + m.conversationId, channel: "messages", title: "Yeni mesaj",
    text: displayName(m) + " sana bir mesaj gönderdi.", path: "/mesajlar/" + m.conversationId,
  }));
  return messages.concat(rows.map((row): MobileEvent => {
    const [channel, title] = Object.hasOwn(kinds, row.type)
      ? kinds[row.type as NotificationType] : ["activity" as const, "Yeni bildirim"];
    // Belge sonucu, moderasyon gerekçesi ve öneri metni yalnız uygulama içinde okunur.
    const text = ["VERIFICATION_RESULT", "PROJECT_REMOVED", "INTRODUCTION"].includes(row.type)
      ? "Ayrıntıları ProBuddy’de gör." : formatNotification({ ...row, data: {} }).text;
    return {
      id: "n-" + row.id, group: "notice-" + row.id, channel, title, text: text.slice(0, 170),
      path: "/bildirimler/git/" + row.id,
    };
  }));
}
