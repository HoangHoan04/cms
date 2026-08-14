package vn.cms.signage.player.media

import android.content.Context
import android.util.Log
import org.json.JSONObject
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest


class MediaCache(context: Context) {

    companion object {
        const val URL_PATH_PREFIX = "/cms-media/"
        const val URL_PREFIX = "https://appassets.androidplatform.net$URL_PATH_PREFIX"
        private const val TAG = "MediaCache"
        private const val INDEX_FILE = "index.json"
        private const val DEFAULT_MAX_BYTES = 2L * 1024 * 1024 * 1024
    }

    private val appPackageName: String = context.packageName

    private val root: File = File(
        context.getExternalFilesDir(null) ?: context.filesDir,
        "media",
    ).apply { mkdirs() }

    private val indexFile = File(root, INDEX_FILE)
    private val lock = Any()
    private var index: JSONObject = readIndex()
    private var maxBytes: Long = DEFAULT_MAX_BYTES

    private fun readIndex(): JSONObject = try {
        if (indexFile.exists()) JSONObject(indexFile.readText()) else JSONObject()
    } catch (e: Exception) {
        Log.w(TAG, "Mục lục cache hỏng, tạo lại từ đầu", e)
        JSONObject()
    }

    private fun persistIndex() {
        try {
            indexFile.writeText(index.toString())
        } catch (e: Exception) {
            Log.e(TAG, "Không ghi được mục lục cache", e)
        }
    }

    private fun fileNameFor(mediaId: String, sourceUrl: String): String {
        val extension = runCatching {
            URL(sourceUrl).path.substringAfterLast('.', "")
        }.getOrDefault("")
        return if (extension.isBlank() || extension.length > 5) mediaId else "$mediaId.$extension"
    }

    private fun sha256(file: File): String {
        val digest = MessageDigest.getInstance("SHA-256")
        FileInputStream(file).use { input ->
            val buffer = ByteArray(128 * 1024)
            while (true) {
                val read = input.read(buffer)
                if (read <= 0) break
                digest.update(buffer, 0, read)
            }
        }
        return digest.digest().joinToString("") { "%02x".format(it) }
    }

    private fun totalCachedBytes(): Long {
        var sum = 0L
        val keys = index.keys()
        while (keys.hasNext()) {
            val id = keys.next()
            val entry = index.optJSONObject(id) ?: continue
            sum += entry.optLong("size", 0L)
        }
        return sum
    }


    private fun evictIfNeeded(neededBytes: Long, protectMediaIds: Set<String> = emptySet()) {
        var total = totalCachedBytes()
        if (total + neededBytes <= maxBytes) return

        data class Candidate(val id: String, val lastAccess: Long, val size: Long, val file: String)

        val candidates = mutableListOf<Candidate>()
        val keys = index.keys()
        while (keys.hasNext()) {
            val id = keys.next()
            if (protectMediaIds.contains(id)) continue
            val entry = index.optJSONObject(id) ?: continue
            candidates.add(
                Candidate(
                    id = id,
                    lastAccess = entry.optLong("lastAccessedAt", entry.optLong("cachedAt", 0L)),
                    size = entry.optLong("size", 0L),
                    file = entry.optString("file"),
                ),
            )
        }
        candidates.sortBy { it.lastAccess }

        for (c in candidates) {
            if (total + neededBytes <= maxBytes) break
            if (c.file.isNotBlank()) {
                File(root, c.file).delete()
            }
            index.remove(c.id)
            total -= c.size
            Log.i(TAG, "LRU eviction: ${c.id} (${c.size} bytes)")
        }
        persistIndex()
    }

    fun resolveFile(fileName: String): File? {
        val decoded = java.net.URLDecoder.decode(fileName, "UTF-8")
        val candidate = File(root, decoded).canonicalFile
        if (!candidate.path.startsWith(root.canonicalPath + File.separator)) return null
        return if (candidate.isFile && candidate.length() > 0L) candidate else null
    }

    fun lookup(mediaId: String, checksum: String): JSONObject? = synchronized(lock) {
        val entry = index.optJSONObject(mediaId) ?: return null
        val fileName = entry.optString("file")
        val file = if (fileName.isBlank()) null else File(root, fileName)
        if (file == null || !file.isFile || file.length() <= 0L) {
            index.remove(mediaId)
            persistIndex()
            return null
        }

        entry.put("lastAccessedAt", System.currentTimeMillis())
        persistIndex()

        val storedChecksum = entry.optString("checksum")
        val checksumMatches =
            checksum.isBlank() || storedChecksum.isBlank() || storedChecksum.equals(checksum, ignoreCase = true)

        return JSONObject()
            .put("url", toPlayableUrl(fileName))
            .put("checksumMatches", checksumMatches)
            .put("size", file.length())
    }

