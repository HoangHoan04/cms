package vn.cms.signage.player.admin

import android.app.admin.DeviceAdminReceiver
import android.app.admin.DevicePolicyManager
import android.content.ComponentName
import android.content.Context

class PlayerDeviceAdminReceiver : DeviceAdminReceiver()

/**
 * Khởi động lại và cài bản cập nhật im lặng chỉ khả thi khi box được đặt làm
 * device owner bằng `adb shell dpm set-device-owner`. Máy đã có tài khoản Google
 * thì phải factory reset trước, nên phải luôn có nhánh dự phòng.
 */
object DeviceOwner {

    fun component(context: Context): ComponentName =
        ComponentName(context, PlayerDeviceAdminReceiver::class.java)

    fun policyManager(context: Context): DevicePolicyManager =
        context.getSystemService(Context.DEVICE_POLICY_SERVICE) as DevicePolicyManager

    fun isDeviceOwner(context: Context): Boolean = runCatching {
        policyManager(context).isDeviceOwnerApp(context.packageName)
    }.getOrDefault(false)
}
