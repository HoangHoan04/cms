package vn.cms.signage.player

import android.app.Application
import vn.cms.signage.player.device.MetricsSampler

class PlayerApplication : Application() {

    companion object {
        lateinit var metrics: MetricsSampler
            private set
    }

    override fun onCreate() {
        super.onCreate()
        metrics = MetricsSampler(this).also { it.start() }
    }
}
