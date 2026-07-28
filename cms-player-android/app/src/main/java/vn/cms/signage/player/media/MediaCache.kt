package vn.cms.signage.player.media

import android.content.Context
import android.util.Log
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream
import java.net.HttpURLConnection
import java.net.URL


class MediaCache(context: Context) {

    companion object {
        const val URL_PATH_PREFIX = "/cms-media/"
        const val URL_PREFIX = "https://appassets.androidplatform.net$URL_PATH_PREFIX"
        private const val TAG = "MediaCache"
        private const val INDEX_FILE = "index.json"
    }

    private val root: File = File(
        context.getExternalFilesDir(null) ?: context.filesDir,
        "media",
    ).apply { mkdirs() }

    private val indexFile = File(root, INDEX_FILE)
    private val lock = Any()
    private var index: JSONObject = readIndex()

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

    fun resolveFile(fileName: String): File? {
        val decoded = java.net.URLDecoder.decode(fileName, "UTF-8")
        val candidate = File(root, decoded).canonicalFile
        if (!candidate.path.startsWith(root.canonicalPath + File.separator)) return null
        return if (candidate.isFile) candidate else null
    }

    fun lookup(mediaId: String, checksum: String): JSONObject? = synchronized(lock) {
        val entry = index.optJSONObject(mediaId) ?: return null
        val fileName = entry.optString("file")
        if (fileName.isBlank() || !File(root, fileName).isFile) {
            index.remove(mediaId)
            persistIndex()
            return null
        }

        return JSONObject()
            .put("url", URL_PREFIX + android.net.Uri.encode(fileName))
            .put("checksumMatches", entry.optString("checksum") == checksum)
    }

    fun download(mediaId: String, sourceUrl: String, checksum: String): String {
        val fileName = fileNameFor(mediaId, sourceUrl)
        val target = File(root, fileName)
        val temp = File(root, "$fileName.part")

        val connection = (URL(sourceUrl).openConnection() as HttpURLConnection).apply {
            connectTimeout = 30_000
            readTimeout = 60_000
            instanceFollowRedirects = true
        }

        try {
            if (connection.responseCode !in 200..299) {
                throw IllegalStateException("Tải media thất bại: HTTP ${connection.responseCode}")
            }

            connection.inputStream.use { input ->
                FileOutputStream(temp).use { output -> input.copyTo(output, 128 * 1024) }
            }
        } finally {
            connection.disconnect()
        }

        if (target.exists()) target.delete()
        if (!temp.renameTo(target)) {
            temp.delete()
            throw IllegalStateException("Không lưu được media vào bộ nhớ thiết bị")
        }

        synchronized(lock) {
            index.put(
                mediaId,
                JSONObject()
                    .put("file", fileName)
                    .put("checksum", checksum)
                    .put("size", target.length())
                    .put("cachedAt", System.currentTimeMillis()),
            )
            persistIndex()
        }

        return URL_PREFIX + android.net.Uri.encode(fileName)
    }

    fun clear() = synchronized(lock) {
        root.listFiles()?.forEach { it.delete() }
        index = JSONObject()
        persistIndex()
    }
}
