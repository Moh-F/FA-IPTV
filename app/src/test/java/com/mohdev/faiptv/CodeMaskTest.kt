package com.mohdev.faiptv

import com.mohdev.faiptv.core.CodeMask
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/** Same cases as tizen/test/run.js ("code mask"): every code field behaves the same in both apps and on the web. */
class CodeMaskTest {
    @Test
    fun masks() {
        val m = CodeMask
        assertEquals("1234-5678", m.format(m.LINK, "12a3 4-56789"))
        assertEquals("1234", m.format(m.LINK, "1234"))
        assertEquals("1234-5", m.format(m.LINK, "12345"))
        assertEquals("-____", m.rest(m.LINK, "1234"))
        assertEquals("____-____", m.rest(m.LINK, ""))
        assertEquals("ABCD-EFGH-JKMN-PQRS", m.format(m.SYNC, "abcd efgh jkmn pqrs tu"))
        assertEquals("AB", m.format(m.SYNC, "a0b1o"))
        assertEquals("AB12-CD34-EF56", m.format(m.VOUCHER, "ab12-cd34-ef56"))
        assertEquals("110V", m.format(m.VOUCHER, "iloU"))
        assertEquals("XXXX-XXXX-XXXX-XXXX", m.format(m.LICKEY, "x".repeat(20)))
        assertEquals("12345678", m.format(m.PIN, "12a34567890"))
        assertEquals(4, m.caret(m.LINK, 4))
        assertEquals(6, m.caret(m.LINK, 5))
        assertTrue(m.done(m.LINK, "1234-5678"))
        assertFalse(m.done(m.LINK, "1234-567"))
        assertEquals("____-____-____", m.template(m.VOUCHER))
    }
}
