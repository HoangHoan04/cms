package vn.cms.signage.player.media

import android.webkit.MimeTypeMap
import android.webkit.WebResourceResponse
import java.io.File
import java.io.FilterInputStream
import java.io.InputStream
import java.io.RandomAccessFile


object RangeResponse {

    private val RANGE_PATTERN = Regex("""bytes=(\d*)-(\d*)""")

    fun mimeTypeOf(file: File): String {
        val extension = file.extension.lowercase()
        return MimeTypeMap.getSingleton().getMimeTypeFromExtension(extension)
            ?: when (extension) {
                "mkv" -> "video/x-matroska"
                "m3u8" -> "application/vnd.apple.mpegurl"
                "ts" -> "video/mp2t"
                else -> "application/octet-stream"
            }
    }

    fun build(file: File, rangeHeader: String?): WebResourceResponse {
        val size = file.length()
        val mime = mimeTypeOf(file)
        val match = rangeHeader?.let { RANGE_PATTERN.find(it) }

        if (match == null) {
            return WebResourceResponse(
                mime,
                null,
                200,
                "OK",
                mapOf(
                    "Accept-Ranges" to "bytes",
                    "Content-Length" to size.toString(),
                    "Cache-Control" to "public, max-age=31536000, immutable",
                    "Access-Control-Allow-Origin" to "*",
                    "Access-Control-Allow-Headers" to "*",
                ),
                file.inputStream(),
            )
        }

        val start = match.groupValues[1].toLongOrNull() ?: 0L
        val end = match.groupValues[2].toLongOrNull()?.coerceAtMost(size - 1) ?: (size - 1)

        if (start > end || start >= size) {
            return WebResourceResponse(
                mime,
                null,
                416,
                "Requested Range Not Satisfiable",
                mapOf(
                    "Content-Range" to "bytes */$size",
                    "Access-Control-Allow-Origin" to "*",
                    "Access-Control-Allow-Headers" to "*",
                ),
                null,
            )
        }

        val length = end - start + 1
        return WebResourceResponse(
            mime,
            null,
            206,
            "Partial Content",
            mapOf(
                "Accept-Ranges" to "bytes",
                "Content-Length" to length.toString(),
                "Content-Range" to "bytes $start-$end/$size",
                "Cache-Control" to "public, max-age=31536000, immutable",
                "Access-Control-Allow-Origin" to "*",
                "Access-Control-Allow-Headers" to "*",
            ),
            BoundedFileStream(file, start, length),
        )
    }
}

private class BoundedFileStream(file: File, start: Long, private var remaining: Long) :
    FilterInputStream(RandomAccessFileStream(file, start)) {

    override fun read(): Int {
        if (remaining <= 0) return -1
        val value = super.read()
        if (value >= 0) remaining--
        return value
    }

    override fun read(buffer: ByteArray, offset: Int, length: Int): Int {
        if (remaining <= 0) return -1
        val toRead = minOf(length.toLong(), remaining).toInt()
        val read = super.read(buffer, offset, toRead)
        if (read > 0) remaining -= read
        return read
    }

    override fun available(): Int = minOf(remaining, Int.MAX_VALUE.toLong()).toInt()
}

private class RandomAccessFileStream(file: File, start: Long) : InputStream() {

    private val handle = RandomAccessFile(file, "r").apply { seek(start) }

    override fun read(): Int = handle.read()

    override fun read(buffer: ByteArray, offset: Int, length: Int): Int =
        handle.read(buffer, offset, length)

    override fun close() = handle.close()
}
