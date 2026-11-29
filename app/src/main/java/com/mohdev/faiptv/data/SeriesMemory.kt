package com.mohdev.faiptv.data

import android.content.Context
import kotlinx.serialization.Serializable
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import java.io.File
import java.util.concurrent.ConcurrentHashMap

/** Per series: where the intro ends, and the chosen audio / subtitle language (kept for all its episodes). */
@Serializable
data class SeriesPref(val introEndMs: Long = 0, val audio: String = "", val text: String = "", val at: Long = 0)

object SeriesMemory {
    const val DEFAULT_INTRO_MS = 85_000L
    private val json = Json { ignoreUnknownKeys = true }
    private lateinit var file: File
    private val map = ConcurrentHashMap<String, SeriesPref>()

    fun init(ctx: Context) {
        file = File(ctx.filesDir, "series.json")
        runCatching { map.putAll(json.decodeFromString<Map<String, SeriesPref>>(file.readText())) }
    }

    operator fun get(seriesId: String): SeriesPref = map[seriesId] ?: SeriesPref()
    fun introEnd(seriesId: String) = this[seriesId].introEndMs.takeIf { it > 10_000 } ?: DEFAULT_INTRO_MS

    private fun edit(id: String, f: (SeriesPref) -> SeriesPref) {
        map[id] = f(this[id]).copy(at = System.currentTimeMillis())
        runCatching { file.writeText(json.encodeToString(map.toMap())) }
    }

    fun setIntro(id: String, ms: Long) = edit(id) { it.copy(introEndMs = ms) }
    fun setAudio(id: String, lang: String) = edit(id) { it.copy(audio = lang) }
    /** "off" = subtitles switched off */
    fun setText(id: String, lang: String) = edit(id) { it.copy(text = lang) }
}
