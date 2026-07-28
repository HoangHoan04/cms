package vn.cms.signage.player.web

import android.net.Uri
import android.util.Log
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.webkit.WebViewAssetLoader
import vn.cms.signage.player.media.MediaCache
import vn.cms.signage.player.media.RangeResponse

/**
 * Giao diện web được phục vụ qua https://appassets.androidplatform.net thay vì
 * file:// để trang có origin thật, nhờ đó localStorage và IndexedDB không bị
 * WebView xoá và token ghép nối vẫn còn sau khi khởi động lại.
 */
class PlayerWebViewClient(
    private val assetLoader: WebViewAssetLoader,
    private val mediaCache: MediaCache,
    private val onRenderProcessLost: () -> Unit,
) : WebViewClient() {

    override fun shouldInterceptRequest(
        view: WebView,
        request: WebResourceRequest,
    ): WebResourceResponse? {
        val url = request.url

        if (url.path?.startsWith(MediaCache.URL_PATH_PREFIX) == true) {
            return serveMedia(url, request)
        }

        return assetLoader.shouldInterceptRequest(url)
    }

    private fun serveMedia(url: Uri, request: WebResourceRequest): WebResourceResponse? {
        val fileName = url.path?.removePrefix(MediaCache.URL_PATH_PREFIX).orEmpty()
        val file = mediaCache.resolveFile(fileName)

        if (file == null) {
            Log.w("PlayerWebView", "Không tìm thấy media đã cache: $fileName")
            return WebResourceResponse("text/plain", "utf-8", 404, "Not Found", emptyMap(), null)
        }

        return runCatching {
            RangeResponse.build(file, request.requestHeaders["Range"])
        }.getOrElse {
            Log.e("PlayerWebView", "Lỗi phục vụ media $fileName", it)
            null
        }
    }

    override fun onRenderProcessGone(
        view: WebView,
        detail: android.webkit.RenderProcessGoneDetail?,
    ): Boolean {
        Log.e("PlayerWebView", "Tiến trình hiển thị đã chết, đang dựng lại WebView")
        onRenderProcessLost()
        // Trả true để hệ thống không giết luôn cả tiến trình app
        return true
    }
}
