package vn.cms.signage.player.media

import android.webkit.MimeTypeMap
import android.webkit.WebResourceResponse
import java.io.File


/**
 * Serve cached media to WebView.
 *
 * Android WebView has a long-standing bug when Range/206 responses are returned from
 * [android.webkit.WebViewClient.shouldInterceptRequest]: it can re-apply the range
 * offset on an already-sliced body and fail near EOF with PIPELINE_ERROR_READ.
 *
 * Signage playback only needs start→end progressive play (no seek UI), so we always
 * return HTTP 200 with the full file and never emit Content-Range / 206.
 */
object RangeResponse {

    fun mimeTypeOf(file: File): String {
        val extension = file.extension.lowercase()
        return MimeTypeMap.getSingleton().getMimeTypeFromExtension(extension)
            ?: when (extension) {
                "mp4", "m4v" -> "video/mp4"
                "webm" -> "video/webm"
                "mkv" -> "video/x-matroska"
                "mp3" -> "audio/mpeg"
                "aac", "m4a" -> "audio/mp4"
                "png" -> "image/png"
                "jpg", "jpeg" -> "image/jpeg"
                "webp" -> "image/webp"
                "gif" -> "image/gif"
                "m3u8" -> "application/vnd.apple.mpegurl"
                "ts" -> "video/mp2t"
                else -> "application/octet-stream"
            }
    }

    fun build(file: File, rangeHeader: String?): WebResourceResponse {
        val size = file.length()
        val mime = mimeTypeOf(file)

        // Intentionally ignore Range — see class KDoc (WebView Range double-offset bug).
        if (!rangeHeader.isNullOrBlank()) {
            android.util.Log.d(
                "RangeResponse",
                "Ignoring Range header for ${file.name} (size=$size): $rangeHeader",
            )
        }

        return WebResourceResponse(
            mime,
            null,
            200,
            "OK",
            mapOf(
                "Content-Length" to size.toString(),
                "Cache-Control" to "public, max-age=31536000, immutable",
                "Access-Control-Allow-Origin" to "*",
                "Access-Control-Allow-Headers" to "*",
                // Do not advertise Accept-Ranges — discourage further Range probes.
            ),
            file.inputStream(),
        )
    }
}
