package com.mohdev.faiptv.core

import android.content.Context
import android.net.nsd.NsdManager
import android.net.nsd.NsdServiceInfo
import android.os.Build
import android.util.Base64
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import com.mohdev.faiptv.data.Net
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONObject

data class Peer(val name: String, val host: String, val port: Int)

/**
 * Keeps profiles, favourites lists, order/names, history, resume points, accounts and the shared settings the same
 * on all devices of one sync code (like an account, without e-mail or password):
 * - cloud (default): the app's own server keeps the encrypted document + one saved state per day (Cloud.kt)
 * - home network: devices find each other (mDNS) and exchange the encrypted document directly
 * - GitHub (optional): the encrypted document is stored in a private repository of the user
 * Everything is end-to-end encrypted with the sync code; merging is last-writer-wins per item (SyncMerge), so
 * nothing of either side is lost.
 */
object Sync {
    private const val TYPE = "_faiptv._tcp."
    private const val GH_PATH = "fa-iptv-sync.bin"
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private val mutex = Mutex()
    private lateinit var app: Context
    private var nsd: NsdManager? = null
    private var regListener: NsdManager.RegistrationListener? = null
    private var discListener: NsdManager.DiscoveryListener? = null
    private var debounce: Job? = null
    private var myServiceName = ""
    private var started = false
    private var lastGitHub = 0L

    val peers = mutableStateListOf<Peer>()
    var status by mutableStateOf("")
        private set
    var lastSync by mutableLongStateOf(0L)
        private set
    var running by mutableStateOf(false)
        private set

    val enabled get() = Prefs.s.syncPass.length >= 8
    /** remote switch "cloudSync" in the dashboard can pause it for everybody */
    val cloudOn get() = enabled && Prefs.s.syncCloud && Cloud.available && Telemetry.flag("cloudSync")

    fun init(ctx: Context) {
        app = ctx.applicationContext
        Prefs.onChange = { schedule() }
        // every installation gets its own sync code right away: the cloud copy exists from the first server on
        if (Prefs.s.syncPass.isBlank() && Cloud.available) Prefs.update { it.copy(syncPass = Cloud.newCode()) }
    }

    /** The app came back to the front: fetch what the other devices changed meanwhile. */
    fun onForeground() {
        if (!started || !cloudOn) return
        scope.launch { delay(1500); syncNow() }
    }

    fun localDoc() = Prefs.data.let { SyncDoc(1, it.accounts, it.profiles, it.pdata, it.tomb, System.currentTimeMillis(), Prefs.sharedSettingsJson(), it.settingsAt) }

    /** What we bring into a merge: nothing when this is a fresh install (the cloud copy is restored as it is). */
    private fun mine(): SyncDoc = if (Prefs.pristine) SyncDoc(at = System.currentTimeMillis()) else localDoc()

    private suspend fun apply(merged: SyncDoc) = withContext(Dispatchers.Main) {
        val fresh = Prefs.pristine && merged.accounts.isNotEmpty()
        Prefs.applySynced(merged.accounts, merged.profiles, merged.pdata, merged.tomb)
        if (merged.settings.isNotBlank() && merged.settingsAt > Prefs.data.settingsAt) Prefs.applySharedSettings(merged.settings, merged.settingsAt)
        else Prefs.rememberRemoteSettings(merged.settings)
        if (fresh) {
            AppLog.i("sync", "restored from the cloud: ${merged.accounts.size} servers, ${merged.profiles.size} profiles")
            if (Prefs.profiles.size > 1) com.mohdev.faiptv.ui.Nav.pickProfile = true
        }
    }

    /** One saved state: a day in the cloud (sha = "yyyy-MM-dd"), or a GitHub commit (every upload is one). */
    data class Backup(val sha: String, val at: Long, val cloud: Boolean = false)

    /** Saved states of the last weeks from the cloud and GitHub, newest first. One failing source does not hide the other. */
    suspend fun backups(): List<Backup> = withContext(Dispatchers.IO) {
        val gh = Prefs.s.ghRepo.isNotBlank() && Prefs.s.ghToken.isNotBlank()
        var fail: Throwable? = null
        val cloud = if (cloudOn) runCatching { Cloud.days(Cloud.vaultId(Prefs.s.syncPass)).map { (d, at) -> Backup(d, at, cloud = true) } }.getOrElse { fail = it; emptyList() } else emptyList()
        val git = if (gh) runCatching { githubBackups() }.getOrElse { fail = it; emptyList() } else emptyList()
        if (cloud.isEmpty() && git.isEmpty()) fail?.let { throw it }
        (cloud + git).sortedByDescending { it.at }
    }

