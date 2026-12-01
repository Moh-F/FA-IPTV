package com.mohdev.faiptv.record

import android.app.AlarmManager
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Build
import androidx.core.app.NotificationCompat
import com.mohdev.faiptv.MainActivity
import com.mohdev.faiptv.R
import com.mohdev.faiptv.core.AppLog
import com.mohdev.faiptv.core.Prefs
import com.mohdev.faiptv.data.Broken
import com.mohdev.faiptv.data.Usage
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch
import kotlinx.coroutines.withTimeoutOrNull
import java.util.Calendar

/**
 * Once a night (about 04:00, inexact so the system can bundle it): check favourite channels,
 * warn before a subscription ends. Also run shortly after the app opens when the last run is over a day old.
 */
object Nightly {
    private const val CHANNEL = "subscription"
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)

    fun schedule(ctx: Context) {
        val am = ctx.getSystemService(AlarmManager::class.java) ?: return
        val pi = PendingIntent.getBroadcast(ctx, 4040, Intent(ctx, NightlyReceiver::class.java), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        val c = Calendar.getInstance().apply {
            set(Calendar.HOUR_OF_DAY, 4); set(Calendar.MINUTE, 0); set(Calendar.SECOND, 0)
            if (timeInMillis < System.currentTimeMillis()) add(Calendar.DAY_OF_YEAR, 1)
        }
        runCatching { am.setInexactRepeating(AlarmManager.RTC_WAKEUP, c.timeInMillis, AlarmManager.INTERVAL_DAY, pi) }
    }

    fun runNow(ctx: Context, onDone: () -> Unit = {}) = scope.launch {
        runCatching { warnSubscriptions(ctx) }.onFailure { AppLog.w("nightly", "warn: ${it.message}") }
        if (Prefs.s.brokenMode != "off") runCatching { withTimeoutOrNull(20 * 60_000L) { Broken.run(ctx) } }.onFailure { AppLog.w("nightly", "check: ${it.message}") }
        Usage.save()
        runCatching { com.mohdev.faiptv.core.SilentUpdate.runNightly(ctx) }.onFailure { AppLog.w("nightly", "update: ${it.message}") }
        onDone()
    }

    /** Notification N days before the end of a subscription (once per end date). */
    fun warnSubscriptions(ctx: Context) {
        val days = Prefs.s.subWarnDays
        if (days <= 0) return
        val now = System.currentTimeMillis()
        Prefs.data.accounts.filter { it.expires > now && it.expires - now <= days * 86_400_000L }.forEach { a ->
            if (Usage.d.accounts[a.id]?.warnedFor == a.expires) return@forEach
            val left = ((a.expires - now) / 86_400_000L).toInt()
            notify(ctx, a.id.hashCode(), ctx.getString(R.string.sub_warn_title, a.name), ctx.getString(R.string.sub_warn_text, left))
            Usage.warned(a.id, a.expires)
        }
    }

    private fun notify(ctx: Context, id: Int, title: String, text: String) {
        val nm = ctx.getSystemService(NotificationManager::class.java) ?: return
        if (Build.VERSION.SDK_INT >= 26 && nm.getNotificationChannel(CHANNEL) == null) {
            nm.createNotificationChannel(NotificationChannel(CHANNEL, ctx.getString(R.string.sub_channel), NotificationManager.IMPORTANCE_DEFAULT))
        }
        val open = PendingIntent.getActivity(ctx, id, Intent(ctx, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        val n = NotificationCompat.Builder(ctx, CHANNEL).setSmallIcon(android.R.drawable.stat_sys_warning)
            .setContentTitle(title).setContentText(text).setAutoCancel(true).setContentIntent(open).build()
        runCatching { nm.notify(id, n) }
    }
}

class NightlyReceiver : BroadcastReceiver() {
    override fun onReceive(ctx: Context, intent: Intent) {
        // the work runs in the app process; the broadcast itself returns at once (no time limit problems)
        Nightly.runNow(ctx.applicationContext)
    }
}
