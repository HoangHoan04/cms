package vn.cms.signage.player.web

import android.app.Activity
import android.graphics.Bitmap
import android.graphics.Canvas
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.util.Base64
import android.view.PixelCopy
import android.view.View
import java.io.ByteArrayOutputStream
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit


object Screenshotter {

    fun capture(activity: Activity, view: View): String {
        val width = view.width
        val height = view.height
        if (width <= 0 || height <= 0) {
            throw IllegalStateException("Chưa có nội dung nào trên màn hình để chụp")
        }

        val maxEdge = 1280
        val scale = minOf(1f, maxEdge.toFloat() / maxOf(width, height))
        val outW = maxOf(1, (width * scale).toInt())
        val outH = maxOf(1, (height * scale).toInt())

        val source = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            copyWithPixelCopy(activity, view, source)
        } else {
            drawOnUiThread(activity, view, source)
        }

        val bitmap = if (outW == width && outH == height) {
            source
        } else {
            Bitmap.createScaledBitmap(source, outW, outH, true).also {
                if (it !== source) source.recycle()
            }
        }

        val output = ByteArrayOutputStream()
        bitmap.compress(Bitmap.CompressFormat.JPEG, 60, output)
        bitmap.recycle()

        return "data:image/jpeg;base64," +
            Base64.encodeToString(output.toByteArray(), Base64.NO_WRAP)
    }

    private fun copyWithPixelCopy(activity: Activity, view: View, bitmap: Bitmap) {
        val location = IntArray(2)
        view.getLocationInWindow(location)

        val bounds = android.graphics.Rect(
            location[0],
            location[1],
            location[0] + view.width,
            location[1] + view.height,
        )

        val latch = CountDownLatch(1)
        var failure: Int? = null

        PixelCopy.request(
            activity.window,
            bounds,
            bitmap,
            { result ->
                if (result != PixelCopy.SUCCESS) failure = result
                latch.countDown()
            },
            Handler(Looper.getMainLooper()),
        )

        if (!latch.await(10, TimeUnit.SECONDS)) {
            throw IllegalStateException("Chụp màn hình quá thời gian chờ")
        }
        failure?.let { throw IllegalStateException("Chụp màn hình thất bại (mã $it)") }
    }

    private fun drawOnUiThread(activity: Activity, view: View, bitmap: Bitmap) {
        val latch = CountDownLatch(1)
        activity.runOnUiThread {
            try {
                view.draw(Canvas(bitmap))
            } finally {
                latch.countDown()
            }
        }
        if (!latch.await(10, TimeUnit.SECONDS)) {
            throw IllegalStateException("Chụp màn hình quá thời gian chờ")
        }
    }
}
