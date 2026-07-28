package vn.cms.signage.player.bridge

import android.app.Activity
import android.util.Log
import android.webkit.JavascriptInterface
import android.webkit.WebView
import org.json.JSONObject
import vn.cms.signage.player.BuildConfig
import vn.cms.signage.player.device.DeviceInfoProvider
import vn.cms.signage.player.device.MetricsSampler
import vn.cms.signage.player.media.MediaCache
import vn.cms.signage.player.system.ApkInstaller
import vn.cms.signage.player.system.SystemActions
import vn.cms.signage.player.web.Screenshotter
import java.util.concurrent.Executors

/**
 * Cầu nối duy nhất giữa tầng web và Android.
 *
 * Các hàm đọc thông tin chạy đồng bộ vì rất nhanh. Mọi việc nặng (tải media,
 * chụp màn hình, cài bản cập nhật) đi qua `invoke` và trả kết quả bất đồng bộ
 * bằng cách gọi ngược `window.__cmsNativeResolve`, vì @JavascriptInterface
 * không truyền được Promise.
 */
class WebAppBridge(
    private val activity: Activity,
    private val webView: WebView,
    private val deviceInfo: DeviceInfoProvider,
    private val metrics: MetricsSampler,
    private val mediaCache: MediaCache,
    private val onRestartRequested: () -> Unit,
) {

    companion object {
        const val JS_NAME = "Android"
        private const val TAG = "WebAppBridge"
    }

    private val workers = Executors.newFixedThreadPool(3) { runnable ->
        Thread(runnable, "cms-bridge").apply { isDaemon = true }
    }

    @JavascriptInterface
    fun getAppVersion(): String = BuildConfig.VERSION_NAME

    @JavascriptInterface
    fun getVersionCode(): String = BuildConfig.VERSION_CODE.toString()

    @JavascriptInterface
    fun getAbi(): String = deviceInfo.abi()

    @JavascriptInterface
    fun getMacAddress(): String = deviceInfo.macAddress().orEmpty()

    @JavascriptInterface
    fun getSerialNumber(): String = deviceInfo.serialNumber()

    @JavascriptInterface
    fun getDeviceModel(): String = deviceInfo.model()

    @JavascriptInterface
    fun getManufacturer(): String = deviceInfo.manufacturer()

    @JavascriptInterface
    fun getBrand(): String = deviceInfo.brand()

    @JavascriptInterface
    fun getOsVersion(): String = deviceInfo.osVersion()

    @JavascriptInterface
    fun getSdkVersion(): String = deviceInfo.sdkVersion()

    @JavascriptInterface
    fun getScreenName(): String = deviceInfo.screenName()

    @JavascriptInterface
    fun getMetricsJson(): String = metrics.toJson().toString()

    @JavascriptInterface
    fun invoke(requestId: String, method: String, argsJson: String) {
        workers.execute {
            try {
                val args = if (argsJson.isBlank()) JSONObject() else JSONObject(argsJson)
                resolve(requestId, true, dispatch(method, args))
            } catch (error: Throwable) {
                Log.e(TAG, "Lệnh native \"$method\" thất bại", error)
                resolve(requestId, false, error.message ?: "Lệnh native thất bại")
            }
        }
    }

    private fun dispatch(method: String, args: JSONObject): String = when (method) {
        "lookupMedia" -> mediaCache
            .lookup(args.getString("id"), args.optString("checksum"))
            ?.toString()
            .orEmpty()

        "downloadMedia" -> mediaCache.download(
            args.getString("id"),
            args.getString("url"),
            args.optString("checksum"),
        )

        "clearMediaCache" -> {
            mediaCache.clear()
            ""
        }

        "screenshot" -> Screenshotter.capture(activity, webView)

        "reboot" -> {
            SystemActions.reboot(activity)
            ""
        }

        "setSystemVolume" -> {
            SystemActions.setVolume(activity, args.optInt("percent", 100))
            ""
        }

        "setPower" -> {
            if (args.optBoolean("on")) SystemActions.powerOn() else SystemActions.powerOff()
            ""
        }

        "applyUpdate" -> {
            val url = args.optString("url")
            if (url.isBlank()) throw IllegalArgumentException("Lệnh cập nhật thiếu đường dẫn tệp cài đặt")
            val apk = ApkInstaller.downloadApk(
                activity,
                url,
                args.optString("sha512").ifBlank { null },
            )
            ApkInstaller.install(activity, apk)
            ""
        }

        "restartApp" -> {
            onRestartRequested()
            ""
        }

        else -> throw UnsupportedOperationException("Lớp native chưa hỗ trợ lệnh \"$method\"")
    }

    private fun resolve(requestId: String, ok: Boolean, payload: String) {
        val script = "window.__cmsNativeResolve && window.__cmsNativeResolve(" +
            "${JSONObject.quote(requestId)}, $ok, ${JSONObject.quote(payload)});"

        activity.runOnUiThread {
            runCatching { webView.evaluateJavascript(script, null) }
                .onFailure { Log.e(TAG, "Không trả được kết quả về tầng web", it) }
        }
    }
}
