package tr.com.projearkadasim

/** Yapılandırma tek başına hızlı teslimin çalıştığını göstermez. Süreler monoton saatle ölçülür. */
internal class RegistrationAttempts {
    private var lastAttempt: Long? = null

    fun begin(now: Long): Boolean {
        // Google Play hizmetlerine erişilemiyorsa her sayfa geçişinde tekrar deneme.
        if (lastAttempt?.let { now - it < 120_000L } == true) return false
        lastAttempt = now
        return true
    }

    fun waiting(now: Long) = lastAttempt?.let { now - it < 15_000L } == true

    fun reset() { lastAttempt = null }
}
