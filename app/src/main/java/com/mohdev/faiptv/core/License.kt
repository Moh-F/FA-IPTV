package com.mohdev.faiptv.core

import android.annotation.SuppressLint
import android.content.Context
import android.media.MediaDrm
import android.os.Build
import android.provider.Settings
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import com.mohdev.faiptv.BuildConfig
import com.mohdev.faiptv.data.Net
import com.mohdev.faiptv.ui.UiEnv
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import okio.ByteString.Companion.decodeBase64
import org.bouncycastle.crypto.params.Ed25519PublicKeyParameters
import org.bouncycastle.crypto.signers.Ed25519Signer
import org.json.JSONObject
import java.security.MessageDigest
import java.util.UUID
import kotlin.math.ceil
import kotlin.math.max

/** What the licence server signed for this device (dashboard/src/license.js). */
data class LicPayload(
    val app: String, val fp: String, val st: String, val exp: Long, val grace: Long, val iat: Long, val off: Long,
    val plan: String?, val key: String?,
)

/** What the app may do now. st: unknown | needcheck | off | trial | active | grace | expired | blocked */
data class LicState(val st: String, val canPlay: Boolean, val days: Int, val warn: Boolean)

/** Why a licence call failed: code | used | key | limit | wait | sign | net (+ the move limit) */
class LicError(val error: String, val limit: Int = 0) : Exception(error)

/**
 * Per-device app licence, the same rules as the Samsung TV app (tizen/js/license.js).
 * The device is known by SHA-256 of its Widevine device id (stays the same after a reinstall and on most devices after
 * a factory reset), with ANDROID_ID as fallback the server can match when Widevine changes. So the 7-day trial cannot
 * be restarted and a paid licence comes back by itself. FA-XXXX-XXXX = first 8 characters of that hash.
 * The server answers with an Ed25519-signed token, checked here with BuildConfig.LIC_PUB: changing the stored answer
 * or copying it to another device does not work. Works without internet until `off`.
 * No public key, or the system switched off on the server = everything allowed, nothing is ever locked.
 */
