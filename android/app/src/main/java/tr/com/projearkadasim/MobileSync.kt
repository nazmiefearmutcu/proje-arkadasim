package tr.com.projearkadasim

import android.content.Context
import android.webkit.CookieManager
import kotlinx.coroutines.*
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest

enum class SyncResult { OK, RETRY, INACTIVE }

object MobileSync {
    private val lock = Mutex()
    @Volatile var visiblePath: String? = null
    private fun state(context: Context) = context.getSharedPreferences("inbox", Context.MODE_PRIVATE)

    fun status(context: Context) = when {
        !Notifications.canPost(context) -> "off"
        LiveService.running -> "live"
        state(context).getBoolean("push", false) -> "push"
        else -> "periodic"
    }

    private suspend fun cookie(): String? = withContext(Dispatchers.Main) {
        CookieManager.getInstance().getCookie(SiteConfig.HOME)
            ?.split(';')?.map { it.trim() }?.firstOrNull { it.startsWith("pa_session=") && it.length > 11 }
    }

    private fun fingerprint(cookie: String): String =
        MessageDigest.getInstance("SHA-256").digest(cookie.toByteArray()).joinToString("") { "%02x".format(it) }

    private fun request(cookie: String, live: Boolean, payload: JSONObject? = null): HttpURLConnection {
        val url = SiteConfig.HOME + "/api/me/mobile" + (if (live) "/live" else "")
        val bytes = (payload?.toString() ?: "{}").toByteArray()
        return (URL(url).openConnection() as HttpURLConnection).apply {
            connectTimeout = 12_000
            readTimeout = if (live) 65_000 else 15_000
            instanceFollowRedirects = false
            useCaches = false
            requestMethod = "POST"
            setRequestProperty("Content-Type", "application/json")
            setRequestProperty("X-ProBuddy-Android", "1")
            setRequestProperty("Cookie", cookie)
            setRequestProperty("User-Agent", "${SiteConfig.USER_AGENT_MARKER}/${BuildConfig.VERSION_NAME}")
            doOutput = true
            setFixedLengthStreamingMode(bytes.size)
            outputStream.use { it.write(bytes) }
        }
    }

    suspend fun waitForActivity(onOpen: (HttpURLConnection?) -> Unit): Int {
        val session = cookie() ?: return 401
        val connection = request(session, true)
        onOpen(connection)
        return try { connection.responseCode } finally { onOpen(null); connection.disconnect() }
    }

    private fun clear(context: Context) {
        state(context).edit().clear().apply()
        Notifications.clear(context)
        LiveService.stop(context)
    }

    suspend fun refresh(context: Context): SyncResult = withContext(Dispatchers.IO) {
        lock.withLock {
            try { fetch(context) } catch (e: CancellationException) { throw e }
            catch (_: Exception) { SyncResult.RETRY }
        }
    }

    private suspend fun fetch(context: Context): SyncResult {
        val prefs = state(context)
        val session = cookie()
        val enabled = Notifications.canPost(context)
        if (!enabled) Push.disable(context)
        if (session == null) {
            clear(context)
            return SyncResult.INACTIVE
        }
        val account = fingerprint(session)
        if (prefs.getString("account", account) != account) clear(context)
        if (!enabled && !prefs.contains("account")) return SyncResult.INACTIVE
        val payload = JSONObject().put("enabled", enabled)
        if (enabled) Push.token(context)?.let { payload.put("token", it) }
        val connection = request(session, false, payload)
        val json = try {
            when (connection.responseCode) {
                401, 204 -> {
                    if (session == cookie()) clear(context)
                    return SyncResult.INACTIVE
                }
                200 -> JSONObject(connection.inputStream.bufferedReader().use { it.readText() })
                else -> return SyncResult.RETRY
            }
        } finally { connection.disconnect() }

        if (session != cookie() || !Notifications.canPost(context)) return SyncResult.RETRY
        applyFeed(context, json, account)
        val config = json.optJSONObject("firebase")
        if (config != null) Push.start(context.applicationContext, config)
        else if (Push.configured(context)) Push.disable(context)
        return SyncResult.OK
    }

    internal fun applyFeed(context: Context, json: JSONObject, account: String) {
        val prefs = state(context)
        val array = json.getJSONArray("events")
        val events = List(array.length()) { i ->
            val r = array.getJSONObject(i)
            Notice(r.getString("id"), r.getString("group"), r.getString("channel"),
                r.getString("title"), r.getString("text"), r.getString("path"))
        }
        val seen = prefs.getString("seen", "")!!.split(',').filter { it.isNotBlank() }
        val active = prefs.getStringSet("active", emptySet()).orEmpty()
        val plan = Inbox.reconcile(events, seen, active, visiblePath)
        val groups = (active - plan.cancel).toMutableSet()
        for (group in plan.cancel) Notifications.cancel(context, group)
        for (event in plan.post.asReversed()) {
            if (Notifications.show(context, event)) groups.add(event.group)
        }
        prefs.edit().putString("account", account).putString("seen", plan.seen.joinToString(","))
            .putStringSet("active", groups).putBoolean("push", json.optBoolean("push")).apply()
    }
}
