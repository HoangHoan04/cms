package vn.cms.signage.player.system

import android.content.Context
import android.media.AudioManager
import android.os.Build
import vn.cms.signage.player.admin.DeviceOwner

object SystemActions {

    fun setVolume(context: Context, percent: Int) {
        val manager = context.getSystemService(Context.AUDIO_SERVICE) as AudioManager
        val stream = AudioManager.STREAM_MUSIC
        val max = manager.getStreamMaxVolume(stream)
        val level = (percent.coerceIn(0, 100) * max / 100.0).toInt().coerceIn(0, max)
        manager.setStreamVolume(stream, level, 0)
    }

    fun reboot(context: Context) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N && DeviceOwner.isDeviceOwner(context)) {
            DeviceOwner.policyManager(context).reboot(DeviceOwner.component(context))
            return
        }

        // Box đã root vẫn khởi động lại được, còn lại thì báo lỗi rõ ràng
        if (runShellCommand("reboot")) return

        throw IllegalStateException(
            "Không khởi động lại được: box chưa được đặt làm device owner và không có quyền root",
        )
    }

    fun powerOff() {
        if (runShellCommand("reboot -p")) return

        // Không có API công khai nào cho phép app thường tắt nguồn thiết bị
        throw IllegalStateException(
            "Android không cho phép ứng dụng tắt nguồn thiết bị, cần box có quyền root hoặc bộ hẹn giờ nguồn",
        )
    }

    fun powerOn(): Nothing = throw IllegalStateException(
        "Thiết bị đang tắt không thể tự bật, cần Wake-on-LAN hoặc điều khiển nguồn qua HDMI-CEC từ phía máy chủ",
    )

    private fun runShellCommand(command: String): Boolean = runCatching {
        val process = Runtime.getRuntime().exec(arrayOf("su", "-c", command))
        process.waitFor() == 0
    }.getOrDefault(false)
}
