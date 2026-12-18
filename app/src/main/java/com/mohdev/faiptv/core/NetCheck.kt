package com.mohdev.faiptv.core

import android.content.Context
import android.net.ConnectivityManager
import android.net.LinkProperties
import android.net.Network
import android.net.NetworkCapabilities
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import com.mohdev.faiptv.R
import com.mohdev.faiptv.data.Account
import com.mohdev.faiptv.data.AccountType
import com.mohdev.faiptv.data.Net
import com.mohdev.faiptv.data.Repo
import com.mohdev.faiptv.data.Xtream
import com.mohdev.faiptv.data.XtreamParse
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import okhttp3.Request
import java.net.Inet4Address
import java.util.Locale
import java.util.concurrent.TimeUnit
import kotlin.math.abs
import kotlin.math.roundToInt

/**
 * Pure rules of the connection check, the same in the TV app (tizen/js/netcheck.js) and unit tested on both sides:
 * ping statistics, how good a ping is, Mbit/s, which quality a speed allows, and what most likely stops playback.
 */
object NetMath {
    data class Stats(val sent: Int, val ok: Int, val minMs: Long, val avgMs: Long, val jitterMs: Long) {
        val lossPct: Int get() = if (sent == 0) 0 else (sent - ok) * 100 / sent
    }

    /** [samples]: answer time in ms per request, null = no answer. Jitter = mean change between answers. */
    fun stats(samples: List<Long?>): Stats {
        val ok = samples.filterNotNull()
        if (ok.isEmpty()) return Stats(samples.size, 0, 0, 0, 0)
        val jitter = if (ok.size < 2) 0L else ok.zipWithNext { a, b -> abs(b - a) }.sum() / (ok.size - 1)
        return Stats(samples.size, ok.size, ok.min(), Math.round(ok.sum().toDouble() / ok.size), jitter)
    }

    /** ok | slow | bad | down */
    fun level(s: Stats): String = when {
        s.ok == 0 -> "down"
        s.lossPct >= 50 || s.avgMs >= 800 -> "bad"
        s.lossPct > 0 || s.avgMs >= 300 || s.jitterMs >= 150 -> "slow"
        else -> "ok"
    }

    fun mbps(bytes: Long, ms: Long): Double = if (ms <= 0) 0.0 else bytes * 8.0 / ms / 1000.0

    /** Which picture a download speed carries without stutter: 4k | fhd | hd | sd | low */
    fun verdict(mbps: Double): String = when {
        mbps >= 25 -> "4k"
        mbps >= 10 -> "fhd"
        mbps >= 5 -> "hd"
        mbps >= 2.5 -> "sd"
        else -> "low"
    }

    /**
     * What most likely stops playback, from the last checks ("" = level not known yet):
     * offline | no_internet | internet_slow | server_down | server_login | server_slow | "" (all fine).
     */
    fun cause(link: Boolean, internet: String, server: String, login: String = ""): String = when {
        !link -> "offline"
        internet == "down" -> "no_internet"
        server == "down" -> "server_down"
        login.isNotEmpty() -> "server_login"
        internet == "bad" || internet == "slow" -> "internet_slow"
        server == "bad" || server == "slow" -> "server_slow"
        else -> ""
    }

    /** "http://host:port/" of a url (the server of an M3U list), "" for anything else (playlist file). */
    fun origin(url: String): String {
        val m = Regex("^(https?://[^/?#]+)", RegexOption.IGNORE_CASE).find(url.trim()) ?: return ""
        return m.groupValues[1] + "/"
    }

    /** 1 decimal below 100, whole numbers above. */
    /**
     * Whole calendar months and days from [now] until [exp] (UTC, a month after Jan 31 is Feb 28/29), null when it is over.
     * Same rule as `NetCheck.M.left` on the TV.
     */
    fun left(now: Long, exp: Long): IntArray? {
        if (exp <= now) return null
        val utc = java.util.TimeZone.getTimeZone("UTC")
        fun plus(m: Int) = java.util.Calendar.getInstance(utc).apply { timeInMillis = now; add(java.util.Calendar.MONTH, m) }.timeInMillis
        var m = 0
        while (m < 1200 && plus(m + 1) <= exp) m++
        return intArrayOf(m, ((exp - plus(m)) / 86_400_000L).toInt())
    }

    fun fmt(v: Double): String = if (v >= 100) v.roundToInt().toString() else String.format(Locale.US, "%.1f", v)
}

/**
 * Connection check: network of the device (watched all the time), ping to the internet and to each server
 * (with the Xtream login state and connections in use), and speed tests to the internet and to a server.
 */
object NetCheck {
    data class Link(val connected: Boolean = true, val type: String = "", val ip: String = "")

