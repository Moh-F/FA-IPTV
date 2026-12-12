package com.mohdev.faiptv.core

/**
 * Typed codes: which characters, how many, dashes every 4. The field shows the whole shape at once ("1234-____")
 * and only takes what fits. Same rules as FA.CodeMask in tizen/js/cloud.js and the pages /m and /p of the dashboard
 * (tests: CodeMaskTest.kt ↔ tizen/test/run.js "code mask").
 */
object CodeMask {
    private const val DIGITS = "0123456789"
    /** Crockford base32 of the licence server (dashboard/src/license.js). */
    private const val CROCK = "0123456789ABCDEFGHJKMNPQRSTVWXYZ"

    class Fmt(val chars: String, val len: Int, val group: Int = 4, val crock: Boolean = false) {
        val digits: Boolean get() = chars == DIGITS
    }

    /** temporary code: link a device, add to "My devices" */
    val LINK = Fmt(DIGITS, 8)
    val SYNC = Fmt(Cloud.ALPHA, 16)
    /** licence activation code */
    val VOUCHER = Fmt(CROCK, 12, crock = true)
    /** licence key (move to another device) */
    val LICKEY = Fmt(CROCK, 16, crock = true)
    val PIN = Fmt(DIGITS, 8, group = 0)

    /** Only the allowed characters, upper case; in licence codes I/L → 1, O → 0, U → V (like the server). */
    fun clean(f: Fmt, s: String): String {
        val sb = StringBuilder()
        for (ch in s.uppercase(java.util.Locale.US)) {
            if (sb.length >= f.len) break
            val c = if (f.crock) when (ch) { 'I', 'L' -> '1'; 'O' -> '0'; 'U' -> 'V'; else -> ch } else ch
            if (c in f.chars) sb.append(c)
        }
        return sb.toString()
    }
    fun group(f: Fmt, raw: String): String = if (f.group > 0 && raw.isNotEmpty()) raw.chunked(f.group).joinToString("-") else raw
    fun format(f: Fmt, s: String): String = group(f, clean(f, s))
    /** The whole shape, e.g. "____-____". */
    fun template(f: Fmt): String = group(f, "_".repeat(f.len))
    /** The part of the shape still to type after the formatted text: "1234" → "-____". */
    fun rest(f: Fmt, formatted: String): String = template(f).drop(formatted.length)
    /** Position in the formatted text after the first n characters. */
    fun caret(f: Fmt, n: Int): Int = if (f.group > 0 && n > 0) n + (n - 1) / f.group else n
    fun done(f: Fmt, s: String): Boolean = clean(f, s).length == f.len
}
