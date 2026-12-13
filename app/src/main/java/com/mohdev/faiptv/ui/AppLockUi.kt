package com.mohdev.faiptv.ui

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.gestures.detectDragGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.systemBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Fingerprint
import androidx.compose.material.icons.filled.Lock
import androidx.compose.material3.Button
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.input.key.Key
import androidx.compose.ui.input.key.KeyEventType
import androidx.compose.ui.input.key.key
import androidx.compose.ui.input.key.onPreviewKeyEvent
import androidx.compose.ui.input.key.type
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import androidx.fragment.app.FragmentActivity
import com.mohdev.faiptv.R
import com.mohdev.faiptv.core.AppLock
import com.mohdev.faiptv.core.AppLockMath
import com.mohdev.faiptv.core.Prefs
import kotlinx.coroutines.delay
import kotlin.math.hypot

/** Full screen in front of everything until the app is unlocked (core/AppLock.kt). */
@Composable
fun LockScreen() {
    val ctx = LocalContext.current
    val act = ctx as? FragmentActivity
    // Back leaves the app (to the launcher) instead of opening what lies behind the lock
    BackHandler { act?.moveTaskToBack(true) }
    val bioOn = AppLock.bio && remember { AppLock.bioAvailable(ctx) }
    val secure = remember { AppLock.deviceSecure(ctx) }
    val title = stringResource(R.string.app_lock_bio_title)
    val cancel = stringResource(R.string.app_lock_use_secret)
    var help by remember { mutableStateOf(false) }
    fun askBio() { act?.let { AppLock.prompt(it, title, cancel, screenLock = false) { AppLock.unlock() } } }
    LaunchedEffect(Unit) { if (bioOn) { delay(350); askBio() } }
    Box(
        Modifier.fillMaxSize().background(Brush.linearGradient(listOf(Brand.Navy, Brand.Navy2))).systemBarsPadding(),
        contentAlignment = Alignment.Center,
    ) {
        Column(
            Modifier.widthIn(max = 460.dp).fillMaxWidth().verticalScroll(rememberScrollState()).padding(20.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            Image(painterResource(R.drawable.app_logo), null, Modifier.size(72.dp).clip(RoundedCornerShape(18.dp)))
            Spacer(Modifier.height(10.dp))
            Row(verticalAlignment = Alignment.CenterVertically) {
                Icon(Icons.Default.Lock, null, Modifier.size(20.dp), tint = MaterialTheme.colorScheme.primary)
                Spacer(Modifier.width(6.dp))
                Text(stringResource(R.string.app_lock_title), color = MaterialTheme.colorScheme.onBackground, fontSize = 20.sp, fontWeight = FontWeight.Bold)
            }
            Spacer(Modifier.height(14.dp))
            LockPad(AppLock.kind, create = false) { if (AppLock.check(it)) { AppLock.unlock(); true } else false }
            Spacer(Modifier.height(10.dp))
            if (bioOn) TextButton(onClick = ::askBio) {
                Icon(Icons.Default.Fingerprint, null)
                Spacer(Modifier.width(8.dp))
                Text(stringResource(R.string.app_lock_use_bio))
            }
            TextButton(onClick = {
                if (secure && act != null) AppLock.prompt(act, title, cancel, screenLock = true) { AppLock.unlock() } else help = true
            }) { Text(stringResource(if (secure) R.string.app_lock_forgot else R.string.app_lock_forgot_short), textAlign = TextAlign.Center) }
        }
    }
    if (help) AlertDialog(
        onDismissRequest = { help = false },
        text = { Text(stringResource(R.string.app_lock_forgot_help)) },
        confirmButton = { TextButton(onClick = { help = false }) { Text(stringResource(R.string.action_ok)) } },
    )
}

/** The lock input in a dialog: checking the current lock or choosing a new password / pattern in the settings. */
@Composable
fun LockPadDialog(kind: String, create: Boolean, onDismiss: () -> Unit, onSecret: (String) -> Boolean) {
    Dialog(onDismissRequest = onDismiss, properties = DialogProperties(usePlatformDefaultWidth = false)) {
        Column(
            Modifier.padding(16.dp).widthIn(max = 460.dp).clip(RoundedCornerShape(24.dp)).background(dialogBackground())
                .border(1.dp, MaterialTheme.colorScheme.outline, RoundedCornerShape(24.dp)).padding(20.dp)
                .verticalScroll(rememberScrollState()),
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            LockPad(kind, create, onSecret)
            TextButton(onClick = onDismiss) { Text(stringResource(R.string.action_cancel)) }
        }
    }
}

/**
 * Input for one kind of lock. [create]: a new password / pattern, asked twice. [onSecret] gets the entry and
 * answers true when it is accepted (the caller closes), false when wrong.
 */
@Composable
fun LockPad(kind: String, create: Boolean, onSecret: (String) -> Boolean) {
    var first by remember(kind, create) { mutableStateOf<String?>(null) }
    var error by remember(kind, create) { mutableStateOf<Int?>(null) }
    // waiting after too many wrong tries (counts down)
    var now by remember { mutableLongStateOf(System.currentTimeMillis()) }
    val waitS = if (create) 0L else ((AppLock.waitUntil - now + 999) / 1000).coerceAtLeast(0)
    LaunchedEffect(AppLock.waitUntil) { while (System.currentTimeMillis() < AppLock.waitUntil) { now = System.currentTimeMillis(); delay(500) }; now = System.currentTimeMillis() }

    fun enter(v: String): Boolean {
        if (waitS > 0) return false
        if (!create) {
            val ok = onSecret(v)
            now = System.currentTimeMillis()
            error = if (ok) null else R.string.app_lock_wrong
            return ok
        }
        val min = if (kind == "pattern") AppLockMath.MIN_PATTERN else AppLockMath.MIN_PASSWORD
        val len = if (kind == "pattern") v.split('-').size else v.length
        if (len < min) { error = if (kind == "pattern") R.string.app_lock_new_pattern else R.string.app_lock_new_password; return false }
        val f = first
        if (f == null) { first = v; error = null; return true }
        if (f != v) { first = null; error = R.string.app_lock_mismatch; return false }
        onSecret(v)
        return true
    }

    val prompt = when {
        create && first != null -> if (kind == "pattern") R.string.app_lock_repeat_pattern else R.string.app_lock_repeat_password
        create -> if (kind == "pattern") R.string.app_lock_new_pattern else R.string.app_lock_new_password
        kind == "pattern" -> R.string.app_lock_draw
        kind == "password" -> R.string.app_lock_enter_password
        else -> R.string.pin_enter
    }
    Text(stringResource(prompt), color = MaterialTheme.colorScheme.onSurface, fontSize = 16.sp, textAlign = TextAlign.Center)
    Spacer(Modifier.height(6.dp))
    val msg = if (waitS > 0) stringResource(R.string.app_lock_wait, waitS.toInt()) else error?.let { stringResource(it) }
    Text(msg ?: " ", color = MaterialTheme.colorScheme.error, fontSize = 14.sp, textAlign = TextAlign.Center, modifier = Modifier.height(22.dp))
    Spacer(Modifier.height(8.dp))
    when (kind) {
        "pattern" -> PatternPad { enter(AppLockMath.patternText(it)) }
        "password" -> PasswordEntry(first) { enter(it) }
        else -> PinPad(if (create) 0 else Prefs.s.pinLen) { enter(it) }
    }
}

@Composable
private fun PasswordEntry(step: String?, onEnter: (String) -> Boolean) {
    var pw by remember(step) { mutableStateOf("") }
    val fr = remember { FocusRequester() }
    LaunchedEffect(step) { delay(120); runCatching { fr.requestFocus() } }
    fun go() { if (pw.isNotEmpty()) onEnter(pw); pw = "" }
    QrTextField(
        value = pw, onValueChange = { pw = it.take(64) }, singleLine = true,
        visualTransformation = PasswordVisualTransformation(),
        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password),
        keyboardActions = KeyboardActions(onDone = { go() }),
        modifier = Modifier.fillMaxWidth().focusRequester(fr),
    )
    Spacer(Modifier.height(10.dp))
    Button(onClick = { go() }) { Text(stringResource(R.string.action_ok)) }
}

