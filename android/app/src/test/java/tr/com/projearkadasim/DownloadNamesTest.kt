package tr.com.projearkadasim

import org.junit.Assert.assertEquals
import org.junit.Test

class DownloadNamesTest {
    @Test
    fun icerikBasligindanAdOkunur() {
        assertEquals(
            "probuddy-verilerim-2026-12-18.json",
            DownloadNames.fromContentDisposition("attachment; filename=\"probuddy-verilerim-2026-12-18.json\"", "x"),
        )
    }

    @Test
    fun utf8AdOncelikliOlur() {
        assertEquals(
            "verilerim-şubat.json",
            DownloadNames.fromContentDisposition(
                "attachment; filename=\"verilerim.json\"; filename*=UTF-8''verilerim-%C5%9Fubat.json",
                "x",
            ),
        )
    }

    @Test
    fun baslikYoksaYedekAdKullanilir() {
        assertEquals("export.json", DownloadNames.fromContentDisposition(null, "export.json"))
    }

    @Test
    fun yolVeYasakKarakterlerTemizlenir() {
        assertEquals("_.._etc_passwd", DownloadNames.sanitize("/../etc/passwd"))
        assertEquals("a_b_c.txt", DownloadNames.sanitize("a:b*c.txt"))
        assertEquals("indirme", DownloadNames.sanitize("   "))
        assertEquals("gizli", DownloadNames.sanitize(".gizli"))
    }
}
