package tr.com.projearkadasim

import org.junit.Assert.*
import org.junit.Test

class InboxTest {
    private fun event(id: Int) = Notice("m-$id", "chat-one", "messages", "Yeni mesaj", "Panda", "/mesajlar/one")

    @Test fun ayniSohbetteYalnizYeniKimlikBildirilir() {
        val initial = Inbox.reconcile(listOf(event(1)), emptyList(), emptySet(), null)
        assertEquals(listOf(event(1)), initial.post)
        assertTrue(Inbox.reconcile(initial.post, initial.seen, setOf("chat-one"), null).post.isEmpty())
        assertEquals(listOf(event(2)), Inbox.reconcile(listOf(event(2)), initial.seen, setOf("chat-one"), null).post)
    }

    @Test fun acikSohbetteVeOkundugundaIptal() {
        val viewed = Inbox.reconcile(listOf(event(1)), emptyList(), setOf("chat-one"), "/mesajlar/one")
        assertTrue(viewed.post.isEmpty())
        assertEquals(setOf("chat-one"), viewed.cancel)
        assertEquals(listOf("m-1"), viewed.seen)
        assertEquals(setOf("chat-one"), Inbox.reconcile(emptyList(), viewed.seen, setOf("chat-one"), null).cancel)
    }

    @Test fun bildirimHedefiGuvenliOlmali() {
        for (path in listOf("//external.tld", "/mesajlar/../hesap", "https://external.tld", "/giris", "/mesajlar/a?next=foo")) {
            assertFalse(event(1).copy(path = path).valid())
        }
        assertTrue(event(1).copy(path = "/bildirimler/git/abc").valid())
        assertFalse(event(1).copy(channel = "foreign").valid())
    }

    @Test fun cokSohbetTekOzetVeTekSes() {
        val events = (1..12).map { event(it).copy(group = "chat-" + it) }
        val summary = Inbox.reconcile(events, emptyList(), emptySet(), null)
        assertEquals("12 yeni bildirim", summary.post.single().text)
        assertEquals("/mesajlar", summary.post.single().path)
        assertEquals(12, summary.seen.size)
        assertTrue(Inbox.reconcile(events, summary.seen, setOf("summary-messages"), null).post.isEmpty())
    }

    @Test fun paylasimdaYalnizProfilVeyaProjeYolu() {
        val site = "https://projearkadasim.com.tr"
        assertEquals("$site/u/panda", UrlPolicy.shareable("$site/u/panda?secret=private#foo"))
        assertEquals("$site/projeler/abc", UrlPolicy.shareable("$site/projeler/abc"))
        assertNull(UrlPolicy.shareable("$site/mesajlar/my-chat"))
        assertNull(UrlPolicy.shareable("https://example.org/u/panda"))
        assertNull(UrlPolicy.shareable("$site/u/.."))
        assertEquals(LinkTarget.BLOCKED, UrlPolicy.classify("https://user@projearkadasim.com.tr/projeler"))
        assertEquals(LinkTarget.BLOCKED, UrlPolicy.classify("$site:8080/projeler"))
    }
}
