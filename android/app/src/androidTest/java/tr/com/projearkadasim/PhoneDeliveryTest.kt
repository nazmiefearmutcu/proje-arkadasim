package tr.com.projearkadasim

import android.app.Notification
import android.app.NotificationManager
import android.content.Context
import android.os.SystemClock
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Test
import org.junit.runner.RunWith

/** Yalnız test paketinde sahte sunucu yanıtı. Bildirim yöneticisi ve kanallar emülatörün gerçek Android servisidir. */
@RunWith(AndroidJUnit4::class)
class PhoneDeliveryTest {
    private val ctx = InstrumentationRegistry.getInstrumentation().targetContext
    private val manager = ctx.getSystemService(NotificationManager::class.java)!!
    private fun event(id: String) = JSONObject().put("events", JSONArray().put(JSONObject()
        .put("id", "m-" + id).put("group", "chat-one").put("channel", "messages")
        .put("title", "Yeni mesaj").put("text", "Bambu sana bir mesaj gönderdi.")
        .put("path", "/mesajlar/one")))
    private fun active() = manager.activeNotifications.firstOrNull { it.tag == "chat-one" }
    private fun waitFor(condition: () -> Boolean) {
        val start = SystemClock.elapsedRealtime()
        while (!condition() && SystemClock.elapsedRealtime() - start < 8000) SystemClock.sleep(120)
        assertTrue(condition())
    }

    @Test fun delivery() {
        check(BuildConfig.DEBUG)
        assertTrue("POST_NOTIFICATIONS izni gerekli", Notifications.canPost(ctx))
        Notifications.ensureChannels(ctx)
        ctx.getSharedPreferences("inbox", Context.MODE_PRIVATE).edit().clear().commit()
        Notifications.clear(ctx)
        MobileSync.applyFeed(ctx, event("first"), "local-test")
        waitFor { active() != null }
        val first = active()!!
        if (android.os.Build.VERSION.SDK_INT >= 26) assertEquals("messages", first.notification.channelId)
        assertEquals("Yeni mesaj", first.notification.extras.getString(Notification.EXTRA_TITLE))
        assertEquals(Notification.VISIBILITY_PRIVATE, first.notification.visibility)
        assertEquals("Yeni bildirimin var.", first.notification.publicVersion.extras.getString(Notification.EXTRA_TEXT))
        assertNotNull(first.notification.contentIntent)
        MobileSync.applyFeed(ctx, event("first"), "local-test")
        SystemClock.sleep(600)
        assertEquals(first.postTime, active()!!.postTime)
        MobileSync.applyFeed(ctx, event("second"), "local-test")
        waitFor { active()?.postTime?.let { it > first.postTime } == true }
        assertEquals(1, manager.activeNotifications.count { it.tag == "chat-one" })
        MobileSync.applyFeed(ctx, JSONObject().put("events", JSONArray()), "local-test")
        waitFor { active() == null }
        assertTrue(Notifications.test(ctx))
        waitFor { manager.activeNotifications.any { it.tag == "test" } }
    }
}
