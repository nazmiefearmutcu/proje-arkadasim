package tr.com.projearkadasim

/** Sitenin /api/me/counters yanıtındaki sayılar (src/lib/counters.ts). */
data class Counts(
    val messages: Int,
    val notifications: Int,
    val requests: Int,
    val invites: Int,
)

/** Telefon bildirimi: başlık, metin ve dokununca açılacak sayfa. */
data class Notice(val title: String, val text: String, val path: String)

/** İki ölçüm arasında yeni bir şey olduysa bildirimi üretir (saf mantık; birim testleri JVM'de). */
object CounterNotice {
    fun between(previous: Counts?, now: Counts): Notice? {
        // İlk ölçümde karşılaştıracak bir şey yok: eski okunmamışlar için bildirim gönderilmez.
        if (previous == null) return null
        val messages = now.messages - previous.messages
        val requests = now.requests - previous.requests
        val invites = now.invites - previous.invites
        val notifications = now.notifications - previous.notifications

        val parts = buildList {
            if (messages > 0) add("$messages sohbette yeni mesaj")
            if (requests > 0) add("$requests yeni mesaj isteği")
            if (invites > 0) add("$invites yeni proje daveti")
            if (notifications > 0) add("$notifications yeni bildirim")
        }
        if (parts.isEmpty()) return null

        val path = if (messages > 0 || requests > 0) "/mesajlar" else "/bildirimler"
        val text = parts.joinToString(", ")
        return Notice(title = "ProBuddy", text = text.replaceFirstChar { it.uppercase() }, path = path)
    }
}
