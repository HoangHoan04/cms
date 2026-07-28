package vn.cms.signage.player.admin

import android.app.admin.DeviceAdminReceiver
import android.app.admin.DevicePolicyManager
import android.content.ComponentName
import android.content.Context

class PlayerDeviceAdminReceiver : DeviceAdminReceiver()


object DeviceOwner {

    fun component(context: Context): ComponentName =
        ComponentName(context, PlayerDeviceAdminReceiver::class.java)

    fun policyManager(context: Context): DevicePolicyManager =
        context.getSystemService(Context.DEVICE_POLICY_SERVICE) as DevicePolicyManager

    fun isDeviceOwner(context: Context): Boolean = runCatching {
        policyManager(context).isDeviceOwnerApp(context.packageName)
    }.getOrDefault(false)
}
