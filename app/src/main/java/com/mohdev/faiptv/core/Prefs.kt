package com.mohdev.faiptv.core

import android.content.Context
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import com.mohdev.faiptv.data.Account
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonObject
import java.io.File
import java.security.MessageDigest
import java.util.UUID

/** Device-local settings (not synced). */
@Serializable
data class AppSettings(
    val theme: String = "system",          // system | dark | light
    val palette: String = "navy",          // navy | gold | red
    val textSize: String = "m",
    /** font thickness: light / normal / medium / bold */
    val fontWeight: String = "normal",
    /** font width: condensed / normal / wide */
    val fontWidth: String = "normal",
    /** live page: small live picture of the focused channel */
    val livePreview: Boolean = true,
    val previewSound: Boolean = true,
    /** name of a button shown while it has the focus */
    val showTips: Boolean = true,
    /** channels that do not answer: "mark" (struck through, skipped while zapping), "alt" (other version), "off" */
    val brokenMode: String = "mark",
    /** screen saver with clock, weather and prayer times after N idle minutes (0 = off) */
    val saverMin: Int = 10,
    val saverWeather: Boolean = true,
    val saverPrayer: Boolean = true,
    /** mosque page on mawaqit.net for the prayer times ("" = calculated for the place) */
    val mawaqitUrl: String = "",
    /** subtitles */
    val subSize: Int = 24,
    val subBottom: Int = 8,
    val subBg: Boolean = true,
    val subLangs: String = "ar,de",
    val osApiKey: String = "",
    val osUser: String = "",
    val osPass: String = "",
    /** series helpers */
    val introSkip: Boolean = true,
    val nextCountdown: Int = 10,
    /** home row "for this time of day" */
    val smartRow: Boolean = true,
    /** warn N days before a subscription ends (0 = off) */
    val subWarnDays: Int = 7,
    /** anonymous usage statistics for the developer dashboard (random id, no personal data) */
    val stats: Boolean = true,
    val statsId: String = "",
    /** last message from the developer that was shown */
    val seenMessage: String = "",
    /** place for the sun theme: chosen city / coordinates (999 = automatic) and the city's name */
    val sunLat: Double = 999.0,
    val sunLon: Double = 999.0,
    val sunCity: String = "",
    /** automatic place from the internet address (this device only, never synced; 999 = not known yet) */
    val sunIpLat: Double = 999.0,
    val sunIpLon: Double = 999.0,
    val sunIpCity: String = "",
    val sunIpAt: Long = 0,            // m | l | xl
    val layout: String = "auto",           // auto | tv | phone
    val player: String = "internal",       // internal | external | ask
    val engine: String = "auto",           // auto (Exo, VLC on failure) | exo | vlc
    val deinterlace: Boolean = true,       // VLC
    val quality: String = "auto",          // auto | max | 2160 | 1080 | 720 | 480 | 360
    val fastStart: Boolean = true,
    val tunneling: Boolean = false,
    val externalPackage: String = "",
    val liveFormat: String = "ts",         // ts | m3u8
    val buffer: String = "normal",         // small | normal | large
    val autoPip: Boolean = true,
    val autoNext: Boolean = true,
    val userAgent: String = "",
    val pinHash: String = "",              // parental PIN (device)
    /** digits of that PIN (0 = not known yet, learnt at the next right entry): the PIN pads show that many boxes */
    val pinLen: Int = 0,
    val autoLockAdult: Boolean = true,
    /** servers need the PIN to add / edit / delete (synced, also settable from the online page /m) */
    val srvLock: Boolean = false,
    val checkUpdates: Boolean = true,
    val updateMode: String = "silent",     // ask | auto | silent (installs in the background, Android 12+)
    val showRibbon: Boolean = true,
    val lanServer: Boolean = false,
    val refreshHours: Int = 12,
    val epgShiftMin: Int = 0,
    val activeAccount: String = "",
    // info bar in the player
    val infoSeconds: Int = 5,              // 0 = stay visible
    val infoOpacity: Int = 75,             // 30..100 %
    val infoSize: String = "m",            // s | m | l
    val infoTop: Boolean = false,
    val infoTech: Boolean = true,
    val overlayOpacity: Int = 70,
    val zapDelayMs: Int = 250,
    /** channels that only play well with VLC (engine "auto" remembers them) */
    val vlcKeys: List<String> = emptyList(),
    // profiles
    val lastProfile: String = "",
    val askProfile: Boolean = true,
    // sync
    val syncPass: String = "",
    /** cloud sync through the app's server (end-to-end encrypted), on by default */
    val syncCloud: Boolean = true,
    /** shared settings this device keeps for itself (the cloud after a setting, tapped off) */
    val syncOff: List<String> = emptyList(),
    /** last settings text from the other devices: what they keep for the [syncOff] settings */
    val remoteSettings: String = "",
    val syncLan: Boolean = true,
    val ghRepo: String = "",
    val ghToken: String = "",
    val deviceId: String = "",
    // network
    val dns: String = "auto",              // auto | system | cloudflare | google | quad9
    // background refresh indicator
    val refreshBadge: Boolean = true,
    val badgePos: String = "br",           // tl | tr | bl | br
    val badgeSize: String = "m",           // s | m | l
    val badgeColor: String = "accent",     // accent | white | amber | green
    val badgeOpacity: Int = 85,
    // clock / date in the player
    val showClock: Boolean = true,
    val showDate: Boolean = true,
    val clock24: Boolean = true,
    val clockSeconds: Boolean = false,
    val dateFormat: String = "short",      // short dd.MM.yyyy | day EE, dd.MM. | long EEEE, d. MMMM yyyy
    val showSpeeds: Boolean = true,
    // display refresh rate
    val afr: Boolean = false,
    val afrFallback: Int = 0,              // 0 | 50 | 60 Hz when the frame rate is unknown (live TV)
    // reminders / VOD
    val remindMin: Int = 5,
    val vodBuffer: String = "normal",      // normal | large | max
    val vodMiniBar: Boolean = true,
    // v1.3
    /** accountId -> language/country codes to keep ("AR", "DE", …); empty = everything */
    val langFilter: Map<String, List<String>> = emptyMap(),
    val langKeepUnknown: Boolean = true,
    val livePauseMin: Int = 2,             // pause live up to N minutes (RAM), 0 = off
    val altSource: Boolean = true,
    val nightMode: Boolean = false,
    val leveling: Boolean = false,
    val passthrough: Boolean = false,      // VLC: send Dolby/DTS to the receiver
)

