package tr.com.projearkadasim

import org.junit.Assert.assertEquals
import org.junit.Test

class UrlPolicyTest {
    @Test
    fun yalnizAnaSayfaninSertifikaHatasiTamEkranGosterilir() {
        val site = "https://projearkadasim.com.tr"
        assertEquals(true, UrlPolicy.sameDocument(site, site + "/"))
        assertEquals(true, UrlPolicy.sameDocument(site + ":443/giris#form", site + "/giris"))
        assertEquals(false, UrlPolicy.sameDocument(site, site + "/logo.png"))
        assertEquals(false, UrlPolicy.sameDocument(site + "/p?x=1", site + "/p?x=2"))
        assertEquals(false, UrlPolicy.sameDocument(site, site + ":8080/"))
        assertEquals(false, UrlPolicy.sameDocument(site, "https://example.com/"))
        assertEquals(false, UrlPolicy.sameDocument(null, site))
        assertEquals(false, UrlPolicy.sameDocument(site, "http://projearkadasim.com.tr/"))
    }

    @Test
    fun baglantiDonunceYalnizSiteSayfasiAcilir() {
        val root = "https://projearkadasim.com.tr"
        assertEquals(true, UrlPolicy.retryable(root, "GET"))
        assertEquals(true, UrlPolicy.retryable(root + "/mesajlar/sohbet", "GET"))
        assertEquals(false, UrlPolicy.retryable(root + "/mesajlar/sohbet", "POST"))
        assertEquals(false, UrlPolicy.retryable(root + "/api/me/mobile", "GET"))
        assertEquals(false, UrlPolicy.retryable(root + "/indir/android", "GET"))
        assertEquals(false, UrlPolicy.retryable("https://example.org/", "GET"))
        assertEquals(false, UrlPolicy.retryable("http://projearkadasim.com.tr/", "GET"))
    }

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
