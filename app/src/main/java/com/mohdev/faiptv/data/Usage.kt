package com.mohdev.faiptv.data

import android.content.Context
import android.net.TrafficStats
import android.os.Process
import com.mohdev.faiptv.core.AppLog
import kotlinx.serialization.Serializable
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import java.io.File

/** Watch time of one item for one profile on one server. */
@Serializable
data class WatchItem(val profile: String, val account: String, val key: String, val name: String, val kind: Kind, val ms: Long = 0, val plays: Int = 0, val last: Long = 0)

@Serializable
data class AccountUsage(
    val logins: Int = 0, val lastLogin: Long = 0, val loginErrors: Int = 0,
    val rx: Long = 0, val tx: Long = 0,
    val live: Int = 0, val movies: Int = 0, val series: Int = 0, val liveCats: Int = 0, val movieCats: Int = 0, val seriesCats: Int = 0,
    val countedAt: Long = 0, val refreshes: Int = 0,
)

@Serializable
data class UsageData(
    val since: Long = 0,
    val appStarts: Int = 0,
    val rx: Long = 0,
    val tx: Long = 0,
    val accounts: Map<String, AccountUsage> = emptyMap(),
    val watch: List<WatchItem> = emptyList(),
    val errors: Int = 0,
)

/** Device statistics: counts, watch hours (per channel / profile / server), data volume, logins. Kept on this device. */
object Usage {
    private val json = Json { ignoreUnknownKeys = true; encodeDefaults = true }
    private lateinit var file: File
    @Volatile var d = UsageData()
        private set
    private var lastRx = -1L
    private var lastTx = -1L
    private var dirty = false

    fun init(ctx: Context) {
        file = File(ctx.filesDir, "usage.json")
        d = runCatching { json.decodeFromString<UsageData>(file.readText()) }.getOrElse { UsageData(since = System.currentTimeMillis()) }
        if (d.since == 0L) d = d.copy(since = System.currentTimeMillis())
        d = d.copy(appStarts = d.appStarts + 1)
        val uid = Process.myUid()
        lastRx = TrafficStats.getUidRxBytes(uid); lastTx = TrafficStats.getUidTxBytes(uid)
        save()
    }

    @Synchronized private fun edit(f: (UsageData) -> UsageData) { d = f(d); dirty = true }
    private fun acc(id: String, f: (AccountUsage) -> AccountUsage) = edit { it.copy(accounts = it.accounts + (id to f(it.accounts[id] ?: AccountUsage()))) }

    fun login(accountId: String, ok: Boolean) = acc(accountId) { if (ok) it.copy(logins = it.logins + 1, lastLogin = System.currentTimeMillis()) else it.copy(loginErrors = it.loginErrors + 1) }

    fun counts(l: Library, refresh: Boolean = true) = acc(l.accountId) {
        it.copy(live = l.live.size, movies = l.movies.size, series = l.series.size, liveCats = l.liveCats.size, movieCats = l.movieCats.size,
            seriesCats = l.seriesCats.size, countedAt = System.currentTimeMillis(), refreshes = it.refreshes + (if (refresh) 1 else 0))
    }

    fun watch(profile: String, account: String, r: PlayRequest, ms: Long, started: Boolean) {
        if (ms <= 0 && !started) return
        edit { u ->
            val key = r.seriesId?.let { "series:$it" } ?: r.key
            val i = u.watch.indexOfFirst { it.profile == profile && it.account == account && it.key == key }
            val name = if (r.seriesId != null) r.title.substringBefore(" · ").substringBefore(" - S") else r.title
            val old = if (i >= 0) u.watch[i] else WatchItem(profile, account, key, name, r.kind)
            val n = old.copy(ms = old.ms + ms, plays = old.plays + (if (started) 1 else 0), last = System.currentTimeMillis(), name = name.ifBlank { old.name })
            var list = if (i >= 0) u.watch.toMutableList().also { it[i] = n } else u.watch + n
            if (list.size > 4000) list = list.sortedByDescending { it.last }.take(3000)
            u.copy(watch = list)
        }
    }

    fun error() = edit { it.copy(errors = it.errors + 1) }

    /** App traffic since the last call, given to the active server. Called every 30 s. */
    fun sample(activeAccount: String?) {
        val uid = Process.myUid()
        val rx = TrafficStats.getUidRxBytes(uid); val tx = TrafficStats.getUidTxBytes(uid)
        if (rx < 0 || lastRx < 0) { lastRx = rx; lastTx = tx; return }
        val dr = (rx - lastRx).coerceAtLeast(0); val dt = (tx - lastTx).coerceAtLeast(0)
        lastRx = rx; lastTx = tx
        if (dr == 0L && dt == 0L) return
        edit { it.copy(rx = it.rx + dr, tx = it.tx + dt) }
        if (activeAccount != null) acc(activeAccount) { it.copy(rx = it.rx + dr, tx = it.tx + dt) }
        save()
    }

    fun reset() { d = UsageData(since = System.currentTimeMillis()); dirty = true; save() }

    @Synchronized fun save() {
        if (!dirty && file.exists()) return
        runCatching { file.writeText(json.encodeToString(d)); dirty = false }.onFailure { AppLog.w("usage", "save failed") }
    }
}