/** Reminder or automatic channel start ("open"). Device-local. */
@Serializable
data class Reminder(
    val id: String,
    val accountId: String,
    val liveId: String,
    val channel: String,
    val title: String,
    val at: Long,
    val open: Boolean,
)

@Serializable
data class Resume(
    val key: String,
    val accountId: String,
    val kind: String,
    val title: String,
    val poster: String = "",
    val posMs: Long,
    val durMs: Long,
    val updated: Long,
    val seriesId: String = "",
    val episodeId: String = "",
    val itemId: String = "",
) {
    val fraction get() = if (durMs > 0) posMs.toFloat() / durMs else 0f
    val finished get() = durMs > 0 && posMs > durMs * 0.95
}

@Serializable
data class ScheduledRec(
    val id: String,
    val accountId: String,
    val liveId: String,
    val channel: String,
    val title: String,
    val start: Long,
    val end: Long,
)

@Serializable
data class Profile(
    val id: String,
    val name: String,
    val color: Int = 0,
    val kids: Boolean = false,
    val pinHash: String = "",
    val pinLen: Int = 0,
    val updated: Long = 0,
)

/** A named favourites list ("live:<id>", "movie:<id>", "series:<id>" items, in user order). */
@Serializable
data class FavList(val id: String, val name: String, val accountId: String, val items: List<String> = emptyList(), val updated: Long = 0)

/** Per-account personalisation: hidden items, own names, own order. Keys: "live:<id>", "livecat:<id>", "moviecat:<id>"… */
@Serializable
data class AccountCustom(
    val hidden: List<String> = emptyList(),
    val renamed: Map<String, String> = emptyMap(),
    /** scope ("live:<catId>", "cats:live", "fav:<listId>"…) -> ordered keys */
    val order: Map<String, List<String>> = emptyMap(),
)

