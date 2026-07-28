package vn.cms.signage.player.device

import android.app.ActivityManager
import android.content.Context
import android.os.Environment
import android.os.StatFs
import android.os.SystemClock
import org.json.JSONObject
import java.io.File
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicReference


class MetricsSampler(private val context: Context) {

    companion object {
        private const val SAMPLE_INTERVAL_SEC = 10L
        private val THERMAL_ZONES = listOf(
            "/sys/class/thermal/thermal_zone0/temp",
            "/sys/class/thermal/thermal_zone1/temp",
            "/sys/devices/virtual/thermal/thermal_zone0/temp",
        )
    }

    private data class CpuSample(val processJiffies: Long, val elapsedMs: Long)

    private val scheduler = Executors.newSingleThreadScheduledExecutor { runnable ->
        Thread(runnable, "cms-metrics").apply { isDaemon = true }
    }

    private val lastSample = AtomicReference<CpuSample?>(null)
    private val cpuUsage = AtomicReference<Double?>(null)

    fun start() {
        scheduler.scheduleWithFixedDelay(
            ::sampleCpu,
            0,
            SAMPLE_INTERVAL_SEC,
            TimeUnit.SECONDS,
        )
    }


    private fun sampleCpu() {
        val jiffies = readProcessJiffies() ?: return
        val now = SystemClock.elapsedRealtime()
        val previous = lastSample.getAndSet(CpuSample(jiffies, now)) ?: return

        val elapsedMs = now - previous.elapsedMs
        if (elapsedMs <= 0) return

        val hertz = 100.0
        val cores = Runtime.getRuntime().availableProcessors().coerceAtLeast(1)
        val usedMs = (jiffies - previous.processJiffies) / hertz * 1000.0
        val percent = (usedMs / (elapsedMs * cores)) * 100.0

        cpuUsage.set(percent.coerceIn(0.0, 100.0))
    }

    private fun readProcessJiffies(): Long? = runCatching {
        val fields = File("/proc/self/stat").readText().split(" ")
        fields[13].toLong() + fields[14].toLong()
    }.getOrNull()

    private fun readTemperature(): Double? {
        for (path in THERMAL_ZONES) {
            val raw = runCatching { File(path).readText().trim().toDouble() }.getOrNull() ?: continue
            val celsius = if (raw > 1000) raw / 1000.0 else raw
            if (celsius in 1.0..150.0) return Math.round(celsius * 10) / 10.0
        }
        return null
    }

    private fun readRamUsage(): Double? {
        val manager = context.getSystemService(Context.ACTIVITY_SERVICE) as? ActivityManager
            ?: return null
        val info = ActivityManager.MemoryInfo()
        manager.getMemoryInfo(info)
        if (info.totalMem <= 0) return null

        val used = info.totalMem - info.availMem
        return Math.round(used * 1000.0 / info.totalMem) / 10.0
    }

    private fun storagePath(): File =
        context.getExternalFilesDir(null) ?: Environment.getDataDirectory()

    fun toJson(): JSONObject {
        val json = JSONObject()

        cpuUsage.get()?.let { json.put("cpuUsage", Math.round(it * 10) / 10.0) }
        readRamUsage()?.let { json.put("ramUsage", it) }
        readTemperature()?.let { json.put("temperature", it) }
        json.put("uptimeSec", SystemClock.elapsedRealtime() / 1000)

        runCatching {
            val stat = StatFs(storagePath().absolutePath)
            val megabyte = 1024L * 1024L
            json.put("storageTotalMb", stat.blockCountLong * stat.blockSizeLong / megabyte)
            json.put("storageFreeMb", stat.availableBlocksLong * stat.blockSizeLong / megabyte)
        }

        return json
    }
}
