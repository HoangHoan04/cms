package vn.cms.signage.player.web

import android.content.Context
import android.webkit.MimeTypeMap
import android.webkit.WebResourceResponse
import androidx.webkit.WebViewAssetLoader
import java.io.IOException

/**
 * Phục vụ bản build của cms-player nằm trong `assets/www`. Đặt ở gốc đường dẫn
 * để các URL tuyệt đối kiểu /favicon.png trong trang vẫn hoạt động.
 */
class WwwAssetPathHandler(private val context: Context) : WebViewAssetLoader.PathHandler {

    override fun handle(path: String): WebResourceResponse? {
        val clean = path.trimStart('/').ifEmpty { "index.html" }

        // Chặn đường dẫn leo ra ngoài thư mục www
        if (clean.contains("..")) return null

        return try {
            val stream = context.assets.open("www/$clean")
            WebResourceResponse(
                mimeTypeOf(clean),
                if (isTextual(clean)) "utf-8" else null,
                200,
                "OK",
                mapOf("Cache-Control" to "no-cache"),
                stream,
            )
        } catch (_: IOException) {
            null
        }
    }

    private fun extensionOf(path: String) = path.substringAfterLast('.', "").lowercase()

    private fun isTextual(path: String) =
        extensionOf(path) in setOf("html", "js", "mjs", "css", "json", "svg", "txt")

    private fun mimeTypeOf(path: String): String = when (val extension = extensionOf(path)) {
        // WebView từ chối script module nếu MIME không phải kiểu JavaScript
        "js", "mjs" -> "text/javascript"
        "css" -> "text/css"
        "html" -> "text/html"
        "json" -> "application/json"
        "svg" -> "image/svg+xml"
        else -> MimeTypeMap.getSingleton().getMimeTypeFromExtension(extension)
            ?: "application/octet-stream"
    }
}