    private fun githubBackups(): List<Backup> {
        val url = "https://api.github.com/repos/${repoName()}/commits?path=$GH_PATH&per_page=100"
        return Net.client.newCall(ghUrl(url).get().build()).execute().use { r ->
            if (!r.isSuccessful) throw IllegalStateException(if (r.code == 404 || r.code == 403) diagnose() else "HTTP ${r.code}")
            val arr = org.json.JSONArray(r.body!!.string())
            val fmt = java.text.SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss'Z'", java.util.Locale.US).apply { timeZone = java.util.TimeZone.getTimeZone("UTC") }
            val all = (0 until arr.length()).mapNotNull { i ->
                val o = arr.getJSONObject(i)
                val d = o.optJSONObject("commit")?.optJSONObject("committer")?.optString("date") ?: return@mapNotNull null
                runCatching { Backup(o.getString("sha"), fmt.parse(d)!!.time) }.getOrNull()
            }
            val day = java.text.SimpleDateFormat("yyyyMMdd", java.util.Locale.US)
            return all.sortedByDescending { it.at }.distinctBy { day.format(java.util.Date(it.at)) }
        }
    }

    /**
     * Back to a saved state: servers, profiles, lists and settings of that day replace the current ones
     * (stamped as newest so the other devices take them over too). Returns an error text or null.
     */
    suspend fun restoreBackup(b: Backup): String? = withContext(Dispatchers.IO) {
        runCatching {
            val old = if (b.cloud) SyncCrypto.open(Base64.decode(Cloud.day(Cloud.vaultId(Prefs.s.syncPass), b.sha), Base64.DEFAULT), Prefs.s.syncPass)
            else Net.client.newCall(gh("$GH_PATH?ref=${b.sha}").get().build()).execute().use { r ->
                if (!r.isSuccessful) throw IllegalStateException("HTTP ${r.code}")
                val o = JSONObject(r.body!!.string())
                SyncCrypto.open(Base64.decode(o.getString("content").replace("\n", ""), Base64.DEFAULT), Prefs.s.syncPass)
            }
            val now = System.currentTimeMillis()
            val cur = localDoc()
            val tomb = HashMap(cur.tomb)
            cur.accounts.filter { a -> old.accounts.none { it.id == a.id } }.forEach { tomb["acc:${it.id}"] = now }
            cur.profiles.filter { p -> old.profiles.none { it.id == p.id } }.forEach { tomb["prof:${it.id}"] = now }
            cur.pdata.values.flatMap { it.favLists }.filter { l -> old.pdata.values.none { pd -> pd.favLists.any { it.id == l.id } } }.forEach { tomb["fav:${it.id}"] = now }
            val doc = old.copy(
                accounts = old.accounts.map { it.copy(updated = now) },
                profiles = old.profiles.map { it.copy(updated = now) },
                pdata = old.pdata.mapValues { (_, pd) -> pd.copy(updated = now, favLists = pd.favLists.map { it.copy(updated = now) }) },
                tomb = tomb, at = now, settingsAt = if (old.settings.isNotBlank()) now else 0,
            )
            withContext(Dispatchers.Main) {
                Prefs.applySynced(doc.accounts, doc.profiles, doc.pdata, doc.tomb)
                if (doc.settings.isNotBlank()) Prefs.applySharedSettings(doc.settings, now)
            }
            AppLog.i("sync", "restored the state of ${java.util.Date(b.at)}")
            lastGitHub = 0
            syncNow(manual = true)
            null
        }.getOrElse { why(it) }
    }

    /** New device / reinstalled: "repo|token|pass phrase" from the restore key or typed in. */
    suspend fun restore(repo: String, token: String, pass: String): String? {
        Prefs.update { it.copy(ghRepo = repoName(repo), ghToken = token.trim(), syncPass = pass.trim()) }
        if (!enabled) return "pass phrase: min. 8"
        val ok = syncNow(manual = true)
        start()
        return if (ok) null else status.ifBlank { "?" }
    }