@Serializable
data class ProfileData(
    val favLists: List<FavList> = emptyList(),
    val recentLive: Map<String, List<String>> = emptyMap(),
    val resume: Map<String, Resume> = emptyMap(),
    val locked: Map<String, List<String>> = emptyMap(),
    val custom: Map<String, AccountCustom> = emptyMap(),
    /** kids profile whitelist per account: "live:cat:<id>", "live:ch:<id>", "movie:cat:<id>", "series:cat:<id>" */
    val allowed: Map<String, List<String>> = emptyMap(),
    val updated: Long = 0,
)

@Serializable
data class UserData(
    val accounts: List<Account> = emptyList(),
    val profiles: List<Profile> = emptyList(),
    val pdata: Map<String, ProfileData> = emptyMap(),
    val scheduled: List<ScheduledRec> = emptyList(),
    val reminders: List<Reminder> = emptyList(),
    /** deletions for sync: "acc:<id>", "prof:<id>", "fav:<id>" -> time */
    val tomb: Map<String, Long> = emptyMap(),
    /** last change of the settings that are shared between devices */
    val settingsAt: Long = 0,
    // v1.0 fields, migrated into the first profile
    val favorites: Map<String, List<String>> = emptyMap(),
    val recentLive: Map<String, List<String>> = emptyMap(),
    val resume: Map<String, Resume> = emptyMap(),
    val locked: Map<String, List<String>> = emptyMap(),
)

val profileColors = listOf(0xFF2DD4BF, 0xFF38BDF8, 0xFFF472B6, 0xFFF59E0B, 0xFFA78BFA, 0xFF34D399, 0xFFF87171, 0xFF60A5FA)

/** Settings + user data, observable from Compose, persisted as JSON in app-private storage. */
object Prefs {
    private val json = Json { ignoreUnknownKeys = true; encodeDefaults = true }
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private lateinit var dir: File
    private var saveSettingsJob: Job? = null
    private var saveDataJob: Job? = null

    var s by mutableStateOf(AppSettings())
        private set
    var data by mutableStateOf(UserData())
        private set

    /** Profile chosen for this session. */
    var profileId by mutableStateOf("")
        private set

    /** PIN unlocked for this session. */
    var unlocked by mutableStateOf(false)

    /** Called after every synced-data change (used to trigger sync). */
    var onChange: (() -> Unit)? = null

    fun now() = System.currentTimeMillis()

    fun init(ctx: Context) {
        dir = ctx.filesDir
        runCatching { File(dir, "settings.json").takeIf { it.exists() }?.readText()?.let { s = json.decodeFromString(it) } }
            .onFailure { AppLog.e("prefs", "settings unreadable", it) }
        runCatching { File(dir, "userdata.json").takeIf { it.exists() }?.readText()?.let { data = json.decodeFromString(it) } }
            .onFailure { AppLog.e("prefs", "user data unreadable", it) }
        if (s.deviceId.isBlank()) update { it.copy(deviceId = UUID.randomUUID().toString().take(8)) }
        migrate()
        // v1.9.4: quicker zapping (old default 400 ms → 250 ms), once, so a value chosen later is kept
        val mig = ctx.getSharedPreferences("fa_migrations", Context.MODE_PRIVATE)
        if (!mig.getBoolean("zap250", false)) {
            if (s.zapDelayMs == 400) update { it.copy(zapDelayMs = 250) }
            mig.edit().putBoolean("zap250", true).apply()
        }
        // v1.11.0: silent background updates become the default (the old default "ask" was rarely chosen on purpose)
        if (!mig.getBoolean("silentUpd", false)) {
            if (s.updateMode == "ask") update { it.copy(updateMode = "silent") }
            mig.edit().putBoolean("silentUpd", true).apply()
        }
        profileId = data.profiles.firstOrNull { it.id == s.lastProfile }?.id ?: data.profiles.first().id
    }

    /** v1.0 -> v1.1: create the first profile and move favourites/history into it. */
    private fun migrate() {
        if (data.profiles.isNotEmpty()) return
        val p = Profile(UUID.randomUUID().toString(), "", profileColors[0].toInt(), updated = now())
        val lists = data.favorites.filterValues { it.isNotEmpty() }.map { (acc, items) ->
            FavList(UUID.randomUUID().toString(), "", acc, items, now())
        }
        val pd = ProfileData(favLists = lists, recentLive = data.recentLive, resume = data.resume, locked = data.locked, updated = now())
        data = data.copy(
            profiles = listOf(p), pdata = mapOf(p.id to pd),
            favorites = emptyMap(), recentLive = emptyMap(), resume = emptyMap(), locked = emptyMap(),
        )
        saveData()
    }

