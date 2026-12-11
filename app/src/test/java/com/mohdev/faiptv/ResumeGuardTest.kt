package com.mohdev.faiptv

import com.mohdev.faiptv.data.Kind
import com.mohdev.faiptv.data.PlayRequest
import com.mohdev.faiptv.player.ResumeGuard
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** Watch position between episodes: same rules as the Tizen player (screens-player.js, resumeCheck). */
class ResumeGuardTest {
    private fun ep(id: String, at: Long) = PlayRequest(url = "http://x/$id.mp4", title = "S", kind = Kind.SERIES, key = "ep:$id", startAtMs = at)

    @Test fun fromStartSavesAtOnce() {
        val g = ResumeGuard()
        g.arm(ep("1", 0), now = 0)
        assertEquals("ep:1", g.key)
        assertTrue(g.ok)
        assertNull(g.check(0, true, 10_000))
    }

    @Test fun noSaveUntilTheSavedPointIsReached() {
        val g = ResumeGuard()
        g.arm(ep("2", 1_200_000), now = 0)
        assertFalse(g.ok)
        assertNull(g.check(0, true, 1_000))           // the start seek is still on its way
        assertNull(g.check(1_195_000, true, 1_500))   // landed (within 20 s)
        assertTrue(g.ok)
    }

    @Test fun seeksAgainWhenTheStartSeekWasIgnored() {
        val g = ResumeGuard()
        g.arm(ep("3", 600_000), now = 0)
        assertNull(g.check(3_000, false, 3_000))      // not playing yet
        assertEquals(600_000L, g.check(3_000, true, 3_000))
        assertNull(g.check(4_000, true, 4_000))       // waits before the next try
        assertEquals(600_000L, g.check(6_000, true, 6_000))
        assertEquals(600_000L, g.check(9_000, true, 9_000))
        assertNull(g.check(12_000, true, 12_000))     // 3 tries: the stream cannot seek, its real position counts
        assertTrue(g.ok)
    }

    @Test fun liveNeverWaits() {
        val g = ResumeGuard()
        g.arm(PlayRequest(url = "http://x/1.ts", title = "L", kind = Kind.LIVE, key = "live:1", startAtMs = 90_000), now = 0)
        assertTrue(g.ok)
    }
}
