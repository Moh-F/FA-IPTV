package com.mohdev.faiptv.data

import android.content.Context
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.setValue
import com.mohdev.faiptv.core.AppLog

import com.mohdev.faiptv.core.Prefs
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.sync.Semaphore
import kotlinx.coroutines.sync.withPermit
import kotlinx.coroutines.withContext
import kotlinx.serialization.Serializable
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import okhttp3.Request
import java.io.File
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.TimeUnit

@Serializable
data class BrokenData(val broken: Map<String, Long> = emptyMap(), val lastRun: Long = 0, val checked: Int = 0)

/**
 * Channels that do not answer (checked at night, favourites first): shown struck through and skipped while zapping,
 * or replaced by another version of the same channel. A channel that plays again is cleared at once.
 */
object Broken {
    private val json = Json { ignoreUnknownKeys = true }
    private lateinit var file: File
    private val set = ConcurrentHashMap<String, Long>()
    var lastRun = 0L
        private set
    var checked = 0
        private set
    /** bumps when the list changes (lists redraw) */
    var version by mutableIntStateOf(0)
        private set
    @Volatile var running = false
        private set

    fun init(ctx: Context) {
        file = File(ctx.filesDir, "broken.json")
        runCatching { json.decodeFromString<BrokenData>(file.readText()) }.getOrNull()?.let { set.putAll(it.broken); lastRun = it.lastRun; checked = it.checked }
    }

    private fun key(acc: String, id: String) = "$acc:$id"
    fun isBroken(acc: String, liveId: String) = Prefs.s.brokenMode != "off" && set.containsKey(key(acc, liveId))
    fun count(acc: String) = set.keys.count { it.startsWith("$acc:") }
    fun ok(acc: String, liveId: String) { if (set.remove(key(acc, liveId)) != null) { version++; save() } }
    fun clear() { set.clear(); version++; save() }

    private fun save() = runCatching { file.writeText(json.encodeToString(BrokenData(set.toMap(), lastRun, checked))) }

    /** Checks the favourite channels of all profiles (and the recently watched ones) of every server. */
    suspend fun run(ctx: Context, maxPerAccount: Int = 400) = withContext(Dispatchers.IO) {
        if (running) return@withContext
        running = true
        try {
            val client = Net.streamClient.newBuilder().connectTimeout(8, TimeUnit.SECONDS).readTimeout(8, TimeUnit.SECONDS).callTimeout(15, TimeUnit.SECONDS).build()
            var n = 0
            for (a in Prefs.data.accounts) {
                val lib = if (Repo.full?.accountId == a.id) Repo.full else Repo.cached(a) ?: continue
                lib ?: continue
                val byId = lib.live.associateBy { it.id }
                val ids = LinkedHashSet<String>()
                Prefs.data.pdata.values.forEach { pd ->
                    pd.favLists.forEach { l -> l.items.filter { it.startsWith("live:") }.forEach { ids += it.removePrefix("live:") } }
                    pd.recentLive[a.id].orEmpty().forEach { ids += it }
                }
                val list = ids.mapNotNull { byId[it] }.take(maxPerAccount)
                val gate = Semaphore(3)
                coroutineScope {
                    list.map { ch ->
                        async {
                            gate.withPermit {
                                val ok = probe(client, Repo.playLive(a, ch).url, ch.userAgent.ifBlank { a.userAgent })
                                if (ok) set.remove(key(a.id, ch.id)) else set[key(a.id, ch.id)] = System.currentTimeMillis()
                            }
                        }
                    }.awaitAll()
                }
                n += list.size
            }
            lastRun = System.currentTimeMillis(); checked = n
            save(); version++
            AppLog.i("broken", "checked $n channels, ${set.size} not working")
        } finally { running = false }
    }

    private fun probe(client: okhttp3.OkHttpClient, url: String, ua: String): Boolean = runCatching {
        val req = Request.Builder().url(url).header("User-Agent", Net.userAgent(ua)).header("Range", "bytes=0-4095").get().build()
        client.newCall(req).execute().use { r ->
            if (!r.isSuccessful) return@use false
            val b = r.body ?: return@use false
            val buf = ByteArray(1024)
            b.byteStream().read(buf) > 0
        }
    }.getOrDefault(false)
}
