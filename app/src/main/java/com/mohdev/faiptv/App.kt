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
        Prefs.init(this)
        Repo.init(this)
        com.mohdev.faiptv.data.Quality.init(this)
        com.mohdev.faiptv.data.Usage.init(this)
        com.mohdev.faiptv.data.SeriesMemory.init(this)
        com.mohdev.faiptv.data.Broken.init(this)
        com.mohdev.faiptv.record.Nightly.schedule(this)
        com.mohdev.faiptv.core.Telemetry.start(this)
        com.mohdev.faiptv.core.Sync.init(this)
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
