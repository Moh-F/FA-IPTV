package com.mohdev.faiptv.core

import com.mohdev.faiptv.BuildConfig
import com.mohdev.faiptv.data.Net
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.HttpUrl.Companion.toHttpUrl
import okhttp3.Request
import org.json.JSONObject

/**
 * Place for the sun times (theme "by sun", screen saver), the same as the TV app:
 * a city typed by name or coordinates (sunLat/sunLon/sunCity, synced), else automatic: the place of this device's
 * internet address (the app's own server asks Cloudflare, nothing is stored there; renewed once a day), else the time zone.
 */
object SunPlace {
    data class City(val name: String, val where: String, val lat: Double, val lon: Double)

    private fun ok(lat: Double, lon: Double) = lat in -90.0..90.0 && lon in -180.0..180.0

    fun auto(s: AppSettings = Prefs.s) = !ok(s.sunLat, s.sunLon)

    fun place(s: AppSettings = Prefs.s): Pair<Double, Double> = when {
        ok(s.sunLat, s.sunLon) -> s.sunLat to s.sunLon
        ok(s.sunIpLat, s.sunIpLon) -> s.sunIpLat to s.sunIpLon
        else -> Sun.guess()
    }

    /** Name shown for the place: the chosen city, the city of the internet address, or "" (coordinates / time zone). */
    fun name(s: AppSettings = Prefs.s): String = when {
        !auto(s) -> s.sunCity
        ok(s.sunIpLat, s.sunIpLon) -> s.sunIpCity
        else -> ""
    }

    private fun get(url: String): String = Net.client.newCall(Request.Builder().url(url).header("User-Agent", "Mozilla/5.0 FA-IPTV").build()).execute().use { r ->
        if (!r.isSuccessful) throw IllegalStateException("HTTP ${r.code}")
        r.body!!.string()
    }

    /** Automatic place from the internet address; true = known (new or still fresh). */
    suspend fun refreshIp(force: Boolean = false): Boolean = withContext(Dispatchers.IO) {
        val s = Prefs.s
        if (BuildConfig.DASH_URL.isBlank()) return@withContext false
        if (!force && ok(s.sunIpLat, s.sunIpLon) && System.currentTimeMillis() - s.sunIpAt < 24 * 3_600_000L) return@withContext true
        runCatching {
            val o = JSONObject(get(BuildConfig.DASH_URL.trimEnd('/') + "/v1/geo"))
            val lat = o.optDouble("lat", 999.0); val lon = o.optDouble("lon", 999.0)
            if (!ok(lat, lon)) return@runCatching false
            val city = o.optString("city").ifBlank { o.optString("region") }
            Prefs.update { it.copy(sunIpLat = lat, sunIpLon = lon, sunIpCity = city, sunIpAt = System.currentTimeMillis()) }
            com.mohdev.faiptv.data.SaverData.reset()
            true
        }.getOrElse { AppLog.w("sun", "place from the internet address: ${it.message}"); false }
    }

    /** Cities by name (Open-Meteo geocoding, free, no key). */
    suspend fun search(name: String, lang: String): List<City> = withContext(Dispatchers.IO) {
        val q = name.trim()
        if (q.length < 2) return@withContext emptyList()
        val url = "https://geocoding-api.open-meteo.com/v1/search".toHttpUrl().newBuilder()
            .addQueryParameter("count", "8").addQueryParameter("format", "json")
            .addQueryParameter("language", lang).addQueryParameter("name", q).build().toString()
        parse(get(url))
    }

    fun parse(text: String): List<City> {
        val arr = JSONObject(text).optJSONArray("results") ?: return emptyList()
        return (0 until arr.length()).mapNotNull { i ->
            val r = arr.optJSONObject(i) ?: return@mapNotNull null
            val n = r.optString("name"); val lat = r.optDouble("latitude", 999.0); val lon = r.optDouble("longitude", 999.0)
            if (n.isBlank() || !ok(lat, lon)) return@mapNotNull null
            val where = listOf(r.optString("admin1"), r.optString("country")).filter { it.isNotBlank() && it != n }.joinToString(", ")
            City(n, where, Math.round(lat * 1e4) / 1e4, Math.round(lon * 1e4) / 1e4)
        }
    }
}
