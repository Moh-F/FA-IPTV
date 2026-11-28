package com.mohdev.faiptv.core

import java.util.Calendar
import java.util.TimeZone
import kotlin.math.acos
import kotlin.math.asin
import kotlin.math.atan
import kotlin.math.cos
import kotlin.math.floor
import kotlin.math.sin
import kotlin.math.tan

/** Sunrise / sunset (NOAA almanac method, ±2 min) — for the light/dark theme that follows the sun. */
object Sun {
    private fun rad(d: Double) = Math.toRadians(d)
    private fun deg(r: Double) = Math.toDegrees(r)
    private fun norm(x: Double, m: Double) = ((x % m) + m) % m

    /** UTC millis of sunrise and sunset on the UTC day containing [at]; null = polar day/night (then [polarDay] tells which). */
    fun times(at: Long, lat: Double, lon: Double): Pair<Long, Long>? {
        val c = Calendar.getInstance(TimeZone.getTimeZone("UTC")).apply { timeInMillis = at }
        val n = c.get(Calendar.DAY_OF_YEAR)
        c.set(Calendar.HOUR_OF_DAY, 0); c.set(Calendar.MINUTE, 0); c.set(Calendar.SECOND, 0); c.set(Calendar.MILLISECOND, 0)
        val day0 = c.timeInMillis
        fun ut(rising: Boolean): Double? {
            val lngHour = lon / 15
            val t = n + ((if (rising) 6.0 else 18.0) - lngHour) / 24
            val m = 0.9856 * t - 3.289
            val l = norm(m + 1.916 * sin(rad(m)) + 0.020 * sin(rad(2 * m)) + 282.634, 360.0)
            var ra = norm(deg(atan(0.91764 * tan(rad(l)))), 360.0)
            ra += floor(l / 90) * 90 - floor(ra / 90) * 90
            ra /= 15
            val sinDec = 0.39782 * sin(rad(l))
            val cosDec = cos(asin(sinDec))
            val cosH = (cos(rad(90.833)) - sinDec * sin(rad(lat))) / (cosDec * cos(rad(lat)))
            if (cosH > 1 || cosH < -1) return null
            val h = (if (rising) 360 - deg(acos(cosH)) else deg(acos(cosH))) / 15
            val tt = h + ra - 0.06571 * t - 6.622
            return norm(tt - lngHour, 24.0)
        }
        val r = ut(true) ?: return null
        var s = ut(false) ?: return null
        if (s < r) s += 24
        return (day0 + (r * 3_600_000).toLong()) to (day0 + (s * 3_600_000).toLong())
    }

    fun polarDay(at: Long, lat: Double): Boolean {
        val summerNorth = Calendar.getInstance().apply { timeInMillis = at }.get(Calendar.MONTH) in 3..8
        return (lat > 0) == summerNorth
    }

    fun isNight(at: Long, lat: Double, lon: Double): Boolean {
        times(at, lat, lon) ?: return !polarDay(at, lat)
        // the UTC day can be shifted against local midnight: check yesterday's/tomorrow's window too
        for (d in -1..1) {
            val (r, s) = times(at + d * 86_400_000L, lat, lon) ?: continue
            if (at in r until s) return false
        }
        return true
    }

    /** Rough place when none was set: from the time zone (city table, else latitude 50° and the zone's longitude). */
    fun guess(tz: TimeZone = TimeZone.getDefault()): Pair<Double, Double> {
        val known = mapOf(
            "Europe/Berlin" to (52.52 to 13.40), "Europe/Vienna" to (48.21 to 16.37), "Europe/Zurich" to (47.37 to 8.54),
            "Europe/Amsterdam" to (52.37 to 4.90), "Europe/Brussels" to (50.85 to 4.35), "Europe/Paris" to (48.86 to 2.35),
            "Europe/London" to (51.51 to -0.13), "Europe/Stockholm" to (59.33 to 18.07), "Europe/Copenhagen" to (55.68 to 12.57),
            "Europe/Oslo" to (59.91 to 10.75), "Europe/Istanbul" to (41.01 to 28.98), "Europe/Madrid" to (40.42 to -3.70),
            "Europe/Rome" to (41.90 to 12.50), "Asia/Damascus" to (33.51 to 36.29), "Asia/Beirut" to (33.89 to 35.50),
            "Asia/Amman" to (31.95 to 35.93), "Asia/Baghdad" to (33.31 to 44.37), "Asia/Riyadh" to (24.71 to 46.68),
            "Asia/Dubai" to (25.20 to 55.27), "Asia/Kuwait" to (29.38 to 47.99), "Asia/Qatar" to (25.29 to 51.53),
            "Africa/Cairo" to (30.04 to 31.24), "Africa/Casablanca" to (33.57 to -7.59), "Africa/Tunis" to (36.81 to 10.18),
            "Africa/Algiers" to (36.75 to 3.06), "America/New_York" to (40.71 to -74.01), "America/Chicago" to (41.88 to -87.63),
            "America/Los_Angeles" to (34.05 to -118.24), "America/Toronto" to (43.65 to -79.38),
        )
        return known[tz.id] ?: (50.0 to tz.rawOffset / 3_600_000.0 * 15)
    }
}
