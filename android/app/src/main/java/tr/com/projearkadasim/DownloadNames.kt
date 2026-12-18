package tr.com.projearkadasim

import java.net.URLDecoder

/** İndirilen dosyanın adı: Content-Disposition'dan okunur ve dosya sistemine güvenli hâle getirilir. */
object DownloadNames {
    private const val MAX_LENGTH = 100
    private const val FALLBACK = "indirme"

    /** Yol ayıracı, Windows/Android'de yasak karakterler ve kontrol karakterleri atılır. */
    fun sanitize(name: String?): String {
        val cleaned = name.orEmpty()
            .replace(Regex("[\\\\/:*?\"<>|\\p{Cntrl}]"), "_")
            .trim()
            .trimStart('.')
            .take(MAX_LENGTH)
        return cleaned.ifBlank { FALLBACK }
    }

    /** filename*=UTF-8''… (RFC 5987) önceliklidir; yoksa filename="…"; ikisi de yoksa yedek ad. */
    fun fromContentDisposition(header: String?, fallback: String): String {
        if (header != null) {
            Regex("filename\\*\\s*=\\s*UTF-8''([^;]+)", RegexOption.IGNORE_CASE).find(header)?.let { match ->
                val decoded = runCatching { URLDecoder.decode(match.groupValues[1].trim(), "UTF-8") }.getOrNull()
                if (!decoded.isNullOrBlank()) return sanitize(decoded)
            }
            Regex("filename\\s*=\\s*\"?([^\";]+)\"?", RegexOption.IGNORE_CASE).find(header)?.let { match ->
                return sanitize(match.groupValues[1])
            }
        }
        return sanitize(fallback)
    }
}
