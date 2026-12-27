package tr.com.projearkadasim

import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import android.webkit.WebViewClient
import androidx.appcompat.app.AppCompatActivity
import androidx.lifecycle.lifecycleScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.channels.awaitClose
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.callbackFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch

/** Yalnızca ekranda kalan ve geçici bir bağlantı hatası almış sayfayı yeniden açar. */
internal class PageRecovery(private val activity: AppCompatActivity, private val load: (String) -> Unit) {
    private var resumed = false
    private var pending: String? = null
    private var attempts = 0
    private var task: Job? = null

    fun resume() {
        resumed = true
        schedule()
    }

    fun pause() {
        resumed = false
        task?.cancel()
    }

    fun loading() {
        pending = null
        task?.cancel()
    }

    fun reset() {
        loading()
        attempts = 0
    }

    fun failed(url: String, method: String, code: Int) {
        loading()
        when (code) {
            WebViewClient.ERROR_HOST_LOOKUP, WebViewClient.ERROR_CONNECT, WebViewClient.ERROR_IO,
            WebViewClient.ERROR_TIMEOUT, WebViewClient.ERROR_UNKNOWN -> Unit
            else -> return
        }
        if (!UrlPolicy.retryable(url, method)) return
        pending = url
        schedule()
    }

    private fun schedule() {
        val url = pending ?: return
        val wait = longArrayOf(1200, 4000, 9000).getOrNull(attempts) ?: return
        if (!resumed || task?.isActive == true) return
        task = activity.lifecycleScope.launch {
            awaitConnection()
            delay(wait)
            if (resumed && pending == url) {
                pending = null
                attempts++
                load(url)
            }
        }
    }

    private suspend fun awaitConnection() {
        val manager = activity.getSystemService(ConnectivityManager::class.java) ?: return
        if (manager.getNetworkCapabilities(manager.activeNetwork)
                ?.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED) == true) return
        callbackFlow {
            val callback = object : ConnectivityManager.NetworkCallback() {
                override fun onCapabilitiesChanged(network: Network, caps: NetworkCapabilities) {
                    if (caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED)) trySend(Unit)
                }
            }
            // Kayıt sınırına ulaşılmışsa sınırlı sayıdaki denemeye zamanlayıcıyla devam et.
            if (runCatching { manager.registerDefaultNetworkCallback(callback) }.isFailure) {
                trySend(Unit)
            }
            awaitClose { runCatching { manager.unregisterNetworkCallback(callback) } }
        }.first()
    }
}
