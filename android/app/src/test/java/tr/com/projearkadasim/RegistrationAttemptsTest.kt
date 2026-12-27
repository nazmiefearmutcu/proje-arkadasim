package tr.com.projearkadasim

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class RegistrationAttemptsTest {
    @Test fun yapilandirmaYoksaCanliBaglantiHemenOnerilebilir() {
        assertFalse(RegistrationAttempts().waiting(12_000L))
    }

    @Test fun kayitGecikinceCanliSecenekEngellenmez() {
        val a = RegistrationAttempts()
        assertTrue(a.begin(5_000L))
        assertTrue(a.waiting(19_999L))
        assertFalse(a.begin(19_999L))
        assertFalse(a.waiting(20_000L))
        assertFalse(a.begin(124_999L))
        assertTrue(a.begin(125_000L))
    }

    @Test fun izinGeriVerilinceEskiDenemeBeklenmez() {
        val a = RegistrationAttempts()
        assertTrue(a.begin(10L))
        a.reset()
        assertFalse(a.waiting(12L))
        assertTrue(a.begin(12L))
    }
}