    /**
     * This device takes a sync code (typed, from the phone, or sent by another device). The data of both sides is
     * merged, nothing is lost. Returns an error text or null.
     */
    suspend fun link(code: String): String? {
        val c = Cloud.normCode(code)
        if (c.length < 8) return "✗"
        Prefs.update { it.copy(syncPass = c, syncCloud = true) }
        val ok = syncNow(manual = true)
        start()
        return if (ok) null else status.ifBlank { "?" }
    }

    /** The old device: send our sync code to the new device that shows [linkCode]. Returns an error text or null. */
    suspend fun sendLink(linkCode: String): String? = withContext(Dispatchers.IO) {
        val c = Cloud.normLink(linkCode)
        if (c.isBlank() || !enabled) return@withContext "✗"
        if (cloudOn) syncNow(manual = true)   // the newest state is in the cloud before the new device reads it
        val ids = Cloud.linkIds(c)
        val msg = JSONObject().put("t", "sync").put("code", Prefs.s.syncPass).toString()
        runCatching { Cloud.relayPut(ids.id, Cloud.seal(msg, ids.key)) }.fold({ if (it in 200..299) null else "HTTP $it" }, { why(it) })
    }

    /**
     * "Add to online management": a short temporary code (8 characters, 15 minutes, read once) under which this
     * device leaves its sync code for the online page /m, encrypted with a key from that code. Returns the code or null.
     */
    suspend fun offerManage(): String? = withContext(Dispatchers.IO) {
        if (!enabled || !Cloud.available) return@withContext null
        if (cloudOn) syncNow(manual = true)   // the page reads the newest state
        repeat(3) {
            val code = Cloud.newLinkCode()
            val ids = Cloud.linkIds(code)
            val msg = JSONObject().put("t", "manage").put("code", Prefs.s.syncPass).put("dev", Cloud.publicId)
                .put("name", android.os.Build.MODEL.take(40)).toString()
            val st = runCatching { Cloud.relayPut(ids.id, Cloud.seal(msg, ids.key)) }.getOrElse { AppLog.w("sync", "offer: ${why(it)}"); return@withContext null }
            if (st in 200..299) return@withContext code
        }
        null
    }

    /**
     * A new random sync code for this device (upgrade from an own pass phrase, or after the code got known). This
     * device's data goes into the new place right away; the other devices join it with "Link a new device".
     */
    suspend fun newCode(): String? {
        val old = Prefs.s.syncPass
        // upgrade from an own pass phrase: every device on that phrase moves to the same new code
        val upgrade = old.isNotBlank() && !Cloud.isSyncCode(old) && Cloud.available
        if (upgrade) {
            Prefs.update { it.copy(syncCloud = true) }
            syncNow(manual = true)   // takes over the code that another device already chose (syncCloud follows "moved")
            if (Cloud.isSyncCode(Prefs.s.syncPass)) { start(); return null }
        }
        val code = Cloud.newCode()
        if (upgrade) {
            // the old vault points to the new code; only who knows the old phrase can read it. Not on "change code":
            // that is used after the code got known, so the old vault must not tell the new one.
            val marked = runCatching { withContext(Dispatchers.IO) { mutex.withLock { markMoved(old, code) } } }
                .onFailure { AppLog.w("sync", "upgrade mark: ${why(it)}") }.isSuccess
            if (!marked) return status.ifBlank { "☁ ?" }
        }
        prevPass = old
        Prefs.update { it.copy(syncPass = code, syncCloud = true) }
        val ok = syncNow(manual = true)
        start()
        return if (ok) null else status.ifBlank { "?" }
    }

    fun restoreKey(): String = Base64.encodeToString("${Prefs.s.ghRepo}\n${Prefs.s.ghToken}\n${Prefs.s.syncPass}".toByteArray(), Base64.NO_WRAP or Base64.URL_SAFE)

    fun parseKey(key: String): Triple<String, String, String>? = runCatching {
        val p = String(Base64.decode(key.trim(), Base64.URL_SAFE or Base64.NO_WRAP)).split("\n")
        if (p.size == 3 && p[0].contains("/")) Triple(p[0], p[1], p[2]) else null
    }.getOrNull()

