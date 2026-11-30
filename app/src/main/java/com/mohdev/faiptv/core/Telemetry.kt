package com.mohdev.faiptv.core

import android.content.Context
import android.os.Build
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import com.mohdev.faiptv.BuildConfig
import com.mohdev.faiptv.data.Net
import com.mohdev.faiptv.ui.UiEnv
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONArray
import org.json.JSONObject
import java.util.UUID

/** Message from the developer (dashboard), in the three languages. */
data class RemoteMessage(val id: String, val ar: String, val en: String, val de: String, val warn: Boolean) {
    fun text(lang: String) = when (lang) { "ar" -> ar; "de" -> de; else -> en }.ifBlank { en.ifBlank { ar.ifBlank { de } } }
}

/**
 * Anonymous usage statistics + remote control from the shared dashboard of all apps.
 * Sends once at start and every 12 h: random id, app version, device type/model, Android version, app language,
 * number of errors. Nothing about the user, the IPTV servers or what is watched. Can be switched off.
 * The answer can carry a message, a minimum version (forced update), feature switches or a block of this device.
 * Errors (message, stack trace, the last log lines before it, all redacted by [Redact]) are sent to /v1/report
 * about a minute after they happen, or at the next start after a crash, so the developer can see and fix them.
 */
object Telemetry {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    var message by mutableStateOf<RemoteMessage?>(null)
    var minBuild by mutableStateOf(0)
    var blocked by mutableStateOf(false)
    /** feature switches from the dashboard (unknown = on) */
    var flags by mutableStateOf<Map<String, Boolean>>(emptyMap())
    fun flag(name: String) = flags[name] ?: true

    fun start(ctx: Context) {
        if (BuildConfig.DASH_URL.isBlank()) return
        val app = ctx.applicationContext
        AppLog.onError = { reportSoon(app) }
        scope.launch {
            delay(15_000)
            while (true) {
                if (Prefs.s.stats) {
                    runCatching { ping(ctx) }.onFailure { AppLog.d("stats", "ping: ${it.message}") }
                    runCatching { sendReports(ctx) }.onFailure { AppLog.d("stats", "report: ${it.message}") }
                }
                delay(12 * 3_600_000L)
            }
        }
    }

    private var reportJob: Job? = null

    /** errors are collected for a minute (one request for a burst of errors), then sent */
    @Synchronized private fun reportSoon(ctx: Context) {
        if (reportJob?.isActive == true) return
        reportJob = scope.launch {
            delay(60_000)
            if (Prefs.s.stats) runCatching { sendReports(ctx) }.onFailure { AppLog.d("stats", "report: ${it.message}") }
        }
    }

    private fun device(ctx: Context): JSONObject {
        if (Prefs.s.statsId.isBlank()) Prefs.update { it.copy(statsId = UUID.randomUUID().toString().replace("-", "")) }
        val sw = ctx.resources.configuration.smallestScreenWidthDp
        return JSONObject()
            .put("app", "fa-iptv").put("id", Prefs.s.statsId)
            .put("ver", BuildConfig.VERSION_NAME).put("build", BuildConfig.VERSION_CODE)
            .put("kind", if (UiEnv.isTv) "tv" else if (sw >= 600) "tablet" else "phone")
            .put("model", "${Build.MANUFACTURER} ${Build.MODEL}".take(60)).put("android", Build.VERSION.RELEASE)
    }

    private fun sendReports(ctx: Context) {
        val pending = AppLog.pendingReports()
        if (pending.isEmpty()) return
        val arr = JSONArray()
        pending.forEach { runCatching { arr.put(JSONObject(it)) } }
        val body = device(ctx).put("reports", arr)
        val req = Request.Builder().url(BuildConfig.DASH_URL.trimEnd('/') + "/v1/report")
            .post(body.toString().toRequestBody("application/json".toMediaType())).build()
        Net.client.newCall(req).execute().use { r ->
            if (!r.isSuccessful) throw IllegalStateException("HTTP ${r.code}")
            AppLog.dropReports(pending)
        }
    }

    private fun ping(ctx: Context) {
        val body = device(ctx)
            .put("lang", Locales.current().ifBlank { java.util.Locale.getDefault().language })
            .put("errors", AppLog.errorCount)
        val req = Request.Builder().url(BuildConfig.DASH_URL.trimEnd('/') + "/v1/ping")
            .post(body.toString().toRequestBody("application/json".toMediaType())).build()
        Net.client.newCall(req).execute().use { r ->
            if (!r.isSuccessful) throw IllegalStateException("HTTP ${r.code}")
            AppLog.errorCount = 0
            val o = JSONObject(r.body!!.string())
            minBuild = o.optInt("minBuild")
            blocked = o.optBoolean("blocked")
            flags = o.optJSONObject("flags")?.let { f -> f.keys().asSequence().associateWith { f.optBoolean(it, true) } } ?: emptyMap()
            message = o.optJSONObject("message")?.let { m ->
                RemoteMessage(m.optString("id"), m.optString("ar"), m.optString("en"), m.optString("de"), m.optString("level") == "warn")
            }?.takeIf { it.id.isNotBlank() && it.id != Prefs.s.seenMessage && (it.ar + it.en + it.de).isNotBlank() }
        }
    }

    fun seen() { message?.let { m -> Prefs.update { it.copy(seenMessage = m.id) } }; message = null }
}
