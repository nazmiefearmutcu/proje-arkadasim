package tr.com.projearkadasim

import android.app.Service
import android.content.Context
import android.content.Intent
import android.os.IBinder
import androidx.core.content.ContextCompat
import kotlinx.coroutines.*
import java.net.HttpURLConnection

/** Açık kullanıcı seçimiyle çalışır. Sistem bildiriminden durdurulur, yeniden başlatılmaz. */
class LiveService : Service() {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    @Volatile private var active: HttpURLConnection? = null

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == STOP || !Notifications.canPost(this)) {
            stopSelf()
            return START_NOT_STICKY
        }
        if (running) return START_NOT_STICKY
        try {
            startForeground(Notifications.LIVE_ID, Notifications.live(this))
        } catch (_: RuntimeException) {
            stopSelf()
            return START_NOT_STICKY
        }
        running = true
        scope.launch {
            var backoff = 2_000L
            while (isActive && Notifications.canPost(this@LiveService)) {
                try {
                    when (MobileSync.refresh(applicationContext)) {
                        SyncResult.INACTIVE -> break
                        SyncResult.RETRY -> { delay(backoff); backoff = (backoff * 2).coerceAtMost(60_000L); continue }
                        SyncResult.OK -> Unit
                    }
                    if (MobileSync.waitForActivity { active = it } !in listOf(200, 204)) {
                        delay(backoff)
                        backoff = (backoff * 2).coerceAtMost(60_000L)
                    } else backoff = 2_000L
                } catch (e: CancellationException) { throw e }
                catch (_: Exception) { delay(backoff); backoff = (backoff * 2).coerceAtMost(60_000L) }
            }
            stopSelf()
        }
        return START_NOT_STICKY
    }

    override fun onDestroy() {
        running = false
        scope.cancel()
        val connection = active
        if (connection != null) Thread { connection.disconnect() }.start()
        stopForeground(STOP_FOREGROUND_REMOVE)
        super.onDestroy()
    }

    companion object {
        const val STOP = "tr.com.projearkadasim.STOP_LISTENER"
        @Volatile var running = false
            private set
        fun start(context: Context) {
            if (!running) ContextCompat.startForegroundService(context, Intent(context, LiveService::class.java))
        }
        fun stop(context: Context) {
            if (running) context.stopService(Intent(context, LiveService::class.java))
        }
    }
}
