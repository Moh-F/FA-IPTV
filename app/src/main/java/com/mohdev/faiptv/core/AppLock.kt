package com.mohdev.faiptv.core

import android.app.KeyguardManager
import android.content.Context
import android.content.SharedPreferences
import androidx.biometric.BiometricManager
import androidx.biometric.BiometricManager.Authenticators.BIOMETRIC_WEAK
import androidx.biometric.BiometricManager.Authenticators.DEVICE_CREDENTIAL
import androidx.biometric.BiometricPrompt
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.core.content.ContextCompat
import androidx.fragment.app.FragmentActivity
import java.security.MessageDigest
import java.security.SecureRandom

/**
 * Rules shared with the TV app (tizen/js/applock.js, AppLock.M) and unit-tested on both sides.
 */
object AppLockMath {
    const val FREE_TRIES = 5
    const val MIN_PATTERN = 4
    const val MIN_PASSWORD = 4

    /** Seconds to wait after [fails] wrong tries in a row: 5 free, then 30 s doubling, at most 15 minutes. */
    fun waitSeconds(fails: Int): Int {
        if (fails < FREE_TRIES) return 0
        val n = (fails - FREE_TRIES).coerceAtMost(5)
        return (30 shl n).coerceAtMost(900)
    }

    /** Grace before the lock comes back after leaving the app: "immediately" still lets a file picker or the camera return. */
    fun graceMs(afterMin: Int): Long = maxOf(10_000L, afterMin * 60_000L)

    /**
     * Pattern on the 3×3 grid (dots 0..8, row by row): a dot jumped over on a straight line is taken on the way,
     * as on the Android screen lock (0 → 2 also takes 1). Dots already used are ignored.
     */
    fun addDot(path: List<Int>, dot: Int): List<Int> {
        if (dot !in 0..8 || dot in path) return path
        val last = path.lastOrNull() ?: return listOf(dot)
        val r0 = last / 3; val c0 = last % 3; val r1 = dot / 3; val c1 = dot % 3
        val out = path.toMutableList()
        if ((r0 + r1) % 2 == 0 && (c0 + c1) % 2 == 0) {
            val mid = (r0 + r1) / 2 * 3 + (c0 + c1) / 2
            if (mid !in out) out += mid
        }
        out += dot
        return out
    }

    fun patternText(path: List<Int>) = path.joinToString("-")

    fun hash(salt: String, kind: String, secret: String): String =
        MessageDigest.getInstance("SHA-256").digest("fa-iptv-lock:$salt:$kind:$secret".toByteArray())
            .joinToString("") { "%02x".format(java.util.Locale.US, it) }
}

/**
 * App lock: asked when the app opens and when it comes back after [after] minutes.
 * Kinds: "pin" (the app's PIN = parental PIN, also on the TV), "password", "pattern" (touch screens).
 * Fingerprint / face can be added on top. Belongs to this device only: kept in its own preferences file,
 * outside settings.json, so it is never synced, never in a backup and never sent to the LAN page.
 */
object AppLock {
    private lateinit var sp: SharedPreferences

    var kind by mutableStateOf("off")
        private set
    var bio by mutableStateOf(false)
        private set
    var after by mutableIntStateOf(0)
        private set
    /** the lock screen is showing */
    var locked by mutableStateOf(false)
    var fails by mutableIntStateOf(0)
        private set
    var waitUntil by mutableLongStateOf(0L)
        private set

    private var started = false
    private var leftAt = 0L
    /** a system screen of our own (screen-lock check) is open: coming back from it does not lock */
    var ownScreen = false

    fun init(ctx: Context) {
        sp = ctx.getSharedPreferences("fa_applock", Context.MODE_PRIVATE)
        kind = sp.getString("kind", "off") ?: "off"
        bio = sp.getBoolean("bio", false)
        after = sp.getInt("after", 0)
        fails = sp.getInt("fails", 0)
        waitUntil = sp.getLong("until", 0L)
        if (sp.getString("salt", null) == null) {
            val b = ByteArray(12).also { SecureRandom().nextBytes(it) }
            sp.edit().putString("salt", b.joinToString("") { "%02x".format(java.util.Locale.US, it) }).apply()
        }
    }