    /** Settings that belong to this device only (not synced). */
    private fun shared(x: AppSettings): AppSettings {
        val d = AppSettings()
        return x.copy(
            deviceId = d.deviceId, activeAccount = d.activeAccount, lastProfile = d.lastProfile, syncPass = d.syncPass, syncCloud = d.syncCloud,
            syncOff = d.syncOff, remoteSettings = d.remoteSettings,
            syncLan = d.syncLan, ghRepo = d.ghRepo, ghToken = d.ghToken, lanServer = d.lanServer, layout = d.layout,
            tunneling = d.tunneling, afr = d.afr, afrFallback = d.afrFallback, passthrough = d.passthrough,
            externalPackage = d.externalPackage, statsId = d.statsId, seenMessage = d.seenMessage,
            sunIpLat = d.sunIpLat, sunIpLon = d.sunIpLon, sunIpCity = d.sunIpCity, sunIpAt = d.sunIpAt,
        )
    }

    /** Shared settings for the other devices; a setting kept on this device only goes out with their value. */
    fun sharedSettingsJson(): String {
        val mine = json.encodeToString(AppSettings.serializer(), shared(s))
        if (s.syncOff.isEmpty() || s.remoteSettings.isBlank()) return mine
        return runCatching {
            val remote = json.parseToJsonElement(s.remoteSettings).jsonObject
            JsonObject(json.parseToJsonElement(mine).jsonObject.mapValues { (k, v) -> if (k in s.syncOff) remote[k] ?: v else v }).toString()
        }.getOrDefault(mine)
    }

    /** Is this setting (AppSettings field name) the same on all devices? */
    fun isSynced(key: String) = key !in s.syncOff

    /** The cloud after a setting: off = this device keeps its own value; on again = this device's value goes to the others. */
    fun setSynced(key: String, on: Boolean) {
        val keys = if (key == "pinHash") setOf(key, "pinLen") else setOf(key)   // the PIN and its length go together
        update { it.copy(syncOff = if (on) it.syncOff - keys else (it.syncOff - keys) + keys) }
        if (on) edit { it.copy(settingsAt = now()) }
    }

    /** Settings text the other devices have now (also when ours is newer), for [sharedSettingsJson]. */
    fun rememberRemoteSettings(text: String) {
        if (text.isNotBlank() && text != s.remoteSettings) update { it.copy(remoteSettings = text) }
    }

    /** Settings from another device / the cloud: shared part taken (except what this device keeps for itself), device part kept. */
    fun applySharedSettings(text: String, at: Long) {
        val src = if (s.syncOff.isEmpty()) text else runCatching {
            val mine = json.parseToJsonElement(json.encodeToString(AppSettings.serializer(), s)).jsonObject
            JsonObject(json.parseToJsonElement(text).jsonObject + s.syncOff.mapNotNull { k -> mine[k]?.let { k to it } }).toString()
        }.getOrDefault(text)
        val r = runCatching { json.decodeFromString(AppSettings.serializer(), src) }.getOrNull() ?: return
        s = r.copy(
            deviceId = s.deviceId, activeAccount = s.activeAccount, lastProfile = s.lastProfile, syncPass = s.syncPass, syncCloud = s.syncCloud,
            syncOff = s.syncOff, remoteSettings = text,
            syncLan = s.syncLan, ghRepo = s.ghRepo, ghToken = s.ghToken, lanServer = s.lanServer, layout = s.layout,
            tunneling = s.tunneling, afr = s.afr, afrFallback = s.afrFallback, passthrough = s.passthrough,
            externalPackage = s.externalPackage, statsId = s.statsId, seenMessage = s.seenMessage,
            sunIpLat = s.sunIpLat, sunIpLon = s.sunIpLon, sunIpCity = s.sunIpCity, sunIpAt = s.sunIpAt,
        )
        write("settings.json", json.encodeToString(AppSettings.serializer(), s))
        synchronized(this) { data = data.copy(settingsAt = at) }
        saveData()
    }

    /** Fresh install / nothing of the user yet: the cloud copy may replace everything. */
    val pristine: Boolean get() = data.accounts.isEmpty() && data.profiles.size <= 1 &&
        data.profiles.all { it.name.isBlank() && it.pinHash.isBlank() } &&
        data.pdata.values.all { it.favLists.all { l -> l.items.isEmpty() } && it.resume.isEmpty() }

