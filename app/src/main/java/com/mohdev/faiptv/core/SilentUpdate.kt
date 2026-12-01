package com.mohdev.faiptv.core

import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageInstaller
import android.os.Build
import com.mohdev.faiptv.BuildConfig
import com.mohdev.faiptv.player.PlayerState
import com.mohdev.faiptv.record.RecordService
import com.mohdev.faiptv.ui.UiEnv
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withTimeoutOrNull
import java.io.File

/**
 * Silent update in the background (update mode "silent", the default).
 *
 * The new APK is downloaded in the background (checksum checked) and installed with a PackageInstaller session that
 * asks for no confirmation (USER_ACTION_NOT_REQUIRED). Android allows this from Android 12 on when the app updates
 * ITSELF and "Install unknown apps" is allowed for it once. The install only starts while nobody is using the app
 * (not on screen, nothing playing or recording): at night (Nightly) or as soon as the user leaves the app, so the
 * restart of the app process is never noticed. On Android 11 and older (Fire OS) Android always shows its own
 * confirmation; there the update is only downloaded in advance and the update window installs it at once.
 */
object SilentUpdate {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private val lock = Mutex()
    private const val RC = 7311

    /** The update that is downloaded and waits for a moment when the app is not in use. */
    @Volatile private var staged: Pair<UpdateInfo, File>? = null

    fun enabled() = Prefs.s.checkUpdates && Prefs.s.updateMode == "silent"

    /** Android lets this app update itself without a question. */
    fun possible(ctx: Context) = Build.VERSION.SDK_INT >= 31 && ctx.packageManager.canRequestPackageInstalls()

    private fun busy() = UiEnv.foreground || PlayerState.playing || RecordService.active.isNotEmpty()

    private fun prefs(ctx: Context) = ctx.getSharedPreferences("updater", Context.MODE_PRIVATE)

    /** Gave up on this build after repeated failures or because Android asked the user: the update window takes over. */
    fun gaveUp(ctx: Context, build: Int) = prefs(ctx).getInt("silent_fail_build", -1) == build && prefs(ctx).getInt("silent_fails", 0) >= 3

    /**
     * Found by the start-up check: true when the silent path takes care of it (no window needed).
     * Forced updates and devices where it is not possible keep the update window.
     */
    fun handle(ctx: Context, info: UpdateInfo): Boolean {
        if (!enabled() || !possible(ctx) || gaveUp(ctx, info.build)) return false
        scope.launch { prepare(ctx.applicationContext, info) }
        return true
    }

    /** Nightly: check, download and (when the app is not in use) install. */
    suspend fun runNightly(ctx: Context) {
        if (!enabled()) return
        val info = runCatching { withTimeoutOrNull(30_000) { Updater.check(ctx, ignoreSnooze = true) } }.getOrNull() ?: return
        prepare(ctx, info)
    }

    /** The user left the app (MainActivity.onStop): a good moment for a waiting update. */
    fun onBackground(ctx: Context) {
        if (staged == null || !enabled()) return
        scope.launch {
            kotlinx.coroutines.delay(3000) // a quick switch back (e.g. a notification) should not restart the app
            installIfIdle(ctx.applicationContext)
        }
    }

    private suspend fun prepare(ctx: Context, info: UpdateInfo) = lock.withLock {
        if (info.build <= BuildConfig.VERSION_CODE) return@withLock
        val file = runCatching { Updater.download(ctx, info) { } }
            .onFailure { AppLog.w("update", "background download failed: ${it.message}") }.getOrNull() ?: return@withLock
        staged = info to file
        AppLog.i("update", "v${info.version} downloaded in the background")
        installIfIdleLocked(ctx)
    }

    private suspend fun installIfIdle(ctx: Context) = lock.withLock { installIfIdleLocked(ctx) }

    private fun installIfIdleLocked(ctx: Context) {
        val (info, file) = staged ?: return
        if (!possible(ctx) || gaveUp(ctx, info.build)) return
        if (busy()) { AppLog.i("update", "app in use: install waits"); return }
        if (!file.exists()) { staged = null; return }
        runCatching { install(ctx, info, file) }
            .onFailure { AppLog.w("update", "silent install failed: ${it.message}"); failed(ctx, info.build) }
    }

    private fun install(ctx: Context, info: UpdateInfo, apk: File) {
        val pi = ctx.packageManager.packageInstaller
        val params = PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL).apply {
            setAppPackageName(ctx.packageName)
            setSize(apk.length())
            if (Build.VERSION.SDK_INT >= 31) setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED)
        }
        val id = pi.createSession(params)
        pi.openSession(id).use { s ->
            s.openWrite("base.apk", 0, apk.length()).use { out ->
                apk.inputStream().use { it.copyTo(out, 64 * 1024) }
                s.fsync(out)
            }
            val flags = PendingIntent.FLAG_UPDATE_CURRENT or (if (Build.VERSION.SDK_INT >= 31) PendingIntent.FLAG_MUTABLE else 0)
            val result = Intent(ctx, SilentUpdateReceiver::class.java).putExtra("build", info.build).putExtra("version", info.version)
            prefs(ctx).edit().putInt("silent_from", BuildConfig.VERSION_CODE).putString("silent_to", info.version).commit()
            AppLog.write(AppLog.Level.INFO, "update", "installing v${info.version} silently", sync = true)
            s.commit(PendingIntent.getBroadcast(ctx, RC, result, flags).intentSender)
        }
        staged = null
    }

    internal fun failed(ctx: Context, build: Int) {
        val p = prefs(ctx)
        val n = if (p.getInt("silent_fail_build", -1) == build) p.getInt("silent_fails", 0) + 1 else 1
        p.edit().putInt("silent_fail_build", build).putInt("silent_fails", n).apply()
    }

    internal fun needsUser(ctx: Context, build: Int) {
        prefs(ctx).edit().putInt("silent_fail_build", build).putInt("silent_fails", 3).apply()
    }

    /** After a silent update: the version it came from (once), for a short "updated to …" note. */
    fun justUpdated(ctx: Context): String? {
        val p = prefs(ctx)
        val from = p.getInt("silent_from", -1)
        if (from < 0) return null
        p.edit().remove("silent_from").apply()
        return if (BuildConfig.VERSION_CODE > from) BuildConfig.VERSION_NAME else null
    }
}

/** Result of the PackageInstaller session (when the update succeeds the old process is ended before this arrives). */
class SilentUpdateReceiver : BroadcastReceiver() {
    override fun onReceive(ctx: Context, intent: Intent) {
        val build = intent.getIntExtra("build", -1)
        when (val st = intent.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE)) {
            PackageInstaller.STATUS_SUCCESS -> AppLog.i("update", "silent update done")
            // Android wants a confirmation after all (e.g. permission taken back): the normal update window does it
            PackageInstaller.STATUS_PENDING_USER_ACTION -> {
                AppLog.w("update", "silent update needs confirmation: update window next time")
                SilentUpdate.needsUser(ctx, build)
            }
            else -> {
                AppLog.w("update", "silent update failed ($st): ${intent.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE)}")
                SilentUpdate.failed(ctx, build)
            }
        }
    }
}