    private fun toPlayableUrl(fileName: String): String =
        MediaCacheContentProvider.contentUri(appPackageName, fileName).toString()

    fun invalidate(mediaId: String) {
        synchronized(lock) {
            val entry = index.optJSONObject(mediaId) ?: return
            val fileName = entry.optString("file")
            if (fileName.isNotBlank()) {
                File(root, fileName).delete()
            }
            index.remove(mediaId)
            persistIndex()
            Log.i(TAG, "Invalidated cache entry $mediaId")
        }
    }

    fun download(mediaId: String, sourceUrl: String, checksum: String): String {
        val fileName = fileNameFor(mediaId, sourceUrl)
        val target = File(root, fileName)
        val temp = File(root, "$fileName.part")
        var existing = if (temp.isFile) temp.length() else 0L

        val digest = MessageDigest.getInstance("SHA-256")
        if (existing > 0L) {
            FileInputStream(temp).use { input ->
                val buffer = ByteArray(128 * 1024)
                while (true) {
                    val read = input.read(buffer)
                    if (read <= 0) break
                    digest.update(buffer, 0, read)
                }
            }
        }

        val connection = (URL(sourceUrl).openConnection() as HttpURLConnection).apply {
            connectTimeout = 30_000
            readTimeout = 120_000
            instanceFollowRedirects = true
            if (existing > 0L) setRequestProperty("Range", "bytes=$existing-")
        }

        var etag = ""
        var lastModified = ""
        try {
            val code = connection.responseCode
            if (code !in 200..299) {
                throw IllegalStateException("Tải media thất bại: HTTP $code")
            }

            val resumed = existing > 0L && code == 206
            if (existing > 0L && code == 200) {
                temp.delete()
                digest.reset()
                existing = 0L
            }

            etag = connection.getHeaderField("ETag")?.trim('"') ?: ""
            lastModified = connection.getHeaderField("Last-Modified") ?: ""

            connection.inputStream.use { input ->
                FileOutputStream(temp, resumed).use { output ->
                    val buffer = ByteArray(128 * 1024)
                    while (true) {
                        val read = input.read(buffer)
                        if (read <= 0) break
                        output.write(buffer, 0, read)
                        digest.update(buffer, 0, read)
                    }
                }
            }
        } finally {
            connection.disconnect()
        }

        if (!temp.isFile || temp.length() <= 0L) {
            temp.delete()
            throw IllegalStateException("File tải về rỗng hoặc không tồn tại")
        }

        val expected = checksum.trim()
        val actualSha = digest.digest().joinToString("") { "%02x".format(it) }
        if (expected.isNotEmpty() && !actualSha.equals(expected, ignoreCase = true)) {
            Log.e(TAG, "Checksum mismatch for $mediaId: expected=$expected actual=$actualSha")
            temp.delete()
            throw IllegalStateException("Checksum không khớp sau khi tải media")
        }

        val storedChecksum = when {
            expected.isNotEmpty() -> expected
            etag.isNotEmpty() -> "etag:$etag"
            lastModified.isNotEmpty() -> "lm:$lastModified"
            else -> "size:${temp.length()}"
        }

        synchronized(lock) {
            evictIfNeeded(temp.length(), protectMediaIds = setOf(mediaId))

            if (target.exists()) target.delete()
            if (!temp.renameTo(target)) {
                temp.copyTo(target, overwrite = true)
                temp.delete()
                if (!target.isFile) {
                    throw IllegalStateException("Không lưu được media vào bộ nhớ thiết bị")
                }
            }

            index.put(
                mediaId,
                JSONObject()
                    .put("file", fileName)
                    .put("checksum", storedChecksum)
                    .put("size", target.length())
                    .put("sourceUrl", sourceUrl)
                    .put("cachedAt", System.currentTimeMillis())
                    .put("lastAccessedAt", System.currentTimeMillis()),
            )
            persistIndex()
            Log.i(TAG, "Cached $mediaId size=${target.length()} mimeExt=${target.extension}")
        }

        return toPlayableUrl(fileName)
    }

    fun clear() = synchronized(lock) {
        root.listFiles()?.forEach { it.delete() }
        index = JSONObject()
        persistIndex()
    }

    fun cacheStats(): JSONObject = synchronized(lock) {
        JSONObject()
            .put("entries", index.length())
            .put("totalBytes", totalCachedBytes())
            .put("maxBytes", maxBytes)
    }
}