    fun update(f: (AppSettings) -> AppSettings) {
        val old = s
        s = f(s)
        if (shared(old) != shared(s)) edit { it.copy(settingsAt = now()) }
        saveSettingsJob?.cancel()
        saveSettingsJob = scope.launch { delay(300); write("settings.json", json.encodeToString(AppSettings.serializer(), s)) }
    }

    /** Changes user data; [sync] = this change should be shared with other devices. */
    fun edit(sync: Boolean = true, f: (UserData) -> UserData) {
        synchronized(this) { data = f(data) }
        saveData()
        if (sync) onChange?.invoke()
    }

    /** Replaces synced parts after a merge (no change event, avoids sync loops). */
    fun applySynced(accounts: List<Account>, profiles: List<Profile>, pdata: Map<String, ProfileData>, tomb: Map<String, Long>) {
        synchronized(this) { data = data.copy(accounts = accounts, profiles = profiles, pdata = pdata, tomb = tomb) }
        saveData()
        if (data.profiles.isEmpty()) migrate()
        if (data.profiles.none { it.id == profileId }) profileId = data.profiles.first().id
    }

    private fun saveData() {
        saveDataJob?.cancel()
        saveDataJob = scope.launch { delay(500); write("userdata.json", json.encodeToString(UserData.serializer(), data)) }
    }

    fun flush() {
        runCatching {
            write("settings.json", json.encodeToString(AppSettings.serializer(), s))
            write("userdata.json", json.encodeToString(UserData.serializer(), data))
        }
    }

    private fun write(name: String, text: String) {
        val tmp = File(dir, "$name.tmp")
        tmp.writeText(text)
        tmp.renameTo(File(dir, name))
    }

    // ---------------------------------------------------------------- accounts
    /** Servers this profile sees: its own and the shared ones (like a Google account on YouTube). */
    val accounts get() = data.accounts.filter { it.owner.isBlank() || it.owner == profileId }
    val active: Account? get() = accounts.let { l -> l.firstOrNull { it.id == s.activeAccount } ?: l.firstOrNull() }

    fun saveAccount(a: Account) {
        val stamped = a.copy(updated = now())
        edit { d ->
            val list = d.accounts.toMutableList()
            val i = list.indexOfFirst { it.id == a.id }
            if (i >= 0) list[i] = stamped else list += stamped
            d.copy(accounts = list, tomb = d.tomb - "acc:${a.id}")
        }
        if (s.activeAccount.isBlank() || accounts.size == 1) update { it.copy(activeAccount = a.id) }
    }

    fun deleteAccount(id: String) {
        edit { d ->
            d.copy(
                accounts = d.accounts.filterNot { it.id == id },
                pdata = d.pdata.mapValues { (_, p) ->
                    p.copy(
                        favLists = p.favLists.filterNot { it.accountId == id }, recentLive = p.recentLive - id,
                        locked = p.locked - id, custom = p.custom - id, allowed = p.allowed - id,
                        resume = p.resume.filterValues { it.accountId != id }, updated = now(),
                    )
                },
                scheduled = d.scheduled.filterNot { it.accountId == id },
                tomb = d.tomb + ("acc:$id" to now()),
            )
        }
        if (s.activeAccount == id) update { it.copy(activeAccount = accounts.firstOrNull()?.id ?: "") }
    }

    // ---------------------------------------------------------------- profiles
    val profiles get() = data.profiles
    val profile: Profile get() = data.profiles.firstOrNull { it.id == profileId } ?: data.profiles.first()
    val isKids get() = profile.kids
    val pd: ProfileData get() = data.pdata[profileId] ?: ProfileData()

    fun selectProfile(id: String) {
        profileId = id
        unlocked = false
        update { it.copy(lastProfile = id) }
    }

    fun saveProfile(p: Profile) = edit { d ->
        val list = d.profiles.toMutableList()
        val i = list.indexOfFirst { it.id == p.id }
        val stamped = p.copy(updated = now())
        if (i >= 0) list[i] = stamped else list += stamped
        d.copy(profiles = list, tomb = d.tomb - "prof:${p.id}")
    }