    /** Called on the server side (LanServer) for POST /api/sync. Returns the encrypted merged document. */
    fun handleIncoming(keyId: String?, body: ByteArray): ByteArray? {
        if (!enabled || !Prefs.s.syncLan) return null
        val pass = Prefs.s.syncPass
        if (keyId != SyncCrypto.keyId(pass)) return null
        val remote = runCatching { SyncCrypto.open(body, pass) }.getOrNull() ?: return null
        val merged = SyncMerge.merge(mine(), remote)
        kotlinx.coroutines.runBlocking { apply(merged) }
        AppLog.i("sync", "merged from a device in the home network")
        lastSync = System.currentTimeMillis()
        return SyncCrypto.seal(merged, pass)
    }

    /** Debounced sync after local changes. */
    fun schedule() {
        if (!enabled) return
        debounce?.cancel()
        debounce = scope.launch { delay(15_000); syncNow() }
    }

    fun start() {
        if (!enabled || started) return
        started = true
        if (Prefs.s.syncLan) startLan()
        scope.launch {
            delay(3000)
            syncNow()
            // other devices' changes: every 3 minutes with the cloud (one small request), otherwise every 20
            while (true) { delay(if (cloudOn) 3 * 60_000L else 20 * 60_000L); syncNow() }
        }
    }

    /** Network work always on the IO threads (was called from the UI → NetworkOnMainThreadException). */
    suspend fun syncNow(manual: Boolean = false): Boolean = withContext(Dispatchers.IO) { syncLocked(manual) }

    private fun why(e: Throwable) = e.message?.takeIf { it.isNotBlank() } ?: e.javaClass.simpleName

    private suspend fun syncLocked(manual: Boolean): Boolean = mutex.withLock {
        if (!enabled) return false
        running = true
        var ok = false
        val errs = ArrayList<String>()
        try {
            val pass = Prefs.s.syncPass
            if (Prefs.s.syncLan) {
                for (p in peers.toList()) {
                    runCatching { syncPeer(p, pass) }.onSuccess { ok = true }
                        .onFailure { AppLog.w("sync", "peer ${p.name}: ${why(it)}") }
                }
            }
            if (cloudOn) {
                runCatching { syncCloud(pass) }.onSuccess { ok = true }
                    .onFailure { AppLog.w("sync", "cloud: ${why(it)}"); errs += "☁ ${why(it)}" }
            }
            // GitHub: at most every 10 minutes (each change is a commit), always when asked
            val ghDue = manual || System.currentTimeMillis() - lastGitHub > 10 * 60_000L
            if (ghDue && Prefs.s.ghRepo.isNotBlank() && Prefs.s.ghToken.isNotBlank()) {
                lastGitHub = System.currentTimeMillis()
                runCatching { syncGitHub(pass) }.onSuccess { ok = true }
                    .onFailure { AppLog.w("sync", "github: ${why(it)}"); errs += "GitHub: ${why(it)}" }
            }
            if (ok) lastSync = System.currentTimeMillis()
            status = errs.joinToString(" · ")
        } finally {
            running = false
        }
        ok
    }

    /** Read, merge, write back only when something changed; another device in between = read and merge again. */
    /** Old pass phrase of this session (after an upgrade): GitHub's file is still sealed with it until written again. */
    @Volatile private var prevPass = ""

    private fun markMoved(old: String, code: String) {
        val id = Cloud.vaultId(old)
        repeat(4) {
            val v = Cloud.vaultGet(id)
            val remote = v?.data?.takeIf { it.isNotBlank() }?.let { SyncCrypto.open(Base64.decode(it, Base64.DEFAULT), old) }
            val doc = (remote?.let { SyncMerge.merge(mine(), it) } ?: localDoc()).copy(moved = code)
            if (Cloud.vaultPut(id, v?.rev ?: 0, Base64.encodeToString(SyncCrypto.seal(doc, old), Base64.NO_WRAP))) return
        }
        throw IllegalStateException("busy, try again")
    }

    /** Another device upgraded this pass phrase to a sync code: take it over (only from an own pass phrase). */
    private suspend fun followMoved(pass: String, remote: SyncDoc?): Boolean {
        val code = remote?.moved?.let { Cloud.normCode(it) } ?: return false
        if (!Cloud.isSyncCode(code) || Cloud.isSyncCode(pass) || Prefs.s.syncPass != pass) return false
        apply(SyncMerge.merge(mine(), remote!!))
        prevPass = pass
        Prefs.update { it.copy(syncPass = code) }
        AppLog.i("sync", "pass phrase upgraded on another device: following")
        return true
    }

