package tr.com.projearkadasim

import java.net.URI

/** Bir bağlantının nerede açılacağı. */
enum class LinkTarget {
    /** ProBuddy sayfası: uygulamanın içinde. */
    APP,

    /** Başka site ya da uygulama (e-Devlet, e-posta, doğrulama uygulaması…): sistemde. */
    EXTERNAL,

    /** Gezinilmeyecek adres (javascript:, file:, content: …). */
    BLOCKED,
}

/** Saf bağlantı kuralları (Android sınıfı kullanmaz; birim testleri JVM'de çalışır). */
object UrlPolicy {
    private val externalSchemes = setOf("mailto", "tel", "sms", "geo", "market", "intent", "otpauth")

    fun classify(url: String): LinkTarget {
        val uri = runCatching { URI(url.trim()) }.getOrNull() ?: return LinkTarget.BLOCKED
        val scheme = uri.scheme?.lowercase() ?: return LinkTarget.BLOCKED
        return when {
            scheme == "https" || scheme == "http" -> when {
                uri.host == null || uri.rawUserInfo != null -> LinkTarget.BLOCKED
                uri.host.lowercase() !in SiteConfig.APP_HOSTS -> LinkTarget.EXTERNAL
                uri.port == -1 || (scheme == "https" && uri.port == 443) -> LinkTarget.APP
                else -> LinkTarget.BLOCKED
            }
            scheme in externalSchemes -> LinkTarget.EXTERNAL
            else -> LinkTarget.BLOCKED
        }
    }

    /** ProBuddy adresini https'e çevirir (uygulama düz http trafiğine izin vermez). */
    fun toHttps(url: String): String =
        if (url.startsWith("http://", ignoreCase = true)) "https://" + url.substring("http://".length) else url

    /** Bir alt kaynağın TLS hatası ekranın tamamını kapatmamalı. Kök adresteki / ve sayfa içi çapa önemsiz. */
    fun sameDocument(first: String?, second: String?): Boolean {
        if (first == null || second == null || classify(first) != LinkTarget.APP ||
            classify(second) != LinkTarget.APP) return false
        val a = URI(first.trim())
        val b = URI(second.trim())
        return a.scheme.equals("https", true) && b.scheme.equals("https", true) &&
            a.host.equals(b.host, true) && a.rawPath.ifEmpty { "/" } == b.rawPath.ifEmpty { "/" } &&
            a.rawQuery == b.rawQuery
    }

    /** Yalnız ProBuddy sayfalarını aç. Form gönderimleri, API istekleri ve indirmeler tekrarlanmaz. */
    fun retryable(url: String, method: String): Boolean {
        if (method != "GET" || classify(url) != LinkTarget.APP) return false
        val uri = URI(url)
        if (!uri.scheme.equals("https", ignoreCase = true)) return false
        val first = uri.normalize().path.orEmpty().trimStart('/').substringBefore('/')
        return first !in setOf("api", "indir", "auth", "cikis")
    }

    fun shareable(url: String): String? {
        if (classify(url) != LinkTarget.APP) return null
        val path = URI(url).rawPath ?: return null
        return if (path.matches(Regex("/(projeler|u)/[A-Za-z0-9_.-]{1,100}")) &&
            path.substringAfterLast('/') !in setOf(".", "..")) "https://projearkadasim.com.tr" + path else null
    }

    /** Açılışta yüklenecek sayfa: geçerli bir ProBuddy bağlantısıyla açıldıysa o, yoksa ana sayfa. */
    fun initialUrl(link: String?): String =
        if (link != null && classify(link) == LinkTarget.APP) toHttps(link) else SiteConfig.HOME
}