    data class Server(
        val at: Long = 0,
        /** ok | slow | bad | down | file (playlist on the device) */
        val level: String = "",
        val stats: NetMath.Stats? = null,
        val connectMs: Long = 0,
        /** "" = login fine or not an Xtream server, else why it is refused (auth, status:Expired, http 404, format) */
        val login: String = "",
        val apiMs: Long = 0,
        val active: Int = -1,
        val max: Int = 0,
        /** from the Xtream login (also when it is refused): subscription state as the server says it */
        val status: String = "",
        val expires: Long = 0,
        val created: Long = 0,
        val trial: Boolean = false,
    )

    data class Speed(val running: Boolean = true, val mbps: Double = 0.0, val live: Boolean = false, val error: String = "", val at: Long = 0)

    var link by mutableStateOf(Link())
        private set
    /** level of the last internet check, "" = not checked (yet / since the network changed) */
    var internet by mutableStateOf("")
        private set
    var internetStats by mutableStateOf<NetMath.Stats?>(null)
        private set
    var internetConnectMs by mutableLongStateOf(0L)
        private set
    var internetAt by mutableLongStateOf(0L)
        private set
    /** per account id */
    val servers = mutableStateMapOf<String, Server>()
    /** "internet" or account id */
    val speeds = mutableStateMapOf<String, Speed>()
    /** the moment the network came back after a drop (short "restored" notice) */
    var restoredAt by mutableLongStateOf(0L)
        private set
    var checking by mutableStateOf(false)
        private set

    private val INTERNET = listOf("https://www.gstatic.com/generate_204", "https://cp.cloudflare.com/generate_204")
    private val SPEED = listOf("https://speed.cloudflare.com/__down?bytes=200000000", "https://proof.ovh.net/files/100Mb.dat")

    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    /** short timeouts, no redirects (any answer of the host counts), no hidden retries */
    private val pingClient by lazy {
        Net.client.newBuilder().connectTimeout(6, TimeUnit.SECONDS).readTimeout(6, TimeUnit.SECONDS).callTimeout(8, TimeUnit.SECONDS)
            .followRedirects(false).followSslRedirects(false).retryOnConnectionFailure(false).build()
    }
    private val speedClient by lazy { Net.streamClient.newBuilder().connectTimeout(10, TimeUnit.SECONDS).readTimeout(10, TimeUnit.SECONDS).build() }

    // ---------------------------------------------------------------- network of the device
    fun start(ctx: Context) {
        val cm = ctx.getSystemService(ConnectivityManager::class.java) ?: return
        link = readLink(cm)
        runCatching {
            cm.registerDefaultNetworkCallback(object : ConnectivityManager.NetworkCallback() {
                override fun onAvailable(network: Network) = changed(cm)
                override fun onLost(network: Network) = changed(cm)
                override fun onCapabilitiesChanged(network: Network, caps: NetworkCapabilities) = changed(cm)
                override fun onLinkPropertiesChanged(network: Network, lp: LinkProperties) = changed(cm)
            })
        }.onFailure { AppLog.w("net", "monitor: ${it.message}") }
    }

    private fun changed(cm: ConnectivityManager) {
        val was = link
        val now = readLink(cm)
        if (now == was) return
        link = now
        if (was.connected && !now.connected) { internet = ""; AppLog.i("net", "network lost") }
        if (!was.connected && now.connected) {
            restoredAt = System.currentTimeMillis()
            AppLog.i("net", "network back: ${now.type}")
            scope.launch { delay(1500); quick() }
        }
    }