    private suspend fun syncCloud(pass: String) {
        val id = Cloud.vaultId(pass)
        repeat(4) {
            val v = Cloud.vaultGet(id)
            val remote = v?.data?.takeIf { it.isNotBlank() }?.let { SyncCrypto.open(Base64.decode(it, Base64.DEFAULT), pass) }
            if (followMoved(pass, remote)) return syncCloud(Prefs.s.syncPass)
            if (remote == null && Prefs.pristine) return   // nothing of the user yet: nothing to keep
            val merged = remote?.let { SyncMerge.merge(mine(), it) } ?: localDoc()
            apply(merged)
            if (remote != null && same(remote, merged)) return
            if (Cloud.vaultPut(id, v?.rev ?: 0, Base64.encodeToString(SyncCrypto.seal(merged, pass), Base64.NO_WRAP))) {
                AppLog.i("sync", "cloud updated")
                return
            }
        }
        throw IllegalStateException("busy, try again")
    }

    private suspend fun syncPeer(p: Peer, pass: String) {
        val body = SyncCrypto.seal(localDoc(), pass)
        val req = Request.Builder().url("http://${p.host}:${p.port}/api/sync")
            .header("X-Sync-Key", SyncCrypto.keyId(pass))
            .post(body.toRequestBody("application/octet-stream".toMediaType())).build()
        Net.client.newCall(req).execute().use { r ->
            if (!r.isSuccessful) throw Net.HttpError(r.code)
            val merged = SyncCrypto.open(r.body!!.bytes(), pass)
            apply(SyncMerge.merge(mine(), merged))
        }
        AppLog.i("sync", "synced with ${p.name}")
    }

    // ------------------------------------------------------------------ GitHub (private repo of the user)
    /** "owner/name" also from a pasted link like https://github.com/owner/name.git */
    fun repoName(raw: String = Prefs.s.ghRepo): String = raw.trim()
        .removePrefix("https://").removePrefix("http://").removePrefix("www.").removePrefix("github.com/")
        .removeSuffix("/").removeSuffix(".git").split("/").filter { it.isNotBlank() }.take(2).joinToString("/")

    private fun gh(path: String) = ghUrl("https://api.github.com/repos/${repoName()}/contents/$path")
    private fun ghUrl(url: String) = Request.Builder().url(url)
        .header("Authorization", "Bearer ${Prefs.s.ghToken.trim()}")
        .header("Accept", "application/vnd.github+json")
        .header("X-GitHub-Api-Version", "2022-11-28")

    private suspend fun syncGitHub(pass: String) {
        var sha: String? = null
        var remote: SyncDoc? = null
        var stale = false
        Net.client.newCall(gh(GH_PATH).get().build()).execute().use { r ->
            when (r.code) {
                200 -> {
                    val o = JSONObject(r.body!!.string())
                    sha = o.getString("sha")
                    val bytes = Base64.decode(o.getString("content").replace("\n", ""), Base64.DEFAULT)
                    // right after an upgrade the file is still sealed with the old pass phrase; written again with the new code
                    remote = runCatching { SyncCrypto.open(bytes, pass) }.getOrElse { e ->
                        stale = true
                        prevPass.takeIf { it.isNotBlank() && it != pass }?.let { runCatching { SyncCrypto.open(bytes, it) }.getOrNull() } ?: throw e
                    }
                }
                404 -> Unit   // first sync: file not there yet (or repository name wrong)
                401 -> throw IllegalStateException("token invalid (HTTP 401)")
                403 -> throw IllegalStateException("token has no access to this repository (HTTP 403)")
                else -> throw Net.HttpError(r.code)
            }
        }
        val merged = remote?.let { SyncMerge.merge(mine(), it) } ?: localDoc()
        apply(merged)
        if (!stale && remote != null && same(remote!!, merged)) { AppLog.i("sync", "GitHub already up to date"); return }
        val body = JSONObject()
            .put("message", "FA IPTV sync ${Build.MODEL}")
            .put("content", Base64.encodeToString(SyncCrypto.seal(merged, pass), Base64.NO_WRAP))
        sha?.let { body.put("sha", it) }
        Net.client.newCall(gh(GH_PATH).put(body.toString().toRequestBody("application/json".toMediaType())).build()).execute().use { r ->
            if (r.code == 404 || r.code == 403) throw IllegalStateException(diagnose())
            if (!r.isSuccessful) throw Net.HttpError(r.code)
        }
        AppLog.i("sync", "synced with GitHub")
    }

