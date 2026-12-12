package com.mohdev.faiptv.core

import android.util.Base64
import com.mohdev.faiptv.BuildConfig
import com.mohdev.faiptv.data.Net
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONArray
import org.json.JSONObject
import java.security.MessageDigest
import java.security.SecureRandom

/**
 * Cloud sync and phone set-up through the app's own server (Cloudflare Worker, BuildConfig.DASH_URL), the same as
 * the TV app's js/cloud.js. Everything is end-to-end encrypted here; the server only ever stores ciphertext.
 *  - sync code "XXXX-XXXX-XXXX-XXXX" (80 bits): key = SyncCrypto.key, vault id = SHA-256(key | label)
 *  - link code "1234-5678" (8 digits, 15 minutes, read once, guesses throttled by the server): the new device or
 *    "Add to My devices" shows it, the other side types it (digits are the easiest to type with a remote / phone)
 *  - phone page: QR with a random relay id and a random key in the #fragment (never sent to the server)
 */
object Cloud {
    /** No 0/O and 1/I: nothing to confuse when it is read off a TV screen. */
    const val ALPHA = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ"
    private val rnd = SecureRandom()
    private val JSON = "application/json".toMediaType()

    val base: String get() = BuildConfig.DASH_URL.trimEnd('/')
    val available: Boolean get() = base.startsWith("https://")

    fun hex(b: ByteArray) = b.joinToString("") { "%02x".format(java.util.Locale.US, it) }
    private fun sha256(b: ByteArray): ByteArray = MessageDigest.getInstance("SHA-256").digest(b)
    private fun b64url(b: ByteArray) = Base64.encodeToString(b, Base64.URL_SAFE or Base64.NO_WRAP or Base64.NO_PADDING)
    private fun random(n: Int) = ByteArray(n).also { rnd.nextBytes(it) }
    private fun randomCode(n: Int) = random(n).joinToString("") { ALPHA[it.toInt() and 31].toString() }
    private fun group(s: String) = s.chunked(4).joinToString("-")
    private fun clean(s: String) = s.uppercase(java.util.Locale.US).filterNot { it.isWhitespace() || it == '-' || it == '_' || it == '.' }
    private fun isCode(s: String, n: Int) = s.length == n && s.all { it in ALPHA }

    // ------------------------------------------------------------------ codes (pure, unit-tested in CloudTest)
    fun newCode(): String = group(randomCode(16))
    /** Typed sync code in its one written form; anything else is an own pass phrase (older versions) and stays as typed. */
    fun normCode(s: String): String = clean(s).let { if (isCode(it, 16)) group(it) else s.trim() }
    fun isSyncCode(s: String) = isCode(clean(s), 16)

    fun newLinkCode(): String = group(String(CharArray(8) { '0' + rnd.nextInt(10) }))
    /** 8 digits, or 8 characters of a code shown by an older version (letters). */
    fun normLink(s: String): String = clean(s).let { if ((it.length == 8 && it.all { c -> c in '0'..'9' }) || isCode(it, 8)) group(it) else "" }

    /**
     * Public number of this installation, shaped like a MAC address ("FA-3B9C-2D7E"): shown in the settings, in
     * "My devices" of the online page and for support; the base for a per-device licence later. It opens nothing.
     */
    /**
     * The device number people see: from the licence fingerprint (core/License.kt, hash of the Widevine id), so it is
     * the same after a reinstall or a factory reset and equals the number in the licence panel. Falls back to deviceId.
     */
    val publicId: String get() = deviceLabel(License.fp.ifBlank { Prefs.s.deviceId })
    fun deviceLabel(id: String): String = "FA-" + id.uppercase(java.util.Locale.US).filter { it.isLetterOrDigit() }.take(8).chunked(4).joinToString("-")

    /** Where the encrypted document of this pass phrase / sync code lives (does not reveal it). */
    fun vaultId(pass: String): String = hex(sha256(SyncCrypto.key(pass) + "|fa-iptv-vault-v1".toByteArray()))

