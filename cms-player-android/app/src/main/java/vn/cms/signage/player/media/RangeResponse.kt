package vn.cms.signage.player.media

import android.webkit.MimeTypeMap
import android.webkit.WebResourceResponse
import java.io.ByteArrayInputStream
import java.io.File
import java.io.FileInputStream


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
        var start = 0L
        var end = size - 1
        var status = 200
        var reason = "OK"

        if (!rangeHeader.isNullOrBlank() && size > 0L) {
            val match = Regex("bytes=(\\d*)-(\\d*)").find(rangeHeader.trim())
            if (match != null) {
                val startRaw = match.groupValues[1]
                val endRaw = match.groupValues[2]
                if (startRaw.isNotEmpty()) start = startRaw.toLong()
                end = if (endRaw.isNotEmpty()) endRaw.toLong() else size - 1
                if (start >= size || start > end) {
                    return WebResourceResponse(
                        mime,
                        null,
                        416,
                        "Range Not Satisfiable",
                        mapOf(
                            "Content-Range" to "bytes */$size",
                            "Accept-Ranges" to "bytes",
                        ),
                        ByteArrayInputStream(ByteArray(0)),
                    )
                }
                end = minOf(end, size - 1)
                status = 206
                reason = "Partial Content"
            }
        }

        val length = end - start + 1
        val stream = FileInputStream(file).also { input ->
            var skipped = 0L
            while (skipped < start) {
                val n = input.skip(start - skipped)
                if (n <= 0) break
                skipped += n
            }
        }

        val headers = mutableMapOf(
            "Content-Length" to length.toString(),
            "Accept-Ranges" to "bytes",
            "Cache-Control" to "public, max-age=31536000, immutable",
            "Access-Control-Allow-Origin" to "*",
            "Access-Control-Allow-Headers" to "*",
        )
        if (status == 206) {
            headers["Content-Range"] = "bytes $start-$end/$size"
        }

        return WebResourceResponse(mime, null, status, reason, headers, stream)
    }
}
