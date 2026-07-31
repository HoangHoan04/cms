package vn.cms.signage.player.media

import android.webkit.MimeTypeMap
import android.webkit.WebResourceResponse
import java.io.File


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
            ),
            file.inputStream(),
        )
    }
}
