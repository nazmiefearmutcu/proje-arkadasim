package tr.com.projearkadasim

/** Sitenin adresi ve uygulamanın içinde açılacak alan adları (src/config/mobile-app.ts ile aynı). */
object SiteConfig {
    val HOME: String = BuildConfig.SITE_URL

    /** Bu alan adlarındaki sayfalar uygulamada açılır; diğer her şey tarayıcıya ya da ilgili uygulamaya gider. */
    val APP_HOSTS: Set<String> = setOf("projearkadasim.com.tr", "www.projearkadasim.com.tr")

    /** Site, kullanıcı ajanındaki bu işaretle uygulamanın içinde olduğunu anlar (indirme balonunu göstermez). */
    const val USER_AGENT_MARKER = "ProBuddyAndroid"

    /** JavaScript köprüsünün adı (window.ProBuddyAndroid). */
    const val BRIDGE_NAME = "ProBuddyAndroid"
}