    /** Lock in force: the PIN kind needs the app's PIN, the others their own secret. */
    val enabled: Boolean get() = when (kind) {
        "pin" -> Prefs.hasPin()
        "password", "pattern" -> !sp.getString("hash", null).isNullOrBlank()
        else -> false
    }

    /** First screen of this process. */
    fun onCreate() {
        if (started) return
        started = true
        if (enabled) lock()
    }

    fun onStop(changingConfig: Boolean) {
        if (changingConfig || ownScreen || locked) return
        leftAt = System.currentTimeMillis()
    }

    fun onStart() {
        if (ownScreen) { ownScreen = false; leftAt = 0L; return }
        val away = leftAt
        leftAt = 0L
        if (away > 0 && enabled && System.currentTimeMillis() - away >= AppLockMath.graceMs(after)) lock()
    }

    fun lock() {
        locked = true
        Prefs.unlocked = false   // parental PIN asked again too
    }

    private fun salt() = sp.getString("salt", "") ?: ""

    /** Checks a try for [k] (default: the current kind). Wrong tries count for the waiting time. */
    fun check(secret: String, k: String = kind): Boolean {
        if (System.currentTimeMillis() < waitUntil) return false
        val ok = when (k) {
            "pin" -> Prefs.checkPin(secret)
            "password", "pattern" -> AppLockMath.hash(salt(), k, secret) == sp.getString("hash", null)
            else -> true
        }
        if (ok) resetFails() else {
            fails++
            val w = AppLockMath.waitSeconds(fails)
            waitUntil = if (w > 0) System.currentTimeMillis() + w * 1000L else 0L
            sp.edit().putInt("fails", fails).putLong("until", waitUntil).apply()
        }
        return ok
    }

    private fun resetFails() {
        fails = 0; waitUntil = 0L
        sp.edit().putInt("fails", 0).putLong("until", 0L).apply()
    }

    fun unlock() { resetFails(); locked = false }

    /** Turns the lock on with [k]; password and pattern bring their secret. */
    fun set(k: String, secret: String = "") {
        val e = sp.edit().putString("kind", k)
        if (k == "password" || k == "pattern") e.putString("hash", AppLockMath.hash(salt(), k, secret)) else e.remove("hash")
        if (k == "off") e.putBoolean("bio", false)
        e.apply()
        kind = k
        if (k == "off") bio = false
        resetFails()
    }

    fun changeBio(on: Boolean) { bio = on; sp.edit().putBoolean("bio", on).apply() }
    fun changeAfter(min: Int) { after = min; sp.edit().putInt("after", min).apply() }

    // ---------------------------------------------------------------- fingerprint / face, device screen lock
    fun bioAvailable(ctx: Context) =
        runCatching { BiometricManager.from(ctx).canAuthenticate(BIOMETRIC_WEAK) == BiometricManager.BIOMETRIC_SUCCESS }.getOrDefault(false)

    /** The device has a screen lock (PIN / pattern / password of the phone): used when the app's secret is forgotten. */
    fun deviceSecure(ctx: Context) =
        runCatching { ctx.getSystemService(KeyguardManager::class.java)?.isDeviceSecure == true }.getOrDefault(false)

    /**
     * Fingerprint / face prompt of the system. [screenLock] also allows the phone's own PIN / pattern
     * (for a forgotten secret); then there is no cancel button of ours.
     */
    fun prompt(act: FragmentActivity, title: String, cancel: String, screenLock: Boolean, onOk: () -> Unit) {
        val info = BiometricPrompt.PromptInfo.Builder().setTitle(title).apply {
            if (screenLock) setAllowedAuthenticators(BIOMETRIC_WEAK or DEVICE_CREDENTIAL)
            else setAllowedAuthenticators(BIOMETRIC_WEAK).setNegativeButtonText(cancel)
        }.build()
        ownScreen = true
        runCatching {
            BiometricPrompt(act, ContextCompat.getMainExecutor(act), object : BiometricPrompt.AuthenticationCallback() {
                override fun onAuthenticationSucceeded(result: BiometricPrompt.AuthenticationResult) { ownScreen = false; onOk() }
                override fun onAuthenticationError(errorCode: Int, errString: CharSequence) { ownScreen = false }
            }).authenticate(info)
        }.onFailure { ownScreen = false; AppLog.e("lock", "biometric prompt", it) }
    }
}
