package tr.com.projearkadasim

import org.junit.Assert.assertEquals
import org.junit.Test

class UrlPolicyTest {
    @Test
    fun proBuddySayfalariUygulamadaAcilir() {
        assertEquals(LinkTarget.APP, UrlPolicy.classify("https://projearkadasim.com.tr/projeler"))
        assertEquals(LinkTarget.APP, UrlPolicy.classify("https://www.projearkadasim.com.tr/"))
        assertEquals(LinkTarget.APP, UrlPolicy.classify("https://PROJEARKADASIM.com.tr/giris?next=/ayarlar"))
    }

    @Test
    fun baskaSitelerVeUygulamalarDisaridaAcilir() {
        assertEquals(LinkTarget.EXTERNAL, UrlPolicy.classify("https://www.turkiye.gov.tr/yok-ogrenci-belgesi-sorgulama"))
        assertEquals(LinkTarget.EXTERNAL, UrlPolicy.classify("mailto:kvkk@ornek.com"))
        assertEquals(LinkTarget.EXTERNAL, UrlPolicy.classify("otpauth://totp/ProBuddy:a%40b.com?secret=ABC"))
        assertEquals(LinkTarget.EXTERNAL, UrlPolicy.classify("intent://x#Intent;scheme=https;end"))
        // Benzer görünen alan adı ProBuddy sayılmaz.
        assertEquals(LinkTarget.EXTERNAL, UrlPolicy.classify("https://projearkadasim.com.tr.evil.example/"))
    }

    @Test
    fun tehlikeliAdreslereGidilmez() {
        assertEquals(LinkTarget.BLOCKED, UrlPolicy.classify("javascript:alert(1)"))
        assertEquals(LinkTarget.BLOCKED, UrlPolicy.classify("file:///sdcard/a.txt"))
        assertEquals(LinkTarget.BLOCKED, UrlPolicy.classify("content://x/y"))
        assertEquals(LinkTarget.BLOCKED, UrlPolicy.classify("bozuk adres"))
    }

    @Test
    fun acilisAdresiGecerliBaglantiYoksaAnaSayfa() {
        assertEquals("https://projearkadasim.com.tr/projeler/abc", UrlPolicy.initialUrl("http://projearkadasim.com.tr/projeler/abc"))
        assertEquals(SiteConfig.HOME, UrlPolicy.initialUrl("https://evil.example/"))
        assertEquals(SiteConfig.HOME, UrlPolicy.initialUrl(null))
    }
}
