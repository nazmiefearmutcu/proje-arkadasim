package tr.com.projearkadasim

import android.app.Application
import android.content.Context
import android.os.Build
import android.os.SystemClock
import androidx.work.*
import com.google.firebase.FirebaseApp
import com.google.firebase.FirebaseOptions
import com.google.firebase.messaging.FirebaseMessaging
import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage
import org.json.JSONObject
import java.util.concurrent.TimeUnit

class ProBuddyApp : Application() {
    override fun onCreate() {
        super.onCreate()
        Notifications.ensureChannels(this)
        Push.start(this)
    }
}

/** İzin verilmeden kayıt yapılmaz. Sunucudan gelen Android istemci ayarları gönderme yetkisi içermez. */
object Push {
    private val attempts = RegistrationAttempts()
    private fun prefs(context: Context) = context.getSharedPreferences("push", Context.MODE_PRIVATE)
    fun configured(context: Context) = prefs(context).contains("config")
    @Synchronized fun waitingForRegistration(context: Context) =
        token(context) != null || attempts.waiting(SystemClock.elapsedRealtime())

    @Synchronized fun start(context: Context, config: JSONObject? = null) {
        if (!Notifications.canPost(context)) return
        val store = prefs(context)
        if (config != null) store.edit().putString("config", config.toString()).apply()
        val json = config ?: store.getString("config", null)?.let { JSONObject(it) } ?: return
        if (token(context) != null && FirebaseApp.getApps(context).isNotEmpty()) return
        if (!attempts.begin(SystemClock.elapsedRealtime())) return
        runCatching {
            if (FirebaseApp.getApps(context).isEmpty()) {
                val options = FirebaseOptions.Builder()
                    .setApplicationId(json.getString("app"))
                    .setProjectId(json.getString("project"))
                    .setGcmSenderId(json.getString("sender"))
                    .setApiKey(json.getString("apiKey")).build()
                FirebaseApp.initializeApp(context, options)
            }
            // Kimlik yalnız onRegistered üzerinden gelir. Kayıt gecikirse canlı bağlantı seçilebilir.
            FirebaseMessaging.getInstance().register()
        }
    }

    fun token(context: Context): String? = prefs(context).getString("token", null)
    @Synchronized fun remember(context: Context, token: String) {
        if (!configured(context) || !Notifications.canPost(context) || token == token(context)) return
        prefs(context).edit().putString("token", token).apply()
        MobileWorker.now(context)
    }

    @Synchronized fun disable(context: Context) {
        attempts.reset()
        if (token(context) != null && FirebaseApp.getApps(context).isNotEmpty()) {
            runCatching { FirebaseMessaging.getInstance().unregister() }
        }
        prefs(context).edit().clear().apply()
    }
}

// Lint’in eski kontrolü onNewToken arıyor. FCM 26 ile onun yerini onRegistered aldı.
@android.annotation.SuppressLint("MissingFirebaseInstanceTokenRefresh")
class PushService : FirebaseMessagingService() {
    override fun onRegistered(fid: String) = Push.remember(this, fid)
    override fun onDeletedMessages() = MobileWorker.now(this)
    override fun onMessageReceived(message: RemoteMessage) {
        if (message.data["sync"] == "1") MobileWorker.now(this, urgent = true)
    }
}

class MobileWorker(context: Context, params: WorkerParameters) : CoroutineWorker(context, params) {
    override suspend fun doWork(): Result {
        val result = MobileSync.refresh(applicationContext)
        return if (result == SyncResult.RETRY && runAttemptCount < 3) Result.retry() else Result.success()
    }

    companion object {
        private const val PERIODIC = "android-inbox-v2"
        private fun connected() = Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build()

        fun schedule(context: Context) {
            val manager = WorkManager.getInstance(context)
            manager.cancelUniqueWork("counters")
            if (!Notifications.canPost(context)) {
                manager.cancelUniqueWork(PERIODIC)
                return
            }
            val request = PeriodicWorkRequestBuilder<MobileWorker>(15, TimeUnit.MINUTES)
                .setConstraints(connected()).build()
            manager.enqueueUniquePeriodicWork(PERIODIC, ExistingPeriodicWorkPolicy.KEEP, request)
        }

        fun now(context: Context, urgent: Boolean = false) {
            val request = OneTimeWorkRequestBuilder<MobileWorker>().setConstraints(connected())
            if (urgent && Build.VERSION.SDK_INT >= 31) request.setExpedited(OutOfQuotaPolicy.RUN_AS_NON_EXPEDITED_WORK_REQUEST)
            WorkManager.getInstance(context).enqueueUniqueWork(
                "android-inbox-refresh", ExistingWorkPolicy.APPEND_OR_REPLACE, request.build())
        }
    }
}
