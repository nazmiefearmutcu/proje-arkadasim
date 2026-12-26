package tr.com.projearkadasim

import android.content.ClipData
import android.content.ClipboardManager
import android.webkit.JavascriptInterface
import android.widget.Toast

/**
 * Sitenin çağırdığı köprü (window.ProBuddyAndroid). WebView blob indirmesini ve bazı sürümlerde pano API'sini
 * desteklemediği için site bu iki işi buraya bırakır (src/lib/mobile-bridge.ts). Yöntemler yalnız ProBuddy
 * sayfası açıkken çalışır; başka bir adres yüklenmişse hiçbir şey yapmaz.
 */
class WebBridge(
    private val activity: MainActivity,
    private val isTrustedPage: () -> Boolean,
) {
    private fun onPage(block: () -> Unit) {
        if (!isTrustedPage()) return
        activity.runOnUiThread {
            if (!activity.isDestroyed && !activity.isFinishing && isTrustedPage()) block()
        }
    }

    @JavascriptInterface
    fun notificationStatus(): String = if (isTrustedPage()) MobileSync.status(activity) else ""

    @JavascriptInterface
    fun notificationSettings() = onPage { activity.showNotificationSettings() }

    @JavascriptInterface
    fun testNotification() = onPage {
        if (!Notifications.test(activity)) activity.systemSettings()
    }

    @JavascriptInterface
    fun refreshSession() = onPage { activity.checkInbox() }

    @JavascriptInterface
    fun sharePage() = onPage { activity.shareCurrentPage() }

    @JavascriptInterface
    fun saveText(fileName: String, content: String) {
        if (!isTrustedPage() || content.length > MAX_TEXT_LENGTH) return
        activity.runOnUiThread {
            val saved = FileSaver.saveText(activity, fileName, content)
            val message = if (saved != null) {
                activity.getString(R.string.saved_to_downloads, saved)
            } else {
                activity.getString(R.string.save_failed)
            }
            Toast.makeText(activity, message, Toast.LENGTH_LONG).show()
        }
    }

    @JavascriptInterface
    fun copyText(content: String) {
        if (!isTrustedPage() || content.length > MAX_TEXT_LENGTH) return
        activity.runOnUiThread {
            val clipboard = activity.getSystemService(ClipboardManager::class.java) ?: return@runOnUiThread
            clipboard.setPrimaryClip(ClipData.newPlainText(activity.getString(R.string.app_name), content))
            Toast.makeText(activity, R.string.copied, Toast.LENGTH_SHORT).show()
        }
    }

    private companion object {
        const val MAX_TEXT_LENGTH = 64 * 1024
    }
}