object License {
    const val APP = "fa-iptv"
    private const val SALT = "fa-iptv-lic-v1:"
    private const val DAY = 86_400_000L
    private const val NO_TOKEN_DAYS = 3
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)

    var state by mutableStateOf(LicState("unknown", true, 0, false))
        private set
    var payload by mutableStateOf<LicPayload?>(null)
        private set
    var fp = ""; private set
    private var alt: String? = null
    val pubId: String get() = if (fp.isBlank()) "" else pubId(fp)
    val enabled: Boolean get() = BuildConfig.LIC_PUB.isNotBlank()
    private lateinit var sp: android.content.SharedPreferences

    // ---------------------------------------------------------------- pure rules (LicenseTest.kt)
    fun hashId(id: String): String =
        MessageDigest.getInstance("SHA-256").digest((SALT + id).toByteArray()).joinToString("") { "%02x".format(it) }
    fun pubId(fp: String) = "FA-" + fp.take(4).uppercase() + "-" + fp.substring(4, 8).uppercase()

    /** Checks the signature and that the token is for this app and this device. */
    fun verify(token: String?, fp: String, pub: String = BuildConfig.LIC_PUB): LicPayload? {
        if (token.isNullOrBlank() || pub.isBlank()) return null
        val parts = token.split('.')
        if (parts.size != 2) return null
        return runCatching {
            val msg = parts[0].decodeBase64()!!.toByteArray()
            val sig = parts[1].decodeBase64()!!.toByteArray()
            val key = pub.decodeBase64()!!.toByteArray()
            if (sig.size != 64 || key.size != 32) return null
            val v = Ed25519Signer()
            v.init(false, Ed25519PublicKeyParameters(key, 0))
            v.update(msg, 0, msg.size)
            if (!v.verifySignature(sig)) return null
            val o = JSONObject(String(msg, Charsets.UTF_8))
            LicPayload(
                o.optString("app"), o.optString("fp"), o.optString("st"), o.optLong("exp"), o.optLong("grace"), o.optLong("iat"), o.optLong("off"),
                o.optString("plan").takeIf { !o.isNull("plan") && it.isNotBlank() }, o.optString("key").takeIf { !o.isNull("key") && it.isNotBlank() },
            ).takeIf { it.app == APP && it.fp == fp }
        }.getOrNull()
    }

    /** The clock is never trusted before the last server time seen, so turning the date back does not help. */
    fun decide(p: LicPayload?, now0: Long, seen: Long, first: Long): LicState {
        val now = max(now0, max(seen, p?.iat ?: 0))
        if (p == null) {
            val ok = first == 0L || now - first < NO_TOKEN_DAYS * DAY
            return LicState(if (ok) "unknown" else "needcheck", ok, 0, !ok)
        }
        fun days(until: Long) = ceil((until - now) / DAY.toDouble()).toInt()
        if (p.st == "off") return LicState("off", true, 0, false)
        if (now > p.off) return LicState("needcheck", false, 0, true)
        if (p.st == "blocked") return LicState("blocked", false, 0, true)
        if (p.st == "trial" || p.st == "active") {
            if (now < p.exp) { val d = days(p.exp); return LicState(p.st, true, d, d <= if (p.st == "trial") 3 else 14) }
            if (p.st == "active" && now < p.exp + p.grace) return LicState("grace", true, days(p.exp + p.grace), true)
            return LicState("expired", false, 0, true)
        }
        if (p.st == "grace" && now < p.exp + p.grace) return LicState("grace", true, days(p.exp + p.grace), true)
        return LicState("expired", false, 0, true)
    }

    // ---------------------------------------------------------------- device
    /** Widevine id (hardware), else ANDROID_ID (per signing key; survives reinstalls), else a random one kept here. */
    @SuppressLint("HardwareIds")
    private fun fingerprint(ctx: Context) {
        val wv = runCatching {
            val drm = MediaDrm(UUID.fromString("edef8ba9-79d6-4ace-a3c8-27dcd51d21ed"))   // Widevine
            try { drm.getPropertyByteArray(MediaDrm.PROPERTY_DEVICE_UNIQUE_ID) } finally { if (Build.VERSION.SDK_INT >= 28) drm.close() else @Suppress("DEPRECATION") drm.release() }
        }.getOrNull()?.takeIf { it.isNotEmpty() }?.joinToString("") { "%02x".format(it) }
        val aid = runCatching { Settings.Secure.getString(ctx.contentResolver, Settings.Secure.ANDROID_ID) }.getOrNull()
            ?.takeIf { it.isNotBlank() && it != "9774d56d682e549c" }   // a known shared id of old emulators / ROMs
        val rnd = sp.getString("rnd", null) ?: UUID.randomUUID().toString().also { sp.edit().putString("rnd", it).apply() }
        val main = wv?.let { "wv:$it" } ?: aid?.let { "aid:$it" } ?: "rnd:$rnd"
        fp = hashId(main)
        alt = if (wv != null && aid != null) hashId("aid:$aid") else null
    }

    private fun refresh(): LicState {
        val tok = sp.getString("tok", null)
        val p = verify(tok, fp)
        payload = p
        // a stored answer that does not verify (changed by hand, another device's) means "check now"
        val s = if (p == null && tok != null) LicState("needcheck", false, 0, true)
        else decide(p, System.currentTimeMillis(), sp.getLong("seen", 0), sp.getLong("first", 0))
        state = s
        return s
    }

    /** Playback allowed? Checked before any stream opens (Nav.play, External, preview, multi view). */
    fun canPlay(): Boolean = !enabled || !::sp.isInitialized || refresh().canPlay

    fun init(ctx: Context) {
        sp = ctx.getSharedPreferences("fa_lic", Context.MODE_PRIVATE)
        if (sp.getLong("first", 0) == 0L) sp.edit().putLong("first", System.currentTimeMillis()).apply()
        runCatching { fingerprint(ctx) }.onFailure { AppLog.w("lic", "fingerprint: ${it.message}") }
        refresh()
    }

    /** At start and then hourly when due (default once a day, the server can change it). */
    fun start(ctx: Context) {
        if (!enabled || BuildConfig.DASH_URL.isBlank() || !::sp.isInitialized) return
        val app = ctx.applicationContext
        scope.launch {
            delay(4_000)
            while (true) {
                val at = sp.getLong("at", 0)
                if (at == 0L || System.currentTimeMillis() - at > sp.getLong("every", DAY) || state.st == "needcheck" || state.st == "unknown")
                    runCatching { call(app, "/v1/lic/check", JSONObject()) }.onFailure { AppLog.d("lic", "check: ${it.message}") }
                delay(3_600_000)
            }
        }
    }

    // ---------------------------------------------------------------- server
    private fun call(ctx: Context, path: String, extra: JSONObject): LicState {
        val sw = ctx.resources.configuration.smallestScreenWidthDp
        val body = extra.put("app", APP).put("fp", fp).put("platform", if (UiEnv.isTv) "android-tv" else if (sw >= 600) "tablet" else "phone")
            .put("model", "${Build.MANUFACTURER} ${Build.MODEL}".take(60)).put("ver", BuildConfig.VERSION_NAME)
        alt?.let { body.put("alt", it) }
        val req = Request.Builder().url(BuildConfig.DASH_URL.trimEnd('/') + path)
            .post(body.toString().toRequestBody("application/json".toMediaType())).build()
        val text = runCatching { Net.client.newCall(req).execute().use { r -> r.code to (r.body?.string() ?: "") } }
            .getOrElse { throw LicError("net") }
        val o = runCatching { JSONObject(text.second) }.getOrElse { JSONObject() }
        if (text.first !in 200..299) throw LicError(o.optString("error", "net"), o.optInt("limit"))
        if (path == "/v1/lic/request") return state
        val tok = o.optString("token")
        val p = verify(tok, fp) ?: throw LicError("sign")
        sp.edit().putString("tok", tok).putLong("seen", max(sp.getLong("seen", 0), p.iat)).putLong("at", System.currentTimeMillis())
            .putLong("every", o.optLong("refreshHours", 24) * 3_600_000L).apply()
        return refresh()
    }

    suspend fun check(ctx: Context) = withContext(Dispatchers.IO) { call(ctx, "/v1/lic/check", JSONObject()) }
    suspend fun redeem(ctx: Context, code: String) = withContext(Dispatchers.IO) { call(ctx, "/v1/lic/redeem", JSONObject().put("code", code)) }
    suspend fun transfer(ctx: Context, key: String) = withContext(Dispatchers.IO) { call(ctx, "/v1/lic/transfer", JSONObject().put("key", key)) }
    suspend fun request(ctx: Context, kind: String) = withContext(Dispatchers.IO) { call(ctx, "/v1/lic/request", JSONObject().put("kind", kind)) }

    /** The buy page for this device (dashboard /buy, pay.js); with the licence key it also offers "manage / cancel subscription". */
    fun buyUrl(lang: String, withKey: Boolean = false): String {
        val key = payload?.key?.takeIf { withKey && state.st != "off" }
        return Cloud.base + "/buy?app=" + APP + "&fp=" + fp + "&l=" + (if (lang in listOf("ar", "en", "de")) lang else "en") + (key?.let { "#k=$it" } ?: "")
    }

    fun fmtKey(k: String?) = k.orEmpty().chunked(4).joinToString("-")
}
