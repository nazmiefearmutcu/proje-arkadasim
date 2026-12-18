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
    private val blockedSchemes = setOf("javascript", "file", "content", "data", "blob", "about")

    fun classify(url: String): LinkTarget {
        val uri = runCatching { URI(url.trim()) }.getOrNull() ?: return LinkTarget.BLOCKED
        val scheme = uri.scheme?.lowercase() ?: return LinkTarget.BLOCKED
        return when {
            scheme == "https" || scheme == "http" ->
                if (uri.host?.lowercase() in SiteConfig.APP_HOSTS) LinkTarget.APP else LinkTarget.EXTERNAL
            scheme in blockedSchemes -> LinkTarget.BLOCKED
            else -> LinkTarget.EXTERNAL
        }
    }

    /** ProBuddy adresini https'e çevirir (uygulama düz http trafiğine izin vermez). */
    fun toHttps(url: String): String =
        if (url.startsWith("http://", ignoreCase = true)) "https://" + url.substring("http://".length) else url

    /** Açılışta yüklenecek sayfa: geçerli bir ProBuddy bağlantısıyla açıldıysa o, yoksa ana sayfa. */
    fun initialUrl(link: String?): String =
        if (link != null && classify(link) == LinkTarget.APP) toHttps(link) else SiteConfig.HOME
}
