package com.mohdev.faiptv

import com.mohdev.faiptv.core.Sun
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.util.Calendar
import java.util.TimeZone
import kotlin.math.abs

class SunTest {
    private fun utc(y: Int, m: Int, d: Int, h: Int, min: Int) = Calendar.getInstance(TimeZone.getTimeZone("UTC")).apply { clear(); set(y, m - 1, d, h, min) }.timeInMillis

    @Test fun berlinMidsummer() {
        val (r, s) = Sun.times(utc(2026, 6, 21, 12, 0), 52.52, 13.40)!!
        assertTrue(abs(r - utc(2026, 6, 21, 2, 43)) < 5 * 60_000)
        assertTrue(abs(s - utc(2026, 6, 21, 19, 33)) < 5 * 60_000)
    }

    @Test fun dayAndNight() {
        assertFalse(Sun.isNight(utc(2026, 11, 28, 11, 0), 52.52, 13.40))
        assertTrue(Sun.isNight(utc(2026, 11, 28, 18, 0), 52.52, 13.40))
        assertTrue(Sun.isNight(utc(2026, 11, 28, 4, 0), 52.52, 13.40))
    }
}