    fun deleteProfile(id: String) {
        if (data.profiles.size <= 1) return
        edit { d -> d.copy(profiles = d.profiles.filterNot { it.id == id }, pdata = d.pdata - id, tomb = d.tomb + ("prof:$id" to now())) }
        if (profileId == id) selectProfile(data.profiles.first().id)
    }

    fun editPd(f: (ProfileData) -> ProfileData) = edit { d ->
        d.copy(pdata = d.pdata + (profileId to f(d.pdata[profileId] ?: ProfileData()).copy(updated = now())))
    }

    // ---------------------------------------------------------------- favourites lists
    fun favLists(acc: String) = pd.favLists.filter { it.accountId == acc }
    fun favKeys(acc: String): List<String> = favLists(acc).flatMap { it.items }.distinct()
    fun isFav(acc: String, key: String) = favLists(acc).any { key in it.items }

    /** Adds to / removes from the first list (created on demand). */
    fun toggleFav(acc: String, key: String) {
        val lists = favLists(acc)
        if (lists.any { key in it.items }) {
            editPd { p -> p.copy(favLists = p.favLists.map { if (it.accountId == acc) it.copy(items = it.items - key, updated = now()) else it }) }
        } else {
            val first = lists.firstOrNull()
            if (first == null) newFavList(acc, "", listOf(key)) else addToList(first.id, key)
        }
    }

    fun newFavList(acc: String, name: String, items: List<String> = emptyList()): String {
        val id = UUID.randomUUID().toString()
        editPd { p -> p.copy(favLists = p.favLists + FavList(id, name, acc, items, now())) }
        return id
    }

    private fun editList(id: String, f: (FavList) -> FavList) =
        editPd { p -> p.copy(favLists = p.favLists.map { if (it.id == id) f(it).copy(updated = now()) else it }) }

    fun renameList(id: String, name: String) = editList(id) { it.copy(name = name) }
    fun addToList(id: String, key: String) = editList(id) { if (key in it.items) it else it.copy(items = it.items + key) }
    fun removeFromList(id: String, key: String) = editList(id) { it.copy(items = it.items - key) }
    fun moveInList(id: String, key: String, delta: Int) = editList(id) { it.copy(items = moved(it.items, key, delta)) }

    fun deleteList(id: String) = edit { d ->
        d.copy(
            pdata = d.pdata + (profileId to pd.copy(favLists = pd.favLists.filterNot { it.id == id }, updated = now())),
            tomb = d.tomb + ("fav:$id" to now()),
        )
    }

    fun moveList(id: String, delta: Int) = editPd { p ->
        val ids = moved(p.favLists.map { it.id }, id, delta)
        p.copy(favLists = ids.mapNotNull { i -> p.favLists.firstOrNull { it.id == i } })
    }

    fun <T> moved(list: List<T>, item: T, delta: Int): List<T> {
        val i = list.indexOf(item)
        if (i < 0) return list
        val j = (i + delta).coerceIn(0, list.lastIndex)
        if (i == j) return list
        val m = list.toMutableList()
        m.removeAt(i)
        m.add(j, item)
        return m
    }

    // ---------------------------------------------------------------- personalisation (hide / rename / order)
    fun custom(acc: String) = pd.custom[acc] ?: AccountCustom()
    private fun editCustom(acc: String, f: (AccountCustom) -> AccountCustom) = editPd { p -> p.copy(custom = p.custom + (acc to f(p.custom[acc] ?: AccountCustom()))) }

    fun isHidden(acc: String, key: String) = key in custom(acc).hidden
    fun toggleHidden(acc: String, key: String) = editCustom(acc) { c -> c.copy(hidden = if (key in c.hidden) c.hidden - key else c.hidden + key) }
    fun unhideAll(acc: String) = editCustom(acc) { it.copy(hidden = emptyList()) }
    fun nameOf(acc: String, key: String, default: String) = custom(acc).renamed[key]?.takeIf { it.isNotBlank() } ?: default
    fun rename(acc: String, key: String, name: String) = editCustom(acc) { c ->
        c.copy(renamed = if (name.isBlank()) c.renamed - key else c.renamed + (key to name.trim()))
    }