    private fun readLink(cm: ConnectivityManager): Link = runCatching {
        val n = cm.activeNetwork ?: return Link(false, "none")
        val c = cm.getNetworkCapabilities(n) ?: return Link(false, "none")
        val type = when {
            c.hasTransport(NetworkCapabilities.TRANSPORT_ETHERNET) -> "ethernet"
            c.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) -> "wifi"
            c.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR) -> "cellular"
            else -> "other"
        }
        val ip = cm.getLinkProperties(n)?.linkAddresses?.map { it.address }
            ?.firstOrNull { it is Inet4Address && !it.isLoopbackAddress }?.hostAddress.orEmpty()
        Link(c.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET), type, ip)
    }.getOrDefault(Link())

    // ---------------------------------------------------------------- ping
    /** ms until the answer (any HTTP status: the host answered), null = no answer. The body is read so the connection stays open. */
    private fun timed(url: String, ua: String): Long? = runCatching {
        val t0 = System.nanoTime()
        val req = Request.Builder().url(url).header("User-Agent", Net.userAgent(ua)).header("Cache-Control", "no-cache").build()
        pingClient.newCall(req).execute().use { r ->
            val ms = (System.nanoTime() - t0) / 1_000_000
            r.body?.let { b -> val len = b.contentLength(); if (len in 1..262_144) b.source().skip(len) }
            ms
        }
    }.getOrNull()

    /** First request = DNS + connection (+ TLS), then [n] timed requests on the open connection. */
    private suspend fun ping(url: String, n: Int, ua: String = ""): Pair<Long, NetMath.Stats> = withContext(Dispatchers.IO) {
        val first = timed(url, ua)
        val samples = ArrayList<Long?>()
        for (i in 0 until n) {
            // nothing answers at all: do not wait for every timeout
            if (first == null && i >= 1 && samples.all { it == null }) { samples += null; continue }
            samples += timed(url, ua)
            delay(150)
        }
        (first ?: 0L) to NetMath.stats(samples)
    }

    suspend fun checkInternet(n: Int = 5) {
        var best: Pair<Long, NetMath.Stats>? = null
        for (u in INTERNET) {
            val r = ping(u, n)
            if (best == null || r.second.ok > best.second.ok) best = r
            if (r.second.ok == r.second.sent) break
        }
        best ?: return
        internetConnectMs = best.first
        internetStats = best.second
        internet = NetMath.level(best.second)
        internetAt = System.currentTimeMillis()
    }

    /** Ping of the server's host, and for Xtream the login (state of the subscription, connections in use). */
    suspend fun checkServer(a: Account, n: Int = 5): Server = withContext(Dispatchers.IO) {
        val base = if (a.type == AccountType.XTREAM) a.server.trimEnd('/') + "/" else NetMath.origin(a.m3uUrl)
        if (base.isBlank()) return@withContext Server(at = System.currentTimeMillis(), level = "file").also { servers[a.id] = it }
        var login = ""
        var apiMs = 0L
        var active = -1
        var max = 0
        var info0: XtreamParse.LoginInfo? = null
        if (a.type == AccountType.XTREAM) {
            runCatching {
                val t0 = System.nanoTime()
                val req = Request.Builder().url(Xtream.loginUrl(a)).header("User-Agent", Net.userAgent(a.userAgent)).build()
                pingClient.newBuilder().followRedirects(true).followSslRedirects(true).callTimeout(15, TimeUnit.SECONDS).build()
                    .newCall(req).execute().use { r ->
                        apiMs = (System.nanoTime() - t0) / 1_000_000
                        when {
                            r.code == 401 || r.code == 403 -> login = "auth"
                            !r.isSuccessful -> login = "http ${r.code}"
                            else -> {
                                val info = runCatching { XtreamParse.login(r.body!!.string()) }.getOrNull()
                                info0 = info
                                when {
                                    info == null -> login = "format"
                                    !info.auth -> login = "auth"
                                    info.status.isNotEmpty() && !info.status.equals("Active", true) -> login = "status:${info.status}"
                                    else -> { active = info.activeConnections; max = info.maxConnections }
                                }
                            }
                        }
                    }
            }
        }
        val (connectMs, st) = ping(base, n, a.userAgent)
        val i = info0
        val s = Server(
            System.currentTimeMillis(), NetMath.level(st), st, connectMs, login, apiMs, active, max,
            status = i?.status.orEmpty(), expires = i?.expires ?: 0, created = i?.created ?: 0, trial = i?.trial == true,
        )
        servers[a.id] = s
        if (s.level == "down" || login.isNotEmpty()) AppLog.w("net", "server ${a.name}: ${s.level} ${login.ifEmpty { "" }}")
        s
    }

    /** Full check: internet, then every server at the same time. */
    suspend fun checkAll(accounts: List<Account>) {
        if (checking) return
        checking = true
        try {
            checkInternet(5)
            coroutineScope { accounts.map { a -> async { runCatching { checkServer(a, 5) } } }.awaitAll() }
        } finally { checking = false }
    }

    /** Short check of the internet and the active server; returns the likely cause of a problem ("" = none). */
    suspend fun quick(): String {
        if (!link.connected) return "offline"
        checkInternet(3)
        val a = Prefs.active
        val sv = if (a != null && internet != "down") runCatching { checkServer(a, 3) }.getOrNull() else null
        return NetMath.cause(link.connected, internet, sv?.level.orEmpty(), sv?.login.orEmpty())
    }

    private var quickJob: Job? = null
    fun quickAsync() {
        if (quickJob?.isActive == true) return
        quickJob = scope.launch { runCatching { quick() } }
    }

    /** Cause of a problem with the active server right now, from the last checks. */
    fun currentCause(): String {
        val sv = Prefs.active?.let { servers[it.id] }
        return NetMath.cause(link.connected, internet, sv?.level.orEmpty(), sv?.login.orEmpty())
    }

    fun causeText(ctx: Context, cause: String): String {
        val a = Prefs.active
        val name = a?.name.orEmpty()
        return when (cause) {
            "offline" -> ctx.getString(R.string.net_offline)
            "no_internet" -> ctx.getString(R.string.net_no_internet)
            "internet_slow" -> ctx.getString(R.string.net_internet_slow)
            "server_down" -> ctx.getString(R.string.net_server_down, name)
            "server_slow" -> ctx.getString(R.string.net_server_slow, name)
            "server_login" -> ctx.getString(R.string.net_server_login, name, servers[a?.id]?.login.orEmpty().removePrefix("status:"))
            else -> ""
        }
    }

    // ---------------------------------------------------------------- speed
    /** Downloads [url] for up to [maxMs] and reports Mbit/s while it runs. */
    private suspend fun download(url: String, ua: String, maxMs: Long, onProgress: (Double) -> Unit): Double = withContext(Dispatchers.IO) {
        val req = Request.Builder().url(url).header("User-Agent", Net.userAgent(ua)).header("Cache-Control", "no-cache").build()
        speedClient.newCall(req).execute().use { r ->
            if (!r.isSuccessful) throw Net.HttpError(r.code)
            val src = r.body!!.byteStream()
            val buf = ByteArray(64 * 1024)
            val t0 = System.nanoTime()
            var total = 0L
            var lastUi = 0L
            while (isActive) {
                val got = src.read(buf)
                if (got < 0) break
                total += got
                val ms = (System.nanoTime() - t0) / 1_000_000
                if (ms - lastUi >= 300) { lastUi = ms; onProgress(NetMath.mbps(total, ms)) }
                if (ms >= maxMs) break
            }
            if (total < 64 * 1024) throw java.io.IOException("too little data")
            NetMath.mbps(total, maxOf(1L, (System.nanoTime() - t0) / 1_000_000))
        }
    }

    private fun errText(e: Throwable) = when (e) {
        is Net.HttpError -> "HTTP ${e.code}"
        is java.net.UnknownHostException -> "DNS"
        is java.net.SocketTimeoutException -> "timeout"
        else -> e.message?.take(60) ?: e.javaClass.simpleName
    }

    fun speedInternet() {
        if (speeds["internet"]?.running == true) return
        speeds["internet"] = Speed()
        scope.launch {
            var err: Throwable? = null
            for (u in SPEED) {
                val r = runCatching { download(u, "", 10_000) { v -> speeds["internet"] = Speed(mbps = v) } }
                if (r.isSuccess) { speeds["internet"] = Speed(false, r.getOrThrow(), at = System.currentTimeMillis()); AppLog.i("net", "internet ${NetMath.fmt(r.getOrThrow())} Mbit/s"); return@launch }
                err = r.exceptionOrNull()
            }
            speeds["internet"] = Speed(false, error = errText(err ?: Exception("?")), at = System.currentTimeMillis())
        }
    }

    /** A film of the server (a file: full speed), otherwise a live channel (limited by its bitrate). Null = list not loaded. */
    private fun speedTargets(a: Account): List<Pair<String, Boolean>> {
        val lib = Repo.lib?.raw?.takeIf { it.accountId == a.id } ?: Repo.cached(a) ?: return emptyList()
        val out = ArrayList<Pair<String, Boolean>>()
        lib.movies.firstOrNull { a.type == AccountType.XTREAM || it.url.startsWith("http") }?.let { out += Repo.playMovie(a, it).url to false }
        val recent = Prefs.data.pdata.values.flatMap { it.recentLive[a.id].orEmpty() }
        val byId = lib.live.associateBy { it.id }
        val ch = recent.firstNotNullOfOrNull { byId[it] } ?: lib.live.firstOrNull()
        if (ch != null) out += Repo.playLive(a, ch).url to true
        return out
    }

    fun speedServer(ctx: Context, a: Account) {
        if (speeds[a.id]?.running == true) return
        speeds[a.id] = Speed()
        scope.launch {
            val targets = speedTargets(a)
            if (targets.isEmpty()) { speeds[a.id] = Speed(false, error = ctx.getString(R.string.net_speed_nothing), at = System.currentTimeMillis()); return@launch }
            var err: Throwable? = null
            for ((url, live) in targets) {
                val r = runCatching { download(url, a.userAgent, 10_000) { v -> speeds[a.id] = Speed(mbps = v, live = live) } }
                if (r.isSuccess) {
                    speeds[a.id] = Speed(false, r.getOrThrow(), live, at = System.currentTimeMillis())
                    AppLog.i("net", "server ${a.name} ${NetMath.fmt(r.getOrThrow())} Mbit/s${if (live) " (live)" else ""}")
                    return@launch
                }
                err = r.exceptionOrNull()
            }
            speeds[a.id] = Speed(false, error = errText(err ?: Exception("?")), at = System.currentTimeMillis())
        }
    }
}
