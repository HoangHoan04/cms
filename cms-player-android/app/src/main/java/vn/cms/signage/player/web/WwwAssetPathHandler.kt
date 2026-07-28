package vn.cms.signage.player.web

import android.content.Context
import android.webkit.MimeTypeMap
import android.webkit.WebResourceResponse
import androidx.webkit.WebViewAssetLoader
import java.io.IOException

class WwwAssetPathHandler(private val context: Context) : WebViewAssetLoader.PathHandler {

    override fun handle(path: String): WebResourceResponse? {
        val clean = path.trimStart('/').ifEmpty { "index.html" }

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
        "js", "mjs" -> "text/javascript"
        "css" -> "text/css"
        "html" -> "text/html"
        "json" -> "application/json"
        "svg" -> "image/svg+xml"
        else -> MimeTypeMap.getSingleton().getMimeTypeFromExtension(extension)
            ?: "application/octet-stream"
    }
}
