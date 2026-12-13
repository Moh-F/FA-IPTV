package com.mohdev.faiptv

import android.app.Application
import coil.ImageLoader
import coil.ImageLoaderFactory
import coil.disk.DiskCache
import com.mohdev.faiptv.core.AppLog
import com.mohdev.faiptv.core.Prefs
import com.mohdev.faiptv.data.Net
import com.mohdev.faiptv.data.Repo

class App : Application(), ImageLoaderFactory {
    override fun onCreate() {
        super.onCreate()
        AppLog.init(this)
        // Fast start: the small data files are read in parallel on other cores while the settings load here.
        val side = listOf(
            Runnable { com.mohdev.faiptv.data.Quality.init(this) },
            Runnable { com.mohdev.faiptv.data.Usage.init(this) },
            Runnable { com.mohdev.faiptv.data.SeriesMemory.init(this) },
            Runnable { com.mohdev.faiptv.data.Broken.init(this) },
        ).map { r -> Thread({ runCatching { r.run() }.onFailure { AppLog.e("init", "startup file", it) } }, "fa-init").apply { start() } }
        Prefs.init(this)
        com.mohdev.faiptv.core.AppLock.init(this)
        Repo.init(this)
        com.mohdev.faiptv.core.Sync.init(this)
        runCatching { com.mohdev.faiptv.core.License.init(this) }.onFailure { AppLog.e("init", "licence", it) }
        runCatching { com.mohdev.faiptv.core.NetCheck.start(this) }
        side.forEach { it.join() }
        // not needed for the first screen: off the main thread
        Thread({
            runCatching { com.mohdev.faiptv.record.Nightly.schedule(this) }
            runCatching { com.mohdev.faiptv.core.Telemetry.start(this) }
            runCatching { com.mohdev.faiptv.core.License.start(this) }
            // automatic place for the sun times (only while no city is chosen; once a day)
            runCatching { if (com.mohdev.faiptv.core.SunPlace.auto()) kotlinx.coroutines.runBlocking { com.mohdev.faiptv.core.SunPlace.refreshIp() } }
            // warm up the network stack (TLS, DNS over HTTPS client) so the first list / channel opens sooner
            runCatching { Net.client.connectionPool }
        }, "fa-warm").start()
    }

    /**
     * Logos/posters: shared OkHttp client, 400 MB disk cache in app storage (the system does not empty it like the
     * normal cache folder, so pictures appear at once even after a restart), ignore "no-cache" headers of IPTV panels.
     */
    override fun newImageLoader(): ImageLoader = ImageLoader.Builder(this)
        .okHttpClient { Net.client }
        .crossfade(150)
        .respectCacheHeaders(false)
        .memoryCache { coil.memory.MemoryCache.Builder(this).maxSizePercent(0.20).build() }
        .diskCache { DiskCache.Builder().directory(filesDir.resolve("images")).maxSizeBytes(400L * 1024 * 1024).build() }
        .build()
}
