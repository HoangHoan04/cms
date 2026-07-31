package vn.cms.signage.player.media

import android.content.ContentProvider
import android.content.ContentValues
import android.content.res.AssetFileDescriptor
import android.database.Cursor
import android.net.Uri
import android.os.ParcelFileDescriptor
import android.util.Log
import java.io.File
import java.io.FileNotFoundException

/**
 * Exposes cached media files via content:// for native media stacks.
 * WebView playback still uses https://appassets…/cms-media/ (same-origin friendly);
 * this provider is available for future native players / debugging.
 */
class MediaCacheContentProvider : ContentProvider() {

    companion object {
        private const val TAG = "MediaCacheProvider"
        const val AUTHORITY_SUFFIX = ".mediacache"
        const val PATH_MEDIA = "media"

        fun authority(packageName: String): String = "$packageName$AUTHORITY_SUFFIX"

        fun contentUri(packageName: String, fileName: String): Uri =
            Uri.Builder()
                .scheme("content")
                .authority(authority(packageName))
                .appendPath(PATH_MEDIA)
                .appendPath(fileName)
                .build()
    }

    private lateinit var mediaRoot: File

    override fun onCreate(): Boolean {
        val ctx = context ?: return false
        mediaRoot = File(
            ctx.getExternalFilesDir(null) ?: ctx.filesDir,
            "media",
        ).apply { mkdirs() }
        return true
    }

    override fun openFile(uri: Uri, mode: String): ParcelFileDescriptor {
        val file = resolve(uri)
        return ParcelFileDescriptor.open(file, ParcelFileDescriptor.MODE_READ_ONLY)
    }

    override fun openAssetFile(uri: Uri, mode: String): AssetFileDescriptor {
        val file = resolve(uri)
        val pfd = ParcelFileDescriptor.open(file, ParcelFileDescriptor.MODE_READ_ONLY)
        return AssetFileDescriptor(pfd, 0, file.length())
    }

    private fun resolve(uri: Uri): File {
        val segments = uri.pathSegments
        if (segments.size < 2 || segments[0] != PATH_MEDIA) {
            throw FileNotFoundException("URI không hợp lệ: $uri")
        }
        val fileName = segments[1]
        val candidate = File(mediaRoot, fileName).canonicalFile
        if (!candidate.path.startsWith(mediaRoot.canonicalPath + File.separator)) {
            throw SecurityException("Đường dẫn media không hợp lệ")
        }
        if (!candidate.isFile || candidate.length() <= 0L) {
            Log.w(TAG, "Không tìm thấy file: $fileName")
            throw FileNotFoundException(fileName)
        }
        return candidate
    }

    override fun query(
        uri: Uri,
        projection: Array<out String>?,
        selection: String?,
        selectionArgs: Array<out String>?,
        sortOrder: String?,
    ): Cursor? = null

    override fun getType(uri: Uri): String? {
        return try {
            RangeResponse.mimeTypeOf(resolve(uri))
        } catch (_: Exception) {
            null
        }
    }

    override fun insert(uri: Uri, values: ContentValues?): Uri? = null

    override fun delete(uri: Uri, selection: String?, selectionArgs: Array<out String>?): Int = 0

    override fun update(
        uri: Uri,
        values: ContentValues?,
        selection: String?,
        selectionArgs: Array<out String>?,
    ): Int = 0
}
