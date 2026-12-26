package tr.com.projearkadasim

/** Uygulama yalnız kendi bildirim ve sohbet yollarını kabul eder. */
data class Notice(
    val id: String, val group: String, val channel: String, val title: String, val text: String, val path: String,
) {
    fun valid() = id.matches(Regex("[mn]-[A-Za-z0-9_-]{1,100}")) &&
        group.matches(Regex("(chat|notice)-[A-Za-z0-9_-]{1,100}")) &&
        channel in setOf("messages", "projects", "activity") &&
        path.matches(Regex("/(mesajlar|bildirimler/git)/[A-Za-z0-9_-]{1,100}"))
}

data class Delivery(val post: List<Notice>, val cancel: Set<String>, val seen: List<String>)

object Inbox {
    fun reconcile(events: List<Notice>, history: List<String>, active: Set<String>, openChat: String?): Delivery {
        val valid = events.filter { it.valid() }.distinctBy { it.group }
        val current = valid.filterNot { it.path == openChat && it.path.startsWith("/mesajlar/") }
        val seen = (valid.map { it.id } + history).distinct().take(200)
        val incoming = current.filterNot { it.id in history }
        // Çok sayıda birikmiş olayda sesi art arda çalmak yerine her kategorinin özetini göster.
        val posts = if (incoming.size <= 5) incoming else incoming.groupBy { it.channel }.map { (channel, items) ->
            if (items.size == 1) items.first() else {
                val chat = items.any { it.path.startsWith("/mesajlar/") }
                Notice("summary-" + channel, "summary-" + channel, channel,
                    when (channel) {
                        "messages" -> "Mesajlar ve istekler"
                        "projects" -> "Projeler ve davetler"
                        else -> "ProBuddy"
                    }, "${items.size} yeni bildirim", if (chat) "/mesajlar" else "/bildirimler")
            }
        }
        val present = current.flatMap { listOf(it.group, "summary-" + it.channel) }.toSet()
        return Delivery(
            post = posts,
            cancel = active - present,
            seen = seen,
        )
    }
}
