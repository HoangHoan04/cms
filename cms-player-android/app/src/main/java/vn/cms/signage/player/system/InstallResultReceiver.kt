package vn.cms.signage.player.system

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageInstaller
import android.util.Log


class InstallResultReceiver : BroadcastReceiver() {

    override fun onReceive(context: Context, intent: Intent) {
        val status = intent.getIntExtra(
            PackageInstaller.EXTRA_STATUS,
            PackageInstaller.STATUS_FAILURE,
        )
        val message = intent.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE)

        when (status) {
            PackageInstaller.STATUS_SUCCESS ->
                Log.i("ApkInstaller", "Cài bản cập nhật thành công")
            PackageInstaller.STATUS_PENDING_USER_ACTION ->
                Log.w("ApkInstaller", "Hệ thống yêu cầu người dùng xác nhận cài đặt")
            else ->
                Log.e("ApkInstaller", "Cài bản cập nhật thất bại ($status): $message")
        }
    }
}
