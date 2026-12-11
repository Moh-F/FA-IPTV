package com.mohdev.faiptv

import com.mohdev.faiptv.core.LicPayload
import com.mohdev.faiptv.core.License
import org.bouncycastle.crypto.params.Ed25519PrivateKeyParameters
import org.bouncycastle.crypto.signers.Ed25519Signer
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Test
import java.security.SecureRandom
import java.util.Base64

/** Same cases as tizen/test/run.js ("licence token and rules") and dashboard/test/license.test.js. */
class LicenseTest {
    private val priv = Ed25519PrivateKeyParameters(SecureRandom())
    private val pub = Base64.getEncoder().encodeToString(priv.generatePublicKey().encoded)
    private val b64u = Base64.getUrlEncoder().withoutPadding()
    private val now = 1_765_400_000_000L
    private val day = 86_400_000L
    private val fp = License.hashId("wv:00112233")

    /** signed the way the server does it: Ed25519 over the JSON text */
    private fun token(o: JSONObject): String {
        val text = o.toString().toByteArray()
        val s = Ed25519Signer(); s.init(true, priv); s.update(text, 0, text.size)
        return b64u.encodeToString(text) + "." + b64u.encodeToString(s.generateSignature())
    }
    private fun payload(st: String = "trial", exp: Long = now + 7 * day) = JSONObject()
        .put("v", 1).put("app", "fa-iptv").put("fp", fp).put("pub", License.pubId(fp)).put("st", st).put("exp", exp)
        .put("grace", 7 * day).put("iat", now).put("off", now + 14 * day).put("plan", JSONObject.NULL).put("key", JSONObject.NULL)

    @Test fun ids() {
        assertEquals(64, fp.length)
        assertEquals("FA-A46E-5D2B", License.pubId("a46e5d2b" + fp.drop(8)))
        // the same hash as the TV app and the server use: sha256("fa-iptv-lic-v1:" + id)
        val md = java.security.MessageDigest.getInstance("SHA-256").digest("fa-iptv-lic-v1:wv:00112233".toByteArray())
        assertEquals(md.joinToString("") { "%02x".format(it) }, fp)
        assertEquals("ABCD-EFGH-1234-5678", License.fmtKey("ABCDEFGH12345678"))
    }

    @Test fun verify() {
        val ok = License.verify(token(payload()), fp, pub)
        assertNotNull(ok)
        assertEquals("trial", ok!!.st)
        assertNull(ok.key)
        assertNull("another device", License.verify(token(payload()), License.hashId("wv:other"), pub))
        assertNull("no public key", License.verify(token(payload()), fp, ""))
        val parts = token(payload()).split('.')
        val fake = JSONObject(String(Base64.getUrlDecoder().decode(parts[0]))).put("st", "active")
        assertNull("changed payload", License.verify(b64u.encodeToString(fake.toString().toByteArray()) + "." + parts[1], fp, pub))
        assertNull("garbage", License.verify("abc", fp, pub))
    }

    private fun p(st: String, exp: Long) = LicPayload("fa-iptv", fp, st, exp, 7 * day, now, now + 14 * day, null, null)
    private fun d(q: LicPayload?, at: Long, first: Long = 0) = License.decide(q, at, 0, first).let { listOf(it.st, it.canPlay, it.days) }

    @Test fun rules() {
        val trial = p("trial", now + 7 * day)
        assertEquals(listOf("trial", true, 6), d(trial, now + day))
        assertEquals(listOf("expired", false, 0), d(trial, now + 8 * day))
        assertEquals("clock turned back", listOf("trial", true, 7), d(trial, now - 30 * day))
        assertEquals("offline too long", listOf("needcheck", false, 0), d(trial, now + 15 * day))
        val active = p("active", now + 30 * day).copy(off = now + 60 * day)
        assertEquals(listOf("grace", true, 6), d(active, now + 31 * day))
        assertEquals(listOf("expired", false, 0), d(active, now + 38 * day))
        assertEquals(listOf("off", true, 0), d(p("off", 0), now + 100 * day))
        assertEquals(listOf("blocked", false, 0), d(p("blocked", 0), now))
        assertEquals("never checked, new install", listOf("unknown", true, 0), d(null, now, now - day))
        assertEquals("never checked for days", listOf("needcheck", false, 0), d(null, now, now - 4 * day))
    }
}