    /** Applies the user's order for [scope] to [items] (unknown items keep their place after the ordered ones). */
    fun <T> ordered(acc: String, scope: String, items: List<T>, key: (T) -> String): List<T> {
        val order = custom(acc).order[scope] ?: return items
        if (order.isEmpty()) return items
        val pos = order.withIndex().associate { it.value to it.index }
        return items.withIndex().sortedWith(compareBy({ pos[key(it.value)] ?: Int.MAX_VALUE }, { it.index })).map { it.value }
    }

    /** Moves [k] by [delta] inside the currently shown order [current]. */
    fun move(acc: String, scope: String, current: List<String>, k: String, delta: Int) =
        editCustom(acc) { c -> c.copy(order = c.order + (scope to moved(current, k, delta))) }

    fun resetOrder(acc: String, scope: String) = editCustom(acc) { c -> c.copy(order = c.order - scope) }

    // ---------------------------------------------------------------- kids whitelist
    fun allowed(acc: String): Set<String> = pd.allowed[acc].orEmpty().toSet()
    fun toggleAllowed(profile: String, acc: String, key: String) = edit { d ->
        val p = d.pdata[profile] ?: ProfileData()
        val cur = p.allowed[acc].orEmpty()
        d.copy(pdata = d.pdata + (profile to p.copy(allowed = p.allowed + (acc to (if (key in cur) cur - key else cur + key)), updated = now())))
    }
    fun allowedOf(profile: String, acc: String): Set<String> = data.pdata[profile]?.allowed?.get(acc).orEmpty().toSet()

    // ---------------------------------------------------------------- recent / resume
    fun pushRecent(acc: String, liveId: String) = editPd { p ->
        val cur = p.recentLive[acc].orEmpty()
        p.copy(recentLive = p.recentLive + (acc to (listOf(liveId) + (cur - liveId)).take(30)))
    }

    fun saveResume(r: Resume) = editPd { p ->
        val m = p.resume + (r.key to r)
        p.copy(resume = if (m.size > 300) m.values.sortedByDescending { it.updated }.take(300).associateBy { it.key } else m)
    }

    fun clearResume(key: String) = editPd { p -> p.copy(resume = p.resume - key) }

    // ---------------------------------------------------------------- parental lock
    fun hasPin() = s.pinHash.isNotBlank()
    /** Servers protected with the PIN: adding, editing, deleting and showing passwords ask for it first. */
    val serversLocked get() = s.srvLock && hasPin()
    fun checkPin(pin: String): Boolean {
        val ok = hash(pin) == s.pinHash
        if (ok && s.pinLen != pin.length) update { it.copy(pinLen = pin.length) }   // PIN from before 1.18.0, or set on the page /m
        return ok
    }
    fun setPin(pin: String) = update { it.copy(pinHash = if (pin.isBlank()) "" else hash(pin), pinLen = if (pin.isBlank()) 0 else pin.length) }
    fun hash(pin: String): String =
        MessageDigest.getInstance("SHA-256").digest("fa-iptv:$pin".toByteArray()).joinToString("") { "%02x".format(java.util.Locale.US, it) }

    fun isLockedManually(acc: String, key: String) = pd.locked[acc]?.contains(key) == true
    fun toggleLock(acc: String, key: String) = editPd { p ->
        val cur = p.locked[acc].orEmpty()
        p.copy(locked = p.locked + (acc to (if (key in cur) cur - key else cur + key)))
    }

    private val adult = listOf("xxx", "adult", "18+", "+18", "porn", "للكبار", "erwachsene", "for adults", "sex")
    fun looksAdult(name: String): Boolean {
        val n = name.lowercase()
        return adult.any { n.contains(it) }
    }

    fun isLocked(acc: String, kind: String, catId: String, catName: String): Boolean =
        isLockedManually(acc, "$kind:$catId") || (s.autoLockAdult && looksAdult(catName))

    // ---------------------------------------------------------------- scheduled recordings (device-local)
    fun addScheduled(r: ScheduledRec) = edit(sync = false) { it.copy(scheduled = it.scheduled + r) }
    fun removeScheduled(id: String) = edit(sync = false) { d -> d.copy(scheduled = d.scheduled.filterNot { it.id == id }) }

    // ---------------------------------------------------------------- reminders (device-local)
    fun addReminder(r: Reminder) = edit(sync = false) { it.copy(reminders = it.reminders + r) }
    fun removeReminder(id: String) = edit(sync = false) { d -> d.copy(reminders = d.reminders.filterNot { it.id == id }) }
}
