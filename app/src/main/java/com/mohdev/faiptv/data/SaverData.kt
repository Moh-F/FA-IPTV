package com.mohdev.faiptv.data

import com.mohdev.faiptv.core.AppLog
import com.mohdev.faiptv.core.Prefs
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.Request
import org.json.JSONArray
import org.json.JSONObject
import java.util.Calendar
import java.util.Locale

data class Weather(val temp: Double, val code: Int, val max: Double, val min: Double, val tMax: Double, val tMin: Double, val tCode: Int, val at: Long)

/** Five prayers (+ sunrise) of today as "HH:mm"; source: the mosque's Mawaqit page or a calculation for the place. */
data class Prayers(val times: List<Pair<String, String>>, val source: String, val day: Int)

/** Weather (Open-Meteo, free, no key) and prayer times for the screen saver. Cached. */
object SaverData {
    private var weather: Weather? = null
    private var prayers: Prayers? = null

    private fun get(url: String): String = Net.client.newCall(Request.Builder().url(url).header("User-Agent", "Mozilla/5.0 FA-IPTV").build()).execute().use { r ->
        if (!r.isSuccessful) throw IllegalStateException("HTTP ${r.code}")
        r.body!!.string()
    }

    suspend fun weather(lat: Double, lon: Double): Weather? = withContext(Dispatchers.IO) {
        weather?.takeIf { System.currentTimeMillis() - it.at < 30 * 60_000 }?.let { return@withContext it }
        runCatching {
            val o = JSONObject(get(String.format(Locale.US,
                "https://api.open-meteo.com/v1/forecast?latitude=%.4f&longitude=%.4f&current=temperature_2m,weather_code&daily=weather_code,temperature_2m_max,temperature_2m_min&timezone=auto&forecast_days=2", lat, lon)))
            val c = o.getJSONObject("current"); val d = o.getJSONObject("daily")
            fun arr(k: String) = d.getJSONArray(k)
            Weather(
                c.getDouble("temperature_2m"), c.getInt("weather_code"),
                arr("temperature_2m_max").getDouble(0), arr("temperature_2m_min").getDouble(0),
                arr("temperature_2m_max").getDouble(1), arr("temperature_2m_min").getDouble(1), arr("weather_code").getInt(1),
                System.currentTimeMillis(),
            ).also { weather = it }
        }.onFailure { AppLog.w("saver", "weather: ${it.message}") }.getOrNull()
    }

    suspend fun prayers(lat: Double, lon: Double, names: List<String>): Prayers? = withContext(Dispatchers.IO) {
        val today = Calendar.getInstance().get(Calendar.DAY_OF_YEAR)
        prayers?.takeIf { it.day == today }?.let { return@withContext it }
        val url = Prefs.s.mawaqitUrl.trim()
        val fromMawaqit = if (url.startsWith("http")) runCatching {
            // the mosque page carries its configuration as JSON: "times":["05:40","12:31",...] and "shuruq":"07:51"
            val html = get(url)
            val times = Regex(""""times"\s*:\s*\[([^\]]+)]""").find(html)?.groupValues?.get(1)
                ?.split(',')?.map { it.trim().trim('"') }?.filter { Regex("""\d{1,2}:\d{2}""").matches(it) }
            val shuruq = Regex(""""shuruq"\s*:\s*"(\d{1,2}:\d{2})"""").find(html)?.groupValues?.get(1)
            if (times != null && times.size >= 5) {
                val t = times.take(5)
                Prayers(listOf(names[0] to t[0], names[1] to (shuruq ?: "")) + (2..5).map { names[it] to t[it - 1] }, "Mawaqit", today)
            } else null
        }.onFailure { AppLog.w("saver", "mawaqit: ${it.message}") }.getOrNull() else null
        (fromMawaqit ?: runCatching {
            // calculated (Aladhan, method of the Turkish Diyanet, common in Germany)
            val o = JSONObject(get(String.format(Locale.US, "https://api.aladhan.com/v1/timings/%d?latitude=%.4f&longitude=%.4f&method=13", System.currentTimeMillis() / 1000, lat, lon)))
            val t = o.getJSONObject("data").getJSONObject("timings")
            val keys = listOf("Fajr", "Sunrise", "Dhuhr", "Asr", "Maghrib", "Isha")
            Prayers(keys.mapIndexed { i, k -> names[i] to t.getString(k).take(5) }, "Aladhan", today)
        }.onFailure { AppLog.w("saver", "aladhan: ${it.message}") }.getOrNull())?.also { prayers = it }
    }

    fun reset() { prayers = null; weather = null }

    /** WMO weather code → symbol */
    fun icon(code: Int, night: Boolean = false): String = when (code) {
        0 -> if (night) "🌙" else "☀️"
        1, 2 -> if (night) "☁️" else "🌤️"
        3 -> "☁️"
        45, 48 -> "🌫️"
        in 51..57 -> "🌦️"
        in 61..67, in 80..82 -> "🌧️"
        in 71..77, 85, 86 -> "❄️"
        in 95..99 -> "⛈️"
        else -> "🌡️"
    }

    @Suppress("unused") private fun JSONArray.strings() = (0 until length()).map { getString(it) }
}
