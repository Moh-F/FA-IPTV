package com.mohdev.faiptv

import com.mohdev.faiptv.core.AppLockMath
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotEquals
import org.junit.Test

/** Same cases as tizen/test/run.js (AppLock.M). */
class AppLockMathTest {
    @Test fun waiting() {
        assertEquals(listOf(0, 0, 0, 0, 0, 30, 60, 120, 240, 480, 900, 900, 900), (0..12).map { AppLockMath.waitSeconds(it) })
    }

    @Test fun grace() {
        assertEquals(10_000L, AppLockMath.graceMs(0))
        assertEquals(300_000L, AppLockMath.graceMs(5))
    }

    @Test fun patternTakesJumpedDots() {
        var p = listOf<Int>()
        for (d in listOf(0, 2, 8, 6)) p = AppLockMath.addDot(p, d)
        assertEquals(listOf(0, 1, 2, 5, 8, 7, 6), p)
        // diagonal through the centre, used dots ignored
        assertEquals(listOf(0, 4, 8), AppLockMath.addDot(listOf(0), 8))
        assertEquals(listOf(4, 0, 8), AppLockMath.addDot(listOf(4, 0), 8))
        assertEquals(listOf(0, 1), AppLockMath.addDot(listOf(0, 1), 1))
        // knight move: nothing in between
        assertEquals(listOf(0, 5), AppLockMath.addDot(listOf(0), 5))
        assertEquals("0-1-2", AppLockMath.patternText(listOf(0, 1, 2)))
    }

    @Test fun hashDependsOnSaltAndKind() {
        val a = AppLockMath.hash("s1", "password", "abcd")
        assertEquals(64, a.length)
        assertEquals(a, AppLockMath.hash("s1", "password", "abcd"))
        assertNotEquals(a, AppLockMath.hash("s2", "password", "abcd"))
        assertNotEquals(a, AppLockMath.hash("s1", "pattern", "abcd"))
    }
}
