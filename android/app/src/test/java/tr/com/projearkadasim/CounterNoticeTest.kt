package tr.com.projearkadasim

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class CounterNoticeTest {
    private val zero = Counts(messages = 0, notifications = 0, requests = 0, invites = 0)

    @Test
    fun ilkOlcumdeBildirimGonderilmez() {
        assertNull(CounterNotice.between(null, zero.copy(messages = 3)))
    }

    @Test
    fun degisiklikYoksaYaDaAzaldiysaBildirimYok() {
        assertNull(CounterNotice.between(zero, zero))
        assertNull(CounterNotice.between(zero.copy(messages = 2), zero.copy(messages = 1)))
    }

    @Test
    fun yeniMesajMesajlarSayfasinaGotururur() {
        val notice = CounterNotice.between(zero, zero.copy(messages = 2, notifications = 1))
        assertEquals("2 sohbette yeni mesaj, 1 yeni bildirim", notice?.text)
        assertEquals("/mesajlar", notice?.path)
    }

    @Test
    fun yalnizBildirimVeDavetBildirimlerSayfasinaGotururur() {
        val notice = CounterNotice.between(zero, zero.copy(invites = 1, notifications = 2))
        assertEquals("1 yeni proje daveti, 2 yeni bildirim", notice?.text)
        assertEquals("/bildirimler", notice?.path)
    }

    @Test
    fun mesajIstegiMesajlarSayfasinaGotururur() {
        val notice = CounterNotice.between(zero, zero.copy(requests = 1))
        assertEquals("1 yeni mesaj isteği", notice?.text)
        assertEquals("/mesajlar", notice?.path)
    }
}
