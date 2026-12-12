package com.mohdev.faiptv

import com.mohdev.faiptv.core.Cloud
import com.mohdev.faiptv.core.SyncCrypto
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/** Same cases as tizen/test/run.js ("cloud: codes, ids, …"): both apps must find the same vault and link messages. */
class CloudTest {
    @Test
    fun codes() {
        val c = Cloud.newCode()
        assertTrue(c, Regex("^[2-9A-HJ-NP-Z]{4}(-[2-9A-HJ-NP-Z]{4}){3}$").matches(c))
        assertNotEquals(c, Cloud.newCode())
        assertEquals("ABCD-EFGH-JKMN-PQRS", Cloud.normCode(" abcd efgh-jkmn_pqrs "))
        assertEquals("my own pass phrase", Cloud.normCode(" my own pass phrase "))
        assertTrue(Cloud.isSyncCode("abcdefghjkmnpqrs"))
        assertEquals("K7P4-QX2Z", Cloud.normLink("k7p4 qx2z"))
        assertEquals("", Cloud.normLink("K7P4-QX2"))
        // public device number: the same on the TV (Cloud.deviceLabel in tizen/js/cloud.js)
        assertEquals("FA-3B9C-2D7E", Cloud.deviceLabel("3b9c2d7e"))
        assertEquals("FA-3B9C-2D7E", Cloud.deviceLabel("3b9c-2d7e-ffff"))
        assertEquals("0123-4567", Cloud.normLink(" 0123 4567 "))
        repeat(200) { val l = Cloud.newLinkCode(); assertTrue(l, Regex("^[0-9]{4}-[0-9]{4}$").matches(l)) }
    }

    @Test
    fun idsLikeTheTv() {
        assertEquals("365d9b456f9fcaf788f8a957f70c3e4f1a14e194db17290eeac1d0c31e99cf90", Cloud.vaultId("ABCD-EFGH-JKMN-PQRS"))
        val l = Cloud.linkIds("k7p4-qx2z")
        assertEquals("4497110129cd4baff6df3e54653db042eb2c638b3624fc9abbc9490719c64815", l.id)
        assertEquals("e5098e7e6647a17c99d6f0ff7e66549ae1808f6f69f7a3573397c0401aa00ebb", Cloud.hex(l.key))
    }

    @Test
    fun rawKeyRoundTrip() {
        val key = ByteArray(32) { it.toByte() }
        val plain = "{\"t\":\"sync\",\"code\":\"عربي\"}".toByteArray()
        assertArrayEquals(plain, SyncCrypto.decryptRaw(SyncCrypto.encryptRaw(plain, key), key))
        assertEquals(1 + 12 + plain.size + 16, SyncCrypto.encryptRaw(plain, key).size)
    }
}
