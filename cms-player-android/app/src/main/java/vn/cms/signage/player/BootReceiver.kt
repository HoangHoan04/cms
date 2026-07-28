package vn.cms.signage.player

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.util.Log

/**
 * Màn hình quảng cáo phải tự lên nội dung sau khi mất điện, không có ai bấm mở
 * app tại chỗ.
 */
class BootReceiver : BroadcastReceiver() {

    override fun onReceive(context: Context, intent: Intent) {
        Log.i("BootReceiver", "Nhận ${intent.action}, đang khởi động trình phát")

        val launch = Intent(context, MainActivity::class.java).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP)
        }

        runCatching { context.startActivity(launch) }
            .onFailure {
                // Android 10+ chặn mở activity từ nền, service vẫn dựng được app
                Log.w("BootReceiver", "Không mở được activity, chuyển sang dịch vụ nền", it)
                PlayerService.start(context)
            }
    }
}
