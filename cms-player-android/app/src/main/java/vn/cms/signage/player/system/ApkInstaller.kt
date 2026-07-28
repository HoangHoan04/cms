package vn.cms.signage.player.system

import android.content.Context
import android.content.Intent
import android.content.pm.PackageInstaller
import android.net.Uri
import android.os.Build
import android.util.Log
import androidx.core.content.FileProvider
import vn.cms.signage.player.admin.DeviceOwner
import java.io.File
import java.io.FileOutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest
import java.util.Locale

object ApkInstaller {

    private const val TAG = "ApkInstaller"

    fun downloadApk(context: Context, url: String, expectedSha512: String?): File {
        val target = File(context.cacheDir, "cms-player-update.apk")
        val temp = File(context.cacheDir, "cms-player-update.apk.part")

        val connection = (URL(url).openConnection() as HttpURLConnection).apply {
            connectTimeout = 30_000
            readTimeout = 120_000
            instanceFollowRedirects = true
        }

        try {
            if (connection.responseCode !in 200..299) {
                throw IllegalStateException("Tải bản cập nhật thất bại: HTTP ${connection.responseCode}")
            }
            connection.inputStream.use { input ->
                FileOutputStream(temp).use { output -> input.copyTo(output, 128 * 1024) }
            }
        } finally {
            connection.disconnect()
        }

        // Cài nhầm file hỏng sẽ làm hỏng luôn màn hình đang chạy, phải đối chiếu trước
        if (!expectedSha512.isNullOrBlank() && !matchesChecksum(temp, expectedSha512)) {
            temp.delete()
            throw IllegalStateException("Bản cập nhật tải về sai checksum, đã huỷ cài đặt")
        }

        if (target.exists()) target.delete()
        if (!temp.renameTo(target)) {
            temp.delete()
            throw IllegalStateException("Không lưu được tệp cập nhật")
        }

        return target
    }

    fun install(context: Context, apk: File) {
        if (DeviceOwner.isDeviceOwner(context) && installSilently(context, apk)) return
        installWithUserConfirmation(context, apk)
    }

    /** Chỉ chạy được khi app là device owner, đây là cách duy nhất cài không cần người bấm. */
    private fun installSilently(context: Context, apk: File): Boolean = runCatching {
        val installer = context.packageManager.packageInstaller
        val params = PackageInstaller.SessionParams(
            PackageInstaller.SessionParams.MODE_FULL_INSTALL,
        )
        val sessionId = installer.createSession(params)

        installer.openSession(sessionId).use { session ->
            session.openWrite("cms-player", 0, apk.length()).use { output ->
                apk.inputStream().use { input -> input.copyTo(output) }
                session.fsync(output)
            }

            val intent = Intent(context, InstallResultReceiver::class.java)
            val flags = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                android.app.PendingIntent.FLAG_MUTABLE
            } else {
                0
            }
            val pending = android.app.PendingIntent.getBroadcast(context, sessionId, intent, flags)
            session.commit(pending.intentSender)
        }
        true
    }.getOrElse {
        Log.w(TAG, "Cài im lặng thất bại, chuyển sang hỏi người dùng", it)
        false
    }

    private fun installWithUserConfirmation(context: Context, apk: File) {
        val uri: Uri = FileProvider.getUriForFile(
            context,
            "${context.packageName}.fileprovider",
            apk,
        )

        val intent = Intent(Intent.ACTION_VIEW).apply {
            setDataAndType(uri, "application/vnd.android.package-archive")
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }

        context.startActivity(intent)
    }

    /**
     * electron-builder ghi sha512 dạng base64 còn nhiều công cụ khác dùng hex,
     * nên chấp nhận cả hai để không phụ thuộc vào cách máy chủ sinh checksum.
     */
    private fun matchesChecksum(file: File, expected: String): Boolean {
        val digest = MessageDigest.getInstance("SHA-512")
        file.inputStream().use { input ->
            val buffer = ByteArray(128 * 1024)
            while (true) {
                val read = input.read(buffer)
                if (read <= 0) break
                digest.update(buffer, 0, read)
            }
        }

        val bytes = digest.digest()
        val base64 = android.util.Base64.encodeToString(bytes, android.util.Base64.NO_WRAP)
        val hex = bytes.joinToString("") { String.format(Locale.ROOT, "%02x", it) }

        return expected == base64 || expected.equals(hex, ignoreCase = true)
    }
}
