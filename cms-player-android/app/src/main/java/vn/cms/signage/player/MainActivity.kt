package vn.cms.signage.player

import android.annotation.SuppressLint
import android.graphics.Color
import android.os.Build
import android.os.Bundle
import android.os.SystemClock
import android.util.Log
import android.view.KeyEvent
import android.view.View
import android.view.ViewGroup
import android.view.WindowManager
import android.webkit.ConsoleMessage
import android.webkit.WebChromeClient
import android.webkit.WebSettings
import android.webkit.WebView
import android.widget.FrameLayout
import androidx.appcompat.app.AppCompatActivity
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import androidx.webkit.WebViewAssetLoader
import vn.cms.signage.player.admin.DeviceOwner
import vn.cms.signage.player.bridge.WebAppBridge
import vn.cms.signage.player.device.DeviceInfoProvider
import vn.cms.signage.player.media.MediaCache
import vn.cms.signage.player.web.PlayerWebViewClient
import vn.cms.signage.player.web.WwwAssetPathHandler

class MainActivity : AppCompatActivity() {

    companion object {
        private const val TAG = "MainActivity"
        private const val START_URL = "https://appassets.androidplatform.net/index.html"
        private const val DEV_URL = "http://10.0.2.2:3010" 
        private const val SETTINGS_BACK_PRESSES = 5
        private const val SETTINGS_WINDOW_MS = 3000L
    }

    private lateinit var container: FrameLayout
    private lateinit var mediaCache: MediaCache
    private lateinit var assetLoader: WebViewAssetLoader
    private var webView: WebView? = null
    private val backPresses = ArrayDeque<Long>()

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        keepScreenAwake()

        mediaCache = MediaCache(applicationContext)
        assetLoader = WebViewAssetLoader.Builder()
            .setDomain("appassets.androidplatform.net")
            .addPathHandler("/", WwwAssetPathHandler(applicationContext))
            .build()

        container = FrameLayout(this).apply { setBackgroundColor(Color.BLACK) }
        setContentView(container)

        buildWebView()
        PlayerService.start(this)
    }

    private fun keepScreenAwake() {
        window.addFlags(
            WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON or
                WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON or
                WindowManager.LayoutParams.FLAG_DISMISS_KEYGUARD,
        )
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun buildWebView() {
        webView?.let {
            container.removeView(it)
            it.destroy()
        }

        val view = WebView(this)
        view.layoutParams = FrameLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT,
            ViewGroup.LayoutParams.MATCH_PARENT,
        )
        view.setBackgroundColor(Color.BLACK)
        view.keepScreenOn = true

        view.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            @Suppress("DEPRECATION")
            databaseEnabled = true
            mediaPlaybackRequiresUserGesture = false
            loadWithOverviewMode = true
            useWideViewPort = true
            cacheMode = WebSettings.LOAD_DEFAULT
            allowFileAccess = false
            // Needed if any media path uses content:// (FileProvider / MediaCacheContentProvider)
            allowContentAccess = true
            setSupportMultipleWindows(false)
            javaScriptCanOpenWindowsAutomatically = false
            mixedContentMode = WebSettings.MIXED_CONTENT_ALWAYS_ALLOW
            textZoom = 100
        }

        if (BuildConfig.DEBUG) WebView.setWebContentsDebuggingEnabled(true)

        view.webViewClient = PlayerWebViewClient(
            assetLoader = assetLoader,
            mediaCache = mediaCache,
            onRenderProcessLost = { runOnUiThread { buildWebView() } },
        )

        view.webChromeClient = object : WebChromeClient() {
            override fun onConsoleMessage(message: ConsoleMessage): Boolean {
                Log.d(TAG, "[web] ${message.message()} (${message.sourceId()}:${message.lineNumber()})")
                return true
            }
        }

        view.addJavascriptInterface(
            WebAppBridge(
                activity = this,
                webView = view,
                deviceInfo = DeviceInfoProvider(applicationContext),
                metrics = PlayerApplication.metrics,
                mediaCache = mediaCache,
                onRestartRequested = { runOnUiThread { view.reload() } },
            ),
            WebAppBridge.JS_NAME,
        )

        container.addView(view)
        view.loadUrl(if (BuildConfig.DEBUG) DEV_URL else START_URL)
        webView = view

        view.isFocusable = true
        view.isFocusableInTouchMode = true
        view.requestFocus()
    }

    override fun onResume() {
        super.onResume()
        enterImmersiveMode()
        enterLockTaskIfOwner()
        webView?.requestFocus()
    }

    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        if (hasFocus) enterImmersiveMode()
    }

    private fun enterImmersiveMode() {
        WindowCompat.setDecorFitsSystemWindows(window, false)
        val controller = WindowInsetsControllerCompat(window, window.decorView)
        controller.hide(WindowInsetsCompat.Type.systemBars())
        controller.systemBarsBehavior =
            WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE

        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.R) {
            @Suppress("DEPRECATION")
            window.decorView.systemUiVisibility = (
                View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY or
                    View.SYSTEM_UI_FLAG_FULLSCREEN or
                    View.SYSTEM_UI_FLAG_HIDE_NAVIGATION or
                    View.SYSTEM_UI_FLAG_LAYOUT_STABLE or
                    View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN or
                    View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                )
        }
    }

    private fun enterLockTaskIfOwner() {
        if (!DeviceOwner.isDeviceOwner(this)) return
        runCatching {
            DeviceOwner.policyManager(this).setLockTaskPackages(
                DeviceOwner.component(this),
                arrayOf(packageName),
            )
            startLockTask()
        }.onFailure { Log.w(TAG, "Không vào được chế độ khoá tác vụ", it) }
    }


    override fun onKeyDown(keyCode: Int, event: KeyEvent): Boolean {
        if (keyCode != KeyEvent.KEYCODE_BACK) return super.onKeyDown(keyCode, event)

        val now = SystemClock.elapsedRealtime()
        backPresses.addLast(now)
        while (backPresses.isNotEmpty() && now - backPresses.first() > SETTINGS_WINDOW_MS) {
            backPresses.removeFirst()
        }

        if (backPresses.size >= SETTINGS_BACK_PRESSES) {
            backPresses.clear()
            webView?.evaluateJavascript(
                "window.__cmsOpenSettings && window.__cmsOpenSettings();",
                null,
            )
        }

        return true
    }

    override fun onDestroy() {
        webView?.destroy()
        webView = null
        super.onDestroy()
    }
}