/** Digits on the screen (touch and remote) and from the remote's number keys. */
@Composable
private fun PinPad(len: Int, onEnter: (String) -> Boolean) {
    var pin by remember { mutableStateOf("") }
    val fr = remember { FocusRequester() }
    LaunchedEffect(Unit) { delay(120); runCatching { fr.requestFocus() } }
    fun submit() { if (pin.length >= 4) { onEnter(pin); pin = "" } }
    // a PIN of known length: exactly that many boxes, checked as soon as the last digit is typed
    fun add(d: Char) { if (pin.length < 8) { pin += d; if (len >= 4 && pin.length == len) submit() } }
    val keys = listOf("1", "2", "3", "4", "5", "6", "7", "8", "9", "⌫", "0", "✓")
    Column(
        Modifier.onPreviewKeyEvent { e ->
            if (e.type != KeyEventType.KeyDown) return@onPreviewKeyEvent false
            val d = when (e.key) {
                Key.Zero, Key.NumPad0 -> '0'; Key.One, Key.NumPad1 -> '1'; Key.Two, Key.NumPad2 -> '2'; Key.Three, Key.NumPad3 -> '3'
                Key.Four, Key.NumPad4 -> '4'; Key.Five, Key.NumPad5 -> '5'; Key.Six, Key.NumPad6 -> '6'; Key.Seven, Key.NumPad7 -> '7'
                Key.Eight, Key.NumPad8 -> '8'; Key.Nine, Key.NumPad9 -> '9'; else -> null
            }
            when {
                d != null -> { add(d); true }
                e.key == Key.Backspace || e.key == Key.Delete -> { pin = pin.dropLast(1); true }
                e.key == Key.NumPadEnter -> { submit(); true }
                else -> false
            }
        },
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        // dots: as many as the PIN has digits; not known yet: at least 4, one more for every digit typed (up to 8)
        CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Ltr) {
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.height(18.dp)) {
                repeat(if (len >= 4) len else maxOf(4, pin.length)) { i ->
                    val on = i < pin.length
                    Box(
                        Modifier.size(14.dp).clip(CircleShape)
                            .background(if (on) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.surfaceVariant)
                    )
                }
            }
            Spacer(Modifier.height(14.dp))
            keys.chunked(3).forEachIndexed { r, row ->
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    row.forEachIndexed { c, k ->
                        FocusCard(
                            onClick = { when (k) { "⌫" -> pin = pin.dropLast(1); "✓" -> submit(); else -> add(k[0]) } },
                            modifier = Modifier.size(width = 76.dp, height = 56.dp),
                            focusRequester = if (r == 1 && c == 1) fr else null, zoom = 1.06f,
                        ) {
                            Text(k, fontSize = 24.sp, fontWeight = FontWeight.Medium, color = MaterialTheme.colorScheme.onSurface, modifier = Modifier.align(Alignment.Center))
                        }
                    }
                }
                Spacer(Modifier.height(10.dp))
            }
        }
    }
}

