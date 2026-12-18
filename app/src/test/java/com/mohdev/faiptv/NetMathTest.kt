package com.mohdev.faiptv

import com.mohdev.faiptv.core.NetMath
import org.junit.Assert.assertEquals
import org.junit.Test

/** Same cases as tizen/test/run.js ("net check"), so both apps judge a connection the same way. */
class NetMathTest {
    @Test fun stats() {
        val s = NetMath.stats(listOf(20L, null, 40L, 30L))
        assertEquals(4, s.sent); assertEquals(3, s.ok); assertEquals(20L, s.minMs); assertEquals(30L, s.avgMs); assertEquals(15L, s.jitterMs); assertEquals(25, s.lossPct)
        val none = NetMath.stats(listOf(null, null))
        assertEquals(0, none.ok); assertEquals(100, none.lossPct)
        assertEquals(0L, NetMath.stats(listOf(55L)).jitterMs)
    }

    @Test fun levels() {
        assertEquals("ok", NetMath.level(NetMath.stats(listOf(20L, 25L, 22L))))
        assertEquals("slow", NetMath.level(NetMath.stats(listOf(20L, null, 22L, 21L, 20L))))
        assertEquals("slow", NetMath.level(NetMath.stats(listOf(320L, 330L))))
        assertEquals("slow", NetMath.level(NetMath.stats(listOf(20L, 300L, 20L))))
        assertEquals("bad", NetMath.level(NetMath.stats(listOf(20L, null))))
        assertEquals("bad", NetMath.level(NetMath.stats(listOf(900L, 950L))))
        assertEquals("down", NetMath.level(NetMath.stats(listOf(null, null, null))))
    }

    @Test fun speed() {
        assertEquals(8.0, NetMath.mbps(10_000_000, 10_000), 1e-9)
        assertEquals(0.0, NetMath.mbps(5, 0), 1e-9)
        assertEquals("4k", NetMath.verdict(25.0)); assertEquals("fhd", NetMath.verdict(12.0)); assertEquals("hd", NetMath.verdict(5.0))
        assertEquals("sd", NetMath.verdict(3.0)); assertEquals("low", NetMath.verdict(1.0))
        assertEquals("8.0", NetMath.fmt(8.0)); assertEquals("12.3", NetMath.fmt(12.34)); assertEquals("153", NetMath.fmt(152.6))
    }

    @Test fun causes() {
        assertEquals("offline", NetMath.cause(false, "ok", "ok"))
        assertEquals("no_internet", NetMath.cause(true, "down", ""))
        assertEquals("server_down", NetMath.cause(true, "ok", "down"))
        assertEquals("server_down", NetMath.cause(true, "", "down"))
        assertEquals("server_login", NetMath.cause(true, "ok", "ok", "auth"))
        assertEquals("internet_slow", NetMath.cause(true, "slow", "slow"))
        assertEquals("server_slow", NetMath.cause(true, "ok", "bad"))
        assertEquals("", NetMath.cause(true, "ok", "ok"))
        assertEquals("", NetMath.cause(true, "", ""))
    }

    @Test fun origin() {
        assertEquals("http://h.tv:8080/", NetMath.origin("http://h.tv:8080/get.php?username=a"))
        assertEquals("https://x.org/", NetMath.origin(" https://x.org"))
        assertEquals("", NetMath.origin("file:list.m3u"))
    }

    /** Same vectors as "net check: months and days left" in tizen/test/run.js. */
    @Test fun left() {
        val now = 1797163200000L // 2026-12-13 12:00 UTC
        assertEquals(listOf(2, 23), NetMath.left(now, 1804507200000L)!!.toList()) // 2027-03-08
        assertEquals(listOf(1, 1), NetMath.left(1801353600000L, 1803859200000L)!!.toList()) // Jan 31 → Mar 1: Feb 28 + 1 day
        assertEquals(listOf(0, 0), NetMath.left(now, 1797181200000L)!!.toList()) // 5 hours
        assertEquals(listOf(0, 0), NetMath.left(now, 1797246000000L)!!.toList()) // 23 hours
        assertEquals(listOf(12, 0), NetMath.left(now, 1828699200000L)!!.toList()) // one year
        assertEquals(null, NetMath.left(now, now))
        assertEquals(null, NetMath.left(now, now - 1))
    }
}