    class LinkIds(val id: String, val key: ByteArray)
    fun linkIds(code: String): LinkIds {
        val c = clean(code)
        return LinkIds(hex(sha256("fa-link-v1:$c".toByteArray())), sha256("fa-link-key-v1:$c".toByteArray()))
    }

    fun seal(text: String, key: ByteArray): String = Base64.encodeToString(SyncCrypto.encryptRaw(text.toByteArray(), key), Base64.NO_WRAP)
    fun open(b64: String, key: ByteArray): String = String(SyncCrypto.decryptRaw(Base64.decode(b64, Base64.DEFAULT), key))

    class PhoneSession(val id: String, val key: ByteArray, val url: String)
    fun phoneSession(lang: String): PhoneSession {
        val id = hex(random(16))
        val key = random(32)
        return PhoneSession(id, key, "$base/p#$id.${b64url(key)}.${lang.ifBlank { "en" }}")
    }

    // ------------------------------------------------------------------ server (blocking: call on Dispatchers.IO)
    class Vault(val rev: Int, val data: String)

    private fun get(path: String) = Request.Builder().url("$base$path").header("Cache-Control", "no-cache").get().build()
    private fun put(path: String, body: JSONObject) = Request.Builder().url("$base$path").put(body.toString().toRequestBody(JSON)).build()

    fun vaultGet(id: String): Vault? = Net.client.newCall(get("/v1/vault/$id")).execute().use { r ->
        when (r.code) {
            200 -> JSONObject(r.body!!.string()).let { Vault(it.optInt("rev"), it.optString("data")) }
            404 -> null
            else -> throw Net.HttpError(r.code)
        }
    }

    /** true = written; false = another device wrote in between (read, merge and try again). */
    fun vaultPut(id: String, rev: Int, data: String): Boolean =
        Net.client.newCall(put("/v1/vault/$id", JSONObject().put("rev", rev).put("data", data))).execute().use { r ->
            when {
                r.isSuccessful -> true
                r.code == 409 -> false
                else -> throw Net.HttpError(r.code)
            }
        }

    /** One saved state per day: (day "yyyy-MM-dd", time). */
    fun days(id: String): List<Pair<String, Long>> = Net.client.newCall(get("/v1/vault/$id/days")).execute().use { r ->
        if (!r.isSuccessful) throw Net.HttpError(r.code)
        val a = runCatching { JSONArray(r.body!!.string()) }.getOrElse { JSONArray() }
        (0 until a.length()).map { a.getJSONObject(it).let { o -> o.optString("day") to o.optLong("at") } }
    }

    fun day(id: String, day: String): String = Net.client.newCall(get("/v1/vault/$id/day/$day")).execute().use { r ->
        if (!r.isSuccessful) throw Net.HttpError(r.code)
        JSONObject(r.body!!.string()).getString("data")
    }

    /** HTTP status: 200 delivered, 409 something is still waiting there. */
    fun relayPut(id: String, data: String): Int =
        Net.client.newCall(put("/v1/relay/$id", JSONObject().put("data", data))).execute().use { it.code }

    /** The waiting message (gone after this read), or null. */
    fun relayGet(id: String): String? = Net.client.newCall(get("/v1/relay/$id")).execute().use { r ->
        if (r.code == 204) return null
        if (!r.isSuccessful) throw Net.HttpError(r.code)
        runCatching { JSONObject(r.body!!.string()).optString("data").ifBlank { null } }.getOrNull()
    }

    /** Polls a relay id until a readable message arrives (its JSON) or [untilMs] has passed (null). Cancel the coroutine to stop. */
    suspend fun wait(id: String, key: ByteArray, untilMs: Long, everyMs: Long = 2500): JSONObject? {
        while (System.currentTimeMillis() < untilMs) {
            val msg = kotlinx.coroutines.withContext(kotlinx.coroutines.Dispatchers.IO) { runCatching { relayGet(id) }.getOrNull() }
            if (msg != null) {
                runCatching { JSONObject(open(msg, key)) }.onSuccess { return it }.onFailure { AppLog.w("cloud", "unreadable message") }
            }
            kotlinx.coroutines.delay(everyMs)
        }
        return null
    }
}
