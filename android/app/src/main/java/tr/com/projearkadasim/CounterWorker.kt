package tr.com.projearkadasim

import android.content.Context
import android.webkit.CookieManager
import androidx.work.Constraints
import androidx.work.CoroutineWorker
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.NetworkType
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.TimeUnit

/**
 * Arka planda (en sık 15 dakikada bir) sitenin rozet sayılarını sorar; yeni mesaj, mesaj isteği, davet ya da
 * bildirim varsa telefon bildirimi gösterir. Oturum çerezi WebView'unkiyle aynıdır; oturum yoksa bir şey yapmaz.
 * Sitenin yenilediği oturum çerezi WebView'a geri yazılır (kullanıcı uygulamayı açmasa da oturumu sürer).
 */
class CounterWorker(context: Context, params: WorkerParameters) : CoroutineWorker(context, params) {

    override suspend fun doWork(): Result {
        val url = "${SiteConfig.HOME}/api/me/counters"
        val cookie = withContext(Dispatchers.Main) { CookieManager.getInstance().getCookie(url) }
        if (cookie.isNullOrBlank() || !cookie.contains("pa_session=")) return Result.success()

        val response = withContext(Dispatchers.IO) { fetch(url, cookie) } ?: return Result.retry()
        if (response.setCookies.isNotEmpty()) {
            withContext(Dispatchers.Main) {
                val manager = CookieManager.getInstance()
                response.setCookies.forEach { manager.setCookie(SiteConfig.HOME, it) }
                manager.flush()
            }
        }

        val prefs = applicationContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        val json = runCatching { JSONObject(response.body) }.getOrNull() ?: return Result.success()
        if (!json.optBoolean("authenticated")) {
            prefs.edit().clear().apply()
            return Result.success()
        }
        val now = Counts(
            messages = json.optInt("messages"),
            notifications = json.optInt("notifications"),
            requests = json.optInt("requests"),
            invites = json.optInt("invites"),
        )
        val previous = if (prefs.contains(KEY_MESSAGES)) {
            Counts(
                messages = prefs.getInt(KEY_MESSAGES, 0),
                notifications = prefs.getInt(KEY_NOTIFICATIONS, 0),
                requests = prefs.getInt(KEY_REQUESTS, 0),
                invites = prefs.getInt(KEY_INVITES, 0),
            )
        } else {
            null
        }
        prefs.edit()
            .putInt(KEY_MESSAGES, now.messages)
            .putInt(KEY_NOTIFICATIONS, now.notifications)
            .putInt(KEY_REQUESTS, now.requests)
            .putInt(KEY_INVITES, now.invites)
            .apply()

        CounterNotice.between(previous, now)?.let { Notifications.show(applicationContext, it) }
        return Result.success()
    }

    private class Response(val body: String, val setCookies: List<String>)

    private fun fetch(url: String, cookie: String): Response? {
        val connection = (URL(url).openConnection() as HttpURLConnection).apply {
            connectTimeout = TIMEOUT_MS
            readTimeout = TIMEOUT_MS
            instanceFollowRedirects = false
            setRequestProperty("Cookie", cookie)
            setRequestProperty("Accept", "application/json")
            setRequestProperty("User-Agent", "${SiteConfig.USER_AGENT_MARKER}/${BuildConfig.VERSION_NAME}")
        }
        return try {
            if (connection.responseCode != HttpURLConnection.HTTP_OK) return null
            val setCookies = connection.headerFields.entries
                .filter { it.key.equals("Set-Cookie", ignoreCase = true) }
                .flatMap { it.value }
            Response(connection.inputStream.bufferedReader().use { it.readText() }, setCookies)
        } catch (_: Exception) {
            null
        } finally {
            connection.disconnect()
        }
    }

    companion object {
        private const val WORK_NAME = "counters"
        private const val PREFS = "counters"
        private const val KEY_MESSAGES = "messages"
        private const val KEY_NOTIFICATIONS = "notifications"
        private const val KEY_REQUESTS = "requests"
        private const val KEY_INVITES = "invites"
        private const val TIMEOUT_MS = 15_000

        fun schedule(context: Context) {
            val request = PeriodicWorkRequestBuilder<CounterWorker>(15, TimeUnit.MINUTES)
                .setConstraints(Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build())
                .build()
            WorkManager.getInstance(context)
                .enqueueUniquePeriodicWork(WORK_NAME, ExistingPeriodicWorkPolicy.KEEP, request)
        }
    }
}
