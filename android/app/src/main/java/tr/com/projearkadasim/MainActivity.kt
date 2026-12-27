package tr.com.projearkadasim

import android.Manifest
import android.annotation.SuppressLint
import android.app.DownloadManager
import android.content.ActivityNotFoundException
import android.content.Intent
import android.content.SharedPreferences
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.Color
import android.net.Uri
import android.net.http.SslError
import android.os.Build
import android.os.Bundle
import android.os.Environment
import android.os.SystemClock
import android.provider.MediaStore
import android.provider.Settings
import android.view.View
import android.webkit.CookieManager
import android.webkit.GeolocationPermissions
import android.webkit.MimeTypeMap
import android.webkit.PermissionRequest
import android.webkit.RenderProcessGoneDetail
import android.webkit.SslErrorHandler
import android.webkit.URLUtil
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Button
import android.widget.ProgressBar
import android.widget.TextView
import android.widget.Toast
import androidx.activity.OnBackPressedCallback
import androidx.activity.SystemBarStyle
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.annotation.RequiresApi
import androidx.appcompat.app.AppCompatActivity
import androidx.appcompat.app.AlertDialog
import androidx.lifecycle.lifecycleScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import androidx.core.content.ContextCompat
import androidx.core.content.FileProvider
import androidx.core.splashscreen.SplashScreen.Companion.installSplashScreen
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import androidx.swiperefreshlayout.widget.SwipeRefreshLayout
import java.io.File

/**
 * ProBuddy: sitenin tamamı uygulamanın içinde (WebView), üstüne yerel özellikler: açılış ekranı, kamerayla
 * belge yükleme, indirmeler, bildirimler, ProBuddy bağlantılarını uygulamada açma, çevrimdışı ekranı,
 * aşağı çekip yenileme ve geri tuşu. Başka sitelere giden bağlantılar telefonun tarayıcısında açılır.
 */
class MainActivity : AppCompatActivity() {

    private lateinit var webView: WebView
    private lateinit var swipe: SwipeRefreshLayout
    private lateinit var progress: ProgressBar
    private lateinit var errorView: View
    private val recovery = PageRecovery(this) { url -> webView.loadUrl(url) }
    private var loadingUrl: String? = null
    private var retryUrl = SiteConfig.HOME
    private var engineChecked = false
    private enum class Problem { NETWORK, CERTIFICATE, WEBVIEW }

    private var filePathCallback: ValueCallback<Array<Uri>>? = null
    private var cameraImageUri: Uri? = null
    private var firstPageShown = false
    private val startedAt = SystemClock.uptimeMillis()

    /** Açık sayfa ProBuddy'nin mi (köprü yalnız o zaman çalışır). JavaScript iş parçacığından okunur. */
    @Volatile
    private var trustedPage = false