/** 3×3 pattern drawn with a finger (touch screens only). */
@Composable
private fun PatternPad(onDone: (List<Int>) -> Unit) {
    var path by remember { mutableStateOf(listOf<Int>()) }
    var finger by remember { mutableStateOf<Offset?>(null) }
    val done by rememberUpdatedState(onDone)
    val dot = MaterialTheme.colorScheme.onSurfaceVariant
    val line = MaterialTheme.colorScheme.primary
    Canvas(
        Modifier.size(264.dp).pointerInput(Unit) {
            fun at(p: Offset): Int? {
                val cell = size.width / 3f
                val c = (p.x / cell).toInt(); val r = (p.y / cell).toInt()
                if (c !in 0..2 || r !in 0..2) return null
                return if (hypot(p.x - (c + .5f) * cell, p.y - (r + .5f) * cell) < cell * .36f) r * 3 + c else null
            }
            detectDragGestures(
                onDragStart = { o -> path = at(o)?.let { listOf(it) } ?: emptyList(); finger = o },
                onDragEnd = { val p = path; path = emptyList(); finger = null; if (p.isNotEmpty()) done(p) },
                onDragCancel = { path = emptyList(); finger = null },
            ) { ch, _ ->
                finger = ch.position
                at(ch.position)?.let { path = AppLockMath.addDot(path, it) }
            }
        }
    ) {
        val cell = size.width / 3f
        fun center(i: Int) = Offset((i % 3 + .5f) * cell, (i / 3 + .5f) * cell)
        for (i in 1 until path.size) drawLine(line, center(path[i - 1]), center(path[i]), strokeWidth = 8.dp.toPx(), cap = StrokeCap.Round)
        val f = finger
        if (f != null && path.isNotEmpty()) drawLine(line.copy(alpha = .6f), center(path.last()), f, strokeWidth = 6.dp.toPx(), cap = StrokeCap.Round)
        for (i in 0..8) {
            val used = i in path
            drawCircle(if (used) line else dot, radius = (if (used) 13 else 9).dp.toPx(), center = center(i))
        }
    }
}
