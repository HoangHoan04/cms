package vn.cms.signage.player.device

import android.annotation.SuppressLint
import android.content.Context
import android.os.Build
import android.provider.Settings
import android.util.DisplayMetrics
import android.view.WindowManager
import java.net.NetworkInterface
import java.util.Locale

/**
 * Trả về thông tin nhận dạng thật của box, thay cho MAC giả sinh từ UUID mà
 * tầng web dùng khi chạy trong trình duyệt.
 */
class DeviceInfoProvider(private val context: Context) {

    companion object {
        private val PREFERRED_INTERFACES = listOf("eth0", "wlan0", "eth1", "wlan1")
    }

    /**
     * Từ Android 6 trở đi WifiManager không trả MAC thật nữa, nên phải đọc trực
     * tiếp từ danh sách card mạng. Ưu tiên eth0 vì box thường cắm dây.
     */
    fun macAddress(): String? {
        val interfaces = runCatching {
            NetworkInterface.getNetworkInterfaces()?.toList().orEmpty()
        }.getOrDefault(emptyList())

        val byName = interfaces.associateBy { it.name.lowercase(Locale.ROOT) }

        for (name in PREFERRED_INTERFACES) {
            val mac = byName[name]?.let { formatMac(it.hardwareAddress) }
            if (mac != null) return mac
        }

        return interfaces
            .filterNot { it.isLoopback || it.isVirtual }
            .firstNotNullOfOrNull { formatMac(runCatching { it.hardwareAddress }.getOrNull()) }
    }

    private fun formatMac(bytes: ByteArray?): String? {
        if (bytes == null || bytes.size != 6) return null
        val mac = bytes.joinToString(":") { String.format(Locale.ROOT, "%02X", it) }
        return if (mac == "00:00:00:00:00:00") null else mac
    }

    @SuppressLint("HardwareIds")
    fun serialNumber(): String {
        val fromBuild = runCatching {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) Build.getSerial() else Build.SERIAL
        }.getOrNull()

        if (!fromBuild.isNullOrBlank() && fromBuild != Build.UNKNOWN) return fromBuild

        // Không có quyền đọc serial thật thì ANDROID_ID vẫn ổn định theo máy
        return Settings.Secure.getString(context.contentResolver, Settings.Secure.ANDROID_ID)
            ?: ""
    }

    fun model(): String = Build.MODEL ?: ""

    fun manufacturer(): String = Build.MANUFACTURER ?: ""

    fun brand(): String = Build.BRAND ?: ""

    fun osVersion(): String = "Android ${Build.VERSION.RELEASE}"

    fun sdkVersion(): String = Build.VERSION.SDK_INT.toString()

    /** Máy chủ cần biết ABI để trả đúng APK khi có nhiều bản theo kiến trúc. */
    fun abi(): String = Build.SUPPORTED_ABIS?.firstOrNull().orEmpty()

    fun screenName(): String {
        val metrics = DisplayMetrics()
        @Suppress("DEPRECATION")
        (context.getSystemService(Context.WINDOW_SERVICE) as WindowManager)
            .defaultDisplay
            .getRealMetrics(metrics)

        val label = listOf(Build.BRAND, Build.MODEL)
            .filter { !it.isNullOrBlank() }
            .joinToString(" ")
            .ifBlank { "Android Box" }

        return "$label (${metrics.widthPixels}x${metrics.heightPixels})"
    }
}