    private val fileChooser = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
        val callback = filePathCallback ?: return@registerForActivityResult
        filePathCallback = null
        callback.onReceiveValue(if (result.resultCode == RESULT_OK) selectedUris(result.data) else null)
        cameraImageUri = null
    }

    private var inboxJob: Job? = null
    private var periodicCheck: Job? = null
    private var resumed = false
    private val inboxChanges = SharedPreferences.OnSharedPreferenceChangeListener { _, key ->
        if (resumed && (key == "push" || key == null)) refreshControls()
    }
    private val notificationPermission = registerForActivityResult(ActivityResultContracts.RequestPermission()) {
        MobileWorker.schedule(this)
        checkInbox()
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        val splash = installSplashScreen()
        super.onCreate(savedInstanceState)
        enableEdgeToEdge(
            statusBarStyle = SystemBarStyle.light(Color.TRANSPARENT, Color.TRANSPARENT),
            navigationBarStyle = SystemBarStyle.light(Color.TRANSPARENT, Color.TRANSPARENT),
        )
        setContentView(R.layout.activity_main)
        // İlk sayfa çizilene kadar (en fazla 3 sn) açılış ekranı kalır: beyaz ekran görünmez.
        splash.setKeepOnScreenCondition { !firstPageShown && SystemClock.uptimeMillis() - startedAt < SPLASH_MAX_MS }

        webView = findViewById(R.id.web)
        swipe = findViewById(R.id.swipe)
        progress = findViewById(R.id.progress)
        errorView = findViewById(R.id.error)
        applyInsets()
        configureWebView()
        configureRefresh()
        findViewById<Button>(R.id.retry).setOnClickListener { retry() }
        findViewById<Button>(R.id.updateChrome).setOnClickListener {
            openExternally("https://play.google.com/store/apps/details?id=com.android.chrome")
        }
        findViewById<Button>(R.id.updateWebView).setOnClickListener {
            openExternally("https://play.google.com/store/apps/details?id=com.google.android.webview")
        }
        onBackPressedDispatcher.addCallback(this, BackHandler())
        cleanOldCameraFiles()

        val restored = savedInstanceState?.let { webView.restoreState(it) } != null
        if (!restored) webView.loadUrl(UrlPolicy.initialUrl(intent?.dataString))
        askNotificationPermissionOnce()
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        val link = intent.dataString ?: return
        if (UrlPolicy.classify(link) == LinkTarget.APP) {
            recovery.reset()
            dismissError()
            webView.loadUrl(UrlPolicy.toHttps(link))
        }
    }

    override fun onSaveInstanceState(outState: Bundle) {
        super.onSaveInstanceState(outState)
        webView.saveState(outState)
    }

    override fun onResume() {
        super.onResume()
        resumed = true
        recovery.resume()
        getSharedPreferences("inbox", MODE_PRIVATE).registerOnSharedPreferenceChangeListener(inboxChanges)
        MobileWorker.schedule(this)
        checkInbox()
        periodicCheck?.cancel()
        periodicCheck = lifecycleScope.launch {
            while (isActive) {
                delay(20_000L)
                if (MobileSync.status(this@MainActivity) == "periodic") checkInbox()
            }
        }
    }

    override fun onPause() {
        resumed = false
        recovery.pause()
        getSharedPreferences("inbox", MODE_PRIVATE).unregisterOnSharedPreferenceChangeListener(inboxChanges)
        MobileSync.visiblePath = null
        periodicCheck?.cancel()
        super.onPause()
        CookieManager.getInstance().flush()
    }

    fun checkInbox() {
        if (resumed) MobileSync.visiblePath = webView.url?.let { Uri.parse(it).path }
        inboxJob?.cancel()
        inboxJob = lifecycleScope.launch {
            delay(300)
            val result = MobileSync.refresh(applicationContext)
            refreshControls()
            val prefs = getSharedPreferences(PREFS, MODE_PRIVATE)
            if (result == SyncResult.OK && resumed && trustedPage && !isFinishing &&
                MobileSync.status(this@MainActivity) == "periodic" && !Push.waitingForRegistration(this@MainActivity) &&
                !prefs.getBoolean("live_offered", false)) {
                prefs.edit().putBoolean("live_offered", true).apply()
                showNotificationSettings()
            }
        }
    }

    private fun refreshControls() {
        if (trustedPage && !isDestroyed) webView.evaluateJavascript(
            "window.dispatchEvent(new Event('probuddy:notifications'))", null)
    }

    fun systemSettings() {
        val settings = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, packageName)
        } else Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:$packageName"))
        try { startActivity(settings) } catch (_: ActivityNotFoundException) {
            Toast.makeText(this, "Telefon ayarlarından ProBuddy’yi seç.", Toast.LENGTH_LONG).show()
        }
    }

    fun showNotificationSettings() {
        if (!Notifications.canPost(this)) {
            if (Build.VERSION.SDK_INT >= 33 && shouldShowRequestPermissionRationale(Manifest.permission.POST_NOTIFICATIONS)) {
                notificationPermission.launch(Manifest.permission.POST_NOTIFICATIONS)
            } else systemSettings()
            return
        }
        val active = LiveService.running
        val push = MobileSync.status(this) == "push"
        val dialog = AlertDialog.Builder(this)
            .setTitle("Telefon bildirimleri")
            .setMessage(when {
                active -> "Canlı bağlantı açık. Durdurursan telefonun düzenli aralıklarla kontrol etmeye devam eder."
                push -> "Hızlı bildirimler açık. Mesaj, proje ve hesap bildirimlerinin sesini Android ayarlarından ayrı ayrı seçebilirsin."
                else -> "Mesaj ve ekip davetlerini daha hızlı almak ister misin? Canlı bildirimler açıkken ProBuddy arka planda bağlı kalır. Bu seçenek pil ve mobil veri kullanır. Durum çubuğundan durdurabilirsin. Kapalıyken telefonun belirli aralıklarla kontrol eder."
            })
            .setNeutralButton("Android ayarları") { _, _ -> systemSettings() }
            .setNegativeButton("Kapat", null)
        if (!push || active) dialog.setPositiveButton(if (active) "Durdur" else "Canlı bildirimleri aç") { _, _ ->
            if (active) LiveService.stop(this) else runCatching { LiveService.start(this) }.onFailure {
                Toast.makeText(this, "Bağlantı başlatılamadı.", Toast.LENGTH_LONG).show()
            }
            checkInbox()
        }
        dialog.show()
    }

    fun shareCurrentPage() {
        val link = UrlPolicy.shareable(webView.url ?: return) ?: return
        val send = Intent(Intent.ACTION_SEND).apply {
            type = "text/plain"
            putExtra(Intent.EXTRA_TEXT, link)
        }
        startActivity(Intent.createChooser(send, "ProBuddy bağlantısını paylaş"))
    }

    override fun onDestroy() {
        filePathCallback?.onReceiveValue(null)
        filePathCallback = null
        webView.destroy()
        super.onDestroy()
    }

    // --- Kurulum ---------------------------------------------------------------------------------

    /** Kenardan kenara çizim: içerik durum çubuğunun, gezinme çubuğunun ve klavyenin altında kalmaz. */
    private fun applyInsets() {
        ViewCompat.setOnApplyWindowInsetsListener(findViewById(R.id.root)) { view, insets ->
            val bars = insets.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout())
            val ime = insets.getInsets(WindowInsetsCompat.Type.ime())
            view.setPadding(bars.left, bars.top, bars.right, maxOf(bars.bottom, ime.bottom))
            WindowInsetsCompat.CONSUMED
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun configureWebView() {
        webView.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            allowFileAccess = false
            allowContentAccess = false
            javaScriptCanOpenWindowsAutomatically = false
            setSupportMultipleWindows(false)
            mediaPlaybackRequiresUserGesture = true
            mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
            userAgentString = "$userAgentString ${SiteConfig.USER_AGENT_MARKER}/${BuildConfig.VERSION_NAME}"
        }
        CookieManager.getInstance().apply {
            setAcceptCookie(true)
            setAcceptThirdPartyCookies(webView, false)
        }
        WebView.setWebContentsDebuggingEnabled(BuildConfig.DEBUG)
        webView.webViewClient = AppWebViewClient()
        webView.webChromeClient = AppChromeClient()
        webView.setDownloadListener { url, userAgent, contentDisposition, mimeType, _ ->
            onDownload(url, userAgent, contentDisposition, mimeType)
        }
        webView.addJavascriptInterface(WebBridge(this) { trustedPage }, SiteConfig.BRIDGE_NAME)
    }

    private fun configureRefresh() {
        swipe.setColorSchemeColors(ContextCompat.getColor(this, R.color.pen))
        // Sayfa en üstteyken aşağı çekince yenilenir; kaydırılmışken çekme sayfayı kaydırır.
        swipe.setOnChildScrollUpCallback { _, _ -> webView.scrollY > 0 }
        swipe.setOnRefreshListener { webView.reload() }
    }

    private fun askNotificationPermissionOnce() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
            return
        }
        val prefs = getSharedPreferences(PREFS, MODE_PRIVATE)
        if (prefs.getBoolean(KEY_ASKED_NOTIFICATIONS, false)) return
        // Android, yükseltme veya geri yükleme sırasında izni önceden verebilir.
        // Daha sonra sistem ayarlarından kapatılırsa kendiliğinden tekrar isteme.
        prefs.edit().putBoolean(KEY_ASKED_NOTIFICATIONS, true).apply()
        val granted = ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) ==
            PackageManager.PERMISSION_GRANTED
        if (!granted && !shouldShowRequestPermissionRationale(Manifest.permission.POST_NOTIFICATIONS)) {
            notificationPermission.launch(Manifest.permission.POST_NOTIFICATIONS)
        }
    }

    // --- Gezinme -------------------------------------------------------------------------------

    private inner class AppWebViewClient : WebViewClient() {
        override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
            val url = request.url.toString()
            if (!request.isForMainFrame) return true
            return when (UrlPolicy.classify(url)) {
                LinkTarget.APP -> if (url != UrlPolicy.toHttps(url)) {
                    view.loadUrl(UrlPolicy.toHttps(url))
                    true
                } else {
                    false
                }
                LinkTarget.EXTERNAL -> {
                    openExternally(url)
                    true
                }
                LinkTarget.BLOCKED -> true
            }
        }

        override fun onPageStarted(view: WebView, url: String, favicon: Bitmap?) {
            recovery.loading()
            loadingUrl = url
            trustedPage = UrlPolicy.classify(url) == LinkTarget.APP
        }

        override fun onPageFinished(view: WebView, url: String) {
            firstPageShown = true
            swipe.isRefreshing = false
            if (trustedPage && UrlPolicy.classify(url) == LinkTarget.APP) {
                recovery.reset()
                dismissError()
                checkWebViewSupport(url)
            }
            CookieManager.getInstance().flush()
            checkInbox()
        }

        override fun onReceivedError(view: WebView, request: WebResourceRequest, error: WebResourceError) {
            if (!request.isForMainFrame) return
            val url = request.url.toString()
            val problem = if (error.errorCode == ERROR_FAILED_SSL_HANDSHAKE) Problem.CERTIFICATE else Problem.NETWORK
            showError(url, request.method, problem)
            if (problem == Problem.NETWORK) recovery.failed(url, request.method, error.errorCode)
        }

        override fun onReceivedSslError(view: WebView, handler: SslErrorHandler, error: SslError) {
            // Sertifika sorunu kullanıcıya onaylatılmaz. Üçüncü taraf alt kaynaklar da her durumda iptal edilir.
            handler.cancel()
            if (UrlPolicy.sameDocument(loadingUrl, error.url)) {
                showError(error.url, "GET", Problem.CERTIFICATE)
            }
        }

        @RequiresApi(Build.VERSION_CODES.O)
        override fun onRenderProcessGone(view: WebView, detail: RenderProcessGoneDetail): Boolean {
            // WebView'un işlemi çöktü ya da sistem bellek için kapattı: uygulama çökmesin, ekran yeniden kurulur.
            recreate()
            return true
        }
    }

    private inner class AppChromeClient : WebChromeClient() {
        override fun onProgressChanged(view: WebView, newProgress: Int) {
            progress.progress = newProgress
            progress.visibility = if (newProgress in 1..99) View.VISIBLE else View.GONE
        }

        override fun onShowFileChooser(
            view: WebView,
            callback: ValueCallback<Array<Uri>>,
            params: FileChooserParams,
        ): Boolean {
            filePathCallback?.onReceiveValue(null)
            filePathCallback = callback
            return try {
                fileChooser.launch(chooserIntent(params))
                true
            } catch (_: ActivityNotFoundException) {
                filePathCallback = null
                callback.onReceiveValue(null)
                Toast.makeText(this@MainActivity, R.string.no_app_for_files, Toast.LENGTH_LONG).show()
                true
            }
        }

        // Site kamera, mikrofon ya da konum istemez (Permissions-Policy kapalı); gelirse reddedilir.
        override fun onPermissionRequest(request: PermissionRequest) {
            request.deny()
        }

        override fun onGeolocationPermissionsShowPrompt(origin: String, callback: GeolocationPermissions.Callback) {
            callback.invoke(origin, false, false)
        }
    }

    private inner class BackHandler : OnBackPressedCallback(true) {
        override fun handleOnBackPressed() {
            if (webView.canGoBack()) {
                webView.goBack()
                return
            }
            isEnabled = false
            onBackPressedDispatcher.onBackPressed()
            isEnabled = true
        }
    }

    private fun openExternally(url: String) {
        try {
            val intent = if (url.startsWith("intent:", ignoreCase = true)) {
                // Güvenlik: başka uygulamanın iç bileşenine doğrudan gidilmez; yalnız tarayıcıdan açılabilenler.
                Intent.parseUri(url, Intent.URI_INTENT_SCHEME).apply {
                    addCategory(Intent.CATEGORY_BROWSABLE)
                    component = null
                    selector = null
                }
            } else {
                Intent(Intent.ACTION_VIEW, Uri.parse(url)).addCategory(Intent.CATEGORY_BROWSABLE)
            }
            startActivity(intent)
        } catch (_: Exception) {
            Toast.makeText(this, R.string.no_app_for_link, Toast.LENGTH_LONG).show()
        }
    }

    /** Sürüm numarası yerine sitenin kullandığı JavaScript ve CSS katmanı desteğini denetle. */
    private fun checkWebViewSupport(url: String) {
        if (engineChecked) return
        webView.evaluateJavascript("typeof globalThis !== 'undefined' && 'CSSLayerBlockRule' in window") { result ->
            if (isFinishing || isDestroyed || !trustedPage || !UrlPolicy.sameDocument(url, webView.url)) {
                return@evaluateJavascript
            }
            if (result == "true") engineChecked = true
            if (result == "false") showError(url, "GET", Problem.WEBVIEW)
        }
    }

    private fun showError(url: String, method: String, problem: Problem) {
        trustedPage = false
        if (problem != Problem.NETWORK) recovery.reset()
        retryUrl = if (UrlPolicy.retryable(url, method)) url else SiteConfig.HOME
        firstPageShown = true
        swipe.isRefreshing = false
        progress.visibility = View.GONE
        findViewById<TextView>(R.id.errorTitle).setText(when (problem) {
            Problem.NETWORK -> R.string.error_title
            Problem.CERTIFICATE -> R.string.secure_title
            Problem.WEBVIEW -> R.string.engine_title
        })
        findViewById<TextView>(R.id.errorText).setText(when (problem) {
            Problem.NETWORK -> R.string.error_text
            Problem.CERTIFICATE -> if (Build.VERSION.SDK_INT <= 25) R.string.secure_text_legacy else R.string.secure_text
            Problem.WEBVIEW -> R.string.engine_text
        })
        findViewById<View>(R.id.updates).visibility = if (problem == Problem.WEBVIEW) View.VISIBLE else View.GONE
        swipe.importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS
        errorView.scrollTo(0, 0)
        errorView.visibility = View.VISIBLE
    }

    private fun dismissError() {
        swipe.importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_AUTO
        errorView.visibility = View.GONE
    }

    private fun retry() {
        recovery.reset()
        dismissError()
        webView.loadUrl(retryUrl)
    }

    // --- Dosya seçme ve kamera ---------------------------------------------------------------------

    private fun chooserIntent(params: WebChromeClient.FileChooserParams): Intent {
        val mimeTypes = params.acceptTypes
            .flatMap { it.split(",") }
            .map { it.trim().lowercase() }
            .filter { it.isNotEmpty() }
            .mapNotNull { type ->
                if (type.startsWith(".")) MimeTypeMap.getSingleton().getMimeTypeFromExtension(type.drop(1)) else type
            }
            .distinct()
        val content = Intent(Intent.ACTION_GET_CONTENT).apply {
            addCategory(Intent.CATEGORY_OPENABLE)
            type = mimeTypes.singleOrNull() ?: "*/*"
            if (mimeTypes.size > 1) putExtra(Intent.EXTRA_MIME_TYPES, mimeTypes.toTypedArray())
            putExtra(Intent.EXTRA_ALLOW_MULTIPLE, params.mode == WebChromeClient.FileChooserParams.MODE_OPEN_MULTIPLE)
        }
        val acceptsImages = mimeTypes.isEmpty() || mimeTypes.any { it.startsWith("image/") }
        val camera = if (acceptsImages) cameraIntent() else null
        if (camera != null && params.isCaptureEnabled) return camera
        return Intent.createChooser(content, getString(R.string.choose_file)).apply {
            if (camera != null) putExtra(Intent.EXTRA_INITIAL_INTENTS, arrayOf(camera))
        }
    }

    /** Telefonun kamera uygulaması: fotoğraf uygulamanın önbelleğine yazılır ve sayfaya verilir. */
    private fun cameraIntent(): Intent? {
        val intent = Intent(MediaStore.ACTION_IMAGE_CAPTURE)
        if (intent.resolveActivity(packageManager) == null) return null
        return runCatching {
            val dir = File(cacheDir, CAMERA_DIR).apply { mkdirs() }
            val file = File.createTempFile("belge-", ".jpg", dir)
            val uri = FileProvider.getUriForFile(this, "$packageName.files", file)
            cameraImageUri = uri
            intent.putExtra(MediaStore.EXTRA_OUTPUT, uri)
                .addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION or Intent.FLAG_GRANT_READ_URI_PERMISSION)
        }.getOrNull()
    }

    private fun selectedUris(data: Intent?): Array<Uri>? {
        data?.clipData?.let { clip -> return Array(clip.itemCount) { clip.getItemAt(it).uri } }
        data?.data?.let { return arrayOf(it) }
        // Kamera sonucu: fotoğraf EXTRA_OUTPUT'a yazılır, dönüş verisi boştur.
        val camera = cameraImageUri ?: return null
        val size = runCatching { contentResolver.openAssetFileDescriptor(camera, "r")?.use { it.length } }.getOrNull()
        return if ((size ?: 0L) > 0L) arrayOf(camera) else null
    }

    private fun cleanOldCameraFiles() {
        val cutoff = System.currentTimeMillis() - CAMERA_FILE_MAX_AGE_MS
        File(cacheDir, CAMERA_DIR).listFiles()?.filter { it.lastModified() < cutoff }?.forEach { it.delete() }
    }

    // --- İndirme -------------------------------------------------------------------------------

    private fun onDownload(url: String, userAgent: String, contentDisposition: String?, mimeType: String?) {
        when {
            url.startsWith("blob:") || url.startsWith("data:") ->
                Toast.makeText(this, R.string.download_unsupported, Toast.LENGTH_LONG).show()
            UrlPolicy.classify(url) != LinkTarget.APP -> openExternally(url)
            else -> enqueueDownload(url, userAgent, contentDisposition, mimeType)
        }
    }

    /** Oturum çereziyle birlikte indirme yöneticisine verilir (ör. KVKK veri dökümü). */
    private fun enqueueDownload(url: String, userAgent: String, contentDisposition: String?, mimeType: String?) {
        val name = DownloadNames.fromContentDisposition(
            contentDisposition,
            URLUtil.guessFileName(url, contentDisposition, mimeType),
        )
        val request = DownloadManager.Request(Uri.parse(url)).apply {
            CookieManager.getInstance().getCookie(url)?.let { addRequestHeader("Cookie", it) }
            addRequestHeader("User-Agent", userAgent)
            setTitle(name)
            if (!mimeType.isNullOrBlank()) setMimeType(mimeType)
            setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, name)
            } else {
                setDestinationInExternalFilesDir(this@MainActivity, Environment.DIRECTORY_DOWNLOADS, name)
            }
        }
        try {
            getSystemService(DownloadManager::class.java)?.enqueue(request)
            Toast.makeText(this, getString(R.string.downloading, name), Toast.LENGTH_SHORT).show()
        } catch (_: Exception) {
            Toast.makeText(this, R.string.save_failed, Toast.LENGTH_LONG).show()
        }
    }

    private companion object {
        const val SPLASH_MAX_MS = 3_000L
        const val CAMERA_DIR = "camera"
        const val CAMERA_FILE_MAX_AGE_MS = 24 * 60 * 60 * 1000L
        const val PREFS = "app"
        const val KEY_ASKED_NOTIFICATIONS = "asked_notifications"
    }
}
