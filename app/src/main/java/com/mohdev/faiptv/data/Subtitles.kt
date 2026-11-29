package com.mohdev.faiptv.data

import android.content.Context
import com.mohdev.faiptv.BuildConfig
import com.mohdev.faiptv.core.AppLog
import com.mohdev.faiptv.core.Prefs
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONObject
import java.io.File
import java.net.URLEncoder

/** One subtitle found on OpenSubtitles. */
data class SubHit(val fileId: Long, val lang: String, val release: String, val downloads: Int, val hearing: Boolean)

/**
 * Subtitles from OpenSubtitles.com (REST API v1). Needs a free API key (Settings → Subtitles);
 * the account (user/password) raises the daily download limit.
 */
object Subtitles {
    private const val API = "https://api.opensubtitles.com/api/v1"
    private var token: String? = null
    private val json = "application/json".toMediaType()

    val ready get() = Prefs.s.osApiKey.isNotBlank()

    private fun req(path: String) = Request.Builder().url(API + path)
        .header("Api-Key", Prefs.s.osApiKey.trim())
        .header("User-Agent", "FA IPTV v${BuildConfig.VERSION_NAME}")
        .header("Accept", "application/json")
        .also { b -> token?.let { b.header("Authorization", "Bearer $it") } }

    private fun call(r: Request): JSONObject = Net.client.newCall(r).execute().use { resp ->
        val body = resp.body?.string().orEmpty()
        if (!resp.isSuccessful) throw IllegalStateException("OpenSubtitles HTTP ${resp.code}: " + runCatching { JSONObject(body).optString("message") }.getOrDefault("").take(120))
        JSONObject(body)
    }

    private fun login() {
        if (token != null || Prefs.s.osUser.isBlank() || Prefs.s.osPass.isBlank()) return
        runCatching {
            val o = JSONObject().put("username", Prefs.s.osUser.trim()).put("password", Prefs.s.osPass)
            token = call(req("/login").post(o.toString().toRequestBody(json)).build()).optString("token").ifBlank { null }
        }.onFailure { AppLog.w("subs", "login: ${it.message}") }
    }

    /** Film by title (and year), episode by series name + season + episode. */
    suspend fun search(title: String, season: Int?, episode: Int?, langs: String = Prefs.s.subLangs): List<SubHit> = withContext(Dispatchers.IO) {
        login()
        val clean = title.replace(Regex("""\s*[\[(].*?[\])]"""), " ").replace(Regex("""^\s*[A-Za-z]{2,3}\s*[|:\-]\s*"""), "").trim()
        val year = Regex("""\b(19|20)\d{2}\b""").find(title)?.value
        val q = StringBuilder("/subtitles?query=").append(URLEncoder.encode(clean.replace(Regex("""\b(19|20)\d{2}\b"""), "").trim(), "UTF-8"))
            .append("&languages=").append(URLEncoder.encode(langs.lowercase().replace(" ", ""), "UTF-8"))
        if (season != null && episode != null) q.append("&type=episode&season_number=$season&episode_number=$episode")
        else { q.append("&type=movie"); year?.let { q.append("&year=$it") } }
        val data = call(req(q.toString()).get().build()).optJSONArray("data") ?: return@withContext emptyList()
        (0 until data.length()).mapNotNull { i ->
            val a = data.getJSONObject(i).optJSONObject("attributes") ?: return@mapNotNull null
            val f = a.optJSONArray("files")?.optJSONObject(0) ?: return@mapNotNull null
            SubHit(f.optLong("file_id"), a.optString("language"), a.optString("release").ifBlank { f.optString("file_name") }, a.optInt("download_count"), a.optBoolean("hearing_impaired"))
        }.sortedWith(compareBy<SubHit> { langs.split(',').indexOf(it.lang).let { p -> if (p < 0) 99 else p } }.thenByDescending { it.downloads })
    }

    /** Downloads into the app's cache and returns the file (SRT). */
    suspend fun download(ctx: Context, hit: SubHit): File = withContext(Dispatchers.IO) {
        login()
        val o = call(req("/download").post(JSONObject().put("file_id", hit.fileId).put("sub_format", "srt").toString().toRequestBody(json)).build())
        val link = o.optString("link").ifBlank { throw IllegalStateException(o.optString("message", "no link")) }
        val dir = File(ctx.cacheDir, "subs").apply { mkdirs() }
        val out = File(dir, "${hit.fileId}.srt")
        Net.client.newCall(Request.Builder().url(link).build()).execute().use { r ->
            if (!r.isSuccessful) throw IllegalStateException("HTTP ${r.code}")
            out.writeBytes(r.body!!.bytes())
        }
        AppLog.i("subs", "downloaded ${hit.lang} (${o.optInt("remaining", -1)} left today)")
        out
    }
}
