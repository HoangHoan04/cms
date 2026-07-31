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

        val rangeHeader = request.requestHeaders.entries
            .firstOrNull { it.key.equals("range", ignoreCase = true) }
            ?.value

        Log.d(
            "PlayerWebView",
            "Serve media file=$fileName size=${file.length()} mime=${RangeResponse.mimeTypeOf(file)} range=$rangeHeader (Range ignored → 200 full body)",
        )

        return runCatching {
            // Always full-file 200 — see RangeResponse KDoc (WebView Range bug → PIPELINE_ERROR_READ)
            RangeResponse.build(file, rangeHeader)
        }.getOrElse {
            Log.e("PlayerWebView", "Lỗi phục vụ media $fileName size=${file.length()}", it)
            null
        }
    }

    override fun onRenderProcessGone(
        view: WebView,
        detail: android.webkit.RenderProcessGoneDetail?,
    ): Boolean {
        Log.e("PlayerWebView", "Tiến trình hiển thị đã chết, đang dựng lại WebView")
        onRenderProcessLost()
        return true
    }
}