    /** Plain reason for 404/403 (GitHub answers 404 when the token may not see the repository). */
    private fun diagnose(): String {
        val repo = repoName()
        if (!repo.contains("/")) return "repository must be owner/name (e.g. Moh-F/FA-IPTV-sync)"
        return runCatching {
            Net.client.newCall(ghUrl("https://api.github.com/repos/$repo").get().build()).execute().use { r ->
                when (r.code) {
                    404 -> "repository $repo not found, or the token has no access to it (token → Repository access → select $repo)"
                    401 -> "token invalid or expired (HTTP 401)"
                    200 -> {
                        val o = JSONObject(r.body!!.string())
                        val push = o.optJSONObject("permissions")?.optBoolean("push") ?: false
                        if (!push) "token may only read $repo — set Permissions → Contents: Read and write"
                        else "GitHub refused writing (Contents: Read and write needed)"
                    }
                    else -> "HTTP ${r.code}"
                }
            }
        }.getOrElse { why(it) }
    }

    private fun same(a: SyncDoc, b: SyncDoc) = a.copy(at = 0) == b.copy(at = 0)

    // ------------------------------------------------------------------ home network discovery
    fun startLan() {
        if (!LanServer.running) LanServer.start(app)
        val port = LanServer.port
        if (port <= 0) return
        val mgr = nsd ?: (app.getSystemService(Context.NSD_SERVICE) as NsdManager).also { nsd = it }
        if (regListener == null) {
            val info = NsdServiceInfo().apply {
                serviceName = "FA-IPTV-${Build.MODEL.take(20)}-${Prefs.s.deviceId}"
                serviceType = TYPE
                setPort(port)
            }
            val l = object : NsdManager.RegistrationListener {
                override fun onServiceRegistered(i: NsdServiceInfo) { myServiceName = i.serviceName }
                override fun onRegistrationFailed(i: NsdServiceInfo, e: Int) { AppLog.w("sync", "nsd register failed $e") }
                override fun onServiceUnregistered(i: NsdServiceInfo) {}
                override fun onUnregistrationFailed(i: NsdServiceInfo, e: Int) {}
            }
            runCatching { mgr.registerService(info, NsdManager.PROTOCOL_DNS_SD, l); regListener = l }
        }
        if (discListener == null) {
            val d = object : NsdManager.DiscoveryListener {
                override fun onDiscoveryStarted(t: String) {}
                override fun onDiscoveryStopped(t: String) {}
                override fun onStartDiscoveryFailed(t: String, e: Int) { AppLog.w("sync", "discovery failed $e") }
                override fun onStopDiscoveryFailed(t: String, e: Int) {}
                override fun onServiceFound(i: NsdServiceInfo) {
                    if (i.serviceName == myServiceName || i.serviceName.endsWith(Prefs.s.deviceId)) return
                    @Suppress("DEPRECATION")
                    runCatching {
                        mgr.resolveService(i, object : NsdManager.ResolveListener {
                            override fun onResolveFailed(s: NsdServiceInfo, e: Int) {}
                            override fun onServiceResolved(s: NsdServiceInfo) {
                                val host = s.host?.hostAddress ?: return
                                val peer = Peer(s.serviceName.removePrefix("FA-IPTV-").substringBeforeLast('-'), host, s.port)
                                scope.launch(Dispatchers.Main) {
                                    peers.removeAll { it.name == peer.name || it.host == peer.host }
                                    peers.add(peer)
                                }
                                schedule()
                            }
                        })
                    }
                }
                override fun onServiceLost(i: NsdServiceInfo) {
                    val n = i.serviceName.removePrefix("FA-IPTV-").substringBeforeLast('-')
                    scope.launch(Dispatchers.Main) { peers.removeAll { it.name == n } }
                }
            }
            runCatching { mgr.discoverServices(TYPE, NsdManager.PROTOCOL_DNS_SD, d); discListener = d }
        }
    }

    fun stopLan() {
        runCatching { regListener?.let { nsd?.unregisterService(it) } }
        runCatching { discListener?.let { nsd?.stopServiceDiscovery(it) } }
        regListener = null
        discListener = null
        peers.clear()
    }
}
