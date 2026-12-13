package com.mohdev.faiptv.ui

import kotlinx.coroutines.launch
import androidx.compose.foundation.focusable
import androidx.compose.foundation.gestures.animateScrollBy
import androidx.compose.foundation.verticalScroll
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.layout.heightIn
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.basicMarquee
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.RadioButton
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.focus.focusProperties
import androidx.compose.foundation.focusGroup
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.input.key.Key
import androidx.compose.ui.input.key.KeyEventType
import androidx.compose.ui.input.key.key
import androidx.compose.ui.input.key.onPreviewKeyEvent
import androidx.compose.ui.input.key.type
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil.compose.SubcomposeAsyncImage
import com.mohdev.faiptv.R
import com.mohdev.faiptv.core.Prefs
import java.text.DateFormat
import java.util.Date
import java.util.Locale
import com.mohdev.faiptv.core.Locales

/** Device facts set by MainActivity. */
object UiEnv {
    var isTv = false
    var pipSupported = false
    var inPip by mutableStateOf(false)
    @Volatile var foreground = false
    /** last key press / touch (screen saver) */
    @Volatile var lastInput = System.currentTimeMillis()
    var saver by mutableStateOf(false)
}

/** Card that works with touch AND the TV remote: focus ring, slight zoom, Menu key = long press. */
@OptIn(ExperimentalFoundationApi::class)
@Composable
fun FocusCard(
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    onLongClick: (() -> Unit)? = null,
    onFocus: (() -> Unit)? = null,
    shape: Shape = RoundedCornerShape(12.dp),
    selected: Boolean = false,
    color: Color = MaterialTheme.colorScheme.surfaceContainer,
    focusRequester: FocusRequester? = null,
    zoom: Float = 1.03f,
    /** name shown under the card while focused (for icon-only buttons) */
    tip: String? = null,
    content: @Composable BoxScope.(focused: Boolean) -> Unit,
) {
    var focused by remember { mutableStateOf(false) }
    val press = remember { LongArray(2) }
    val scale by animateFloatAsState(if (focused) zoom else 1f, label = "focus")
    val primary = MaterialTheme.colorScheme.primary
    Box(
        modifier
            .graphicsLayer { scaleX = scale; scaleY = scale }
            .clip(shape)
            .background(if (selected) primary.copy(alpha = 0.18f) else color)
            .then(if (focused) Modifier.border(2.dp, primary, shape) else Modifier)
            .then(if (focusRequester != null) Modifier.focusRequester(focusRequester) else Modifier)
            .onFocusChanged {
                if (it.isFocused != focused) {
                    focused = it.isFocused
                    if (it.isFocused) { focusRequester?.let { fr -> ItemFocus.focused(fr) }; onFocus?.invoke() }
                }
            }
            .onPreviewKeyEvent { e ->
                // holding OK (0.5 s) = long press, on every remote: handled here so it never also opens the item
                val ok = e.key == Key.DirectionCenter || e.key == Key.Enter || e.key == Key.NumPadEnter
                // after a long press the menu opens while OK is still held: its first entry must not get that press
                if (ok && OkKey.swallow) {
                    if (e.type == KeyEventType.KeyUp) OkKey.swallow = false
                    return@onPreviewKeyEvent true
                }
                if (ok && onLongClick != null) {
                    val now = System.currentTimeMillis()
                    when (e.type) {
                        KeyEventType.KeyDown -> {
                            if (e.nativeKeyEvent.repeatCount == 0) { press[0] = now; press[1] = 0 }
                            else if (press[1] == 0L && now - press[0] >= 500) { press[1] = 1; OkKey.swallow = true; onLongClick() }
                        }
                        KeyEventType.KeyUp -> {
                            if (press[0] > 0 && press[1] == 0L) { if (now - press[0] >= 600) onLongClick() else onClick() }
                            press[0] = 0; press[1] = 0
                        }
                    }
                    return@onPreviewKeyEvent true
                }
                when {
                    onLongClick != null && e.key == Key.Menu && e.type == KeyEventType.KeyUp -> { onLongClick(); true }
                    // game pads / some remotes: A = OK, Y = menu
                    e.key == Key.ButtonA && e.type == KeyEventType.KeyUp -> { onClick(); true }
                    onLongClick != null && e.key == Key.ButtonY && e.type == KeyEventType.KeyUp -> { onLongClick(); true }
                    else -> false
                }
            }
            .combinedClickable(onClick = onClick, onLongClick = onLongClick),
    ) {
        content(focused)
        if (focused && tip != null) Tip(tip)
    }
}

@Composable
fun NetImage(url: String, modifier: Modifier = Modifier, contentScale: ContentScale = ContentScale.Crop, fallback: String = "") {
    if (url.isBlank()) {
        Placeholder(fallback, modifier)
        return
    }
    SubcomposeAsyncImage(
        model = url,
        contentDescription = null,
        modifier = modifier,
        contentScale = contentScale,
        loading = { Placeholder(fallback, Modifier.fillMaxSize()) },
        error = { Placeholder(fallback, Modifier.fillMaxSize()) },
    )
}

@Composable
fun Placeholder(text: String, modifier: Modifier) {
    Box(modifier.background(MaterialTheme.colorScheme.surfaceVariant), contentAlignment = Alignment.Center) {
        Text(
            text.trim().take(2).uppercase(), color = MaterialTheme.colorScheme.onSurfaceVariant,
            fontWeight = FontWeight.Bold, fontSize = 16.sp,
        )
    }
}

@Composable
fun SectionTitle(text: String, modifier: Modifier = Modifier) {
    Text(
        text, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold,
        modifier = modifier.padding(horizontal = 16.dp, vertical = 8.dp),
    )
}

@Composable
fun LoadingBox(modifier: Modifier = Modifier) {
    Box(modifier.fillMaxSize(), contentAlignment = Alignment.Center) { CircularProgressIndicator() }
}

@Composable
fun EmptyBox(text: String, modifier: Modifier = Modifier, icon: ImageVector? = null, action: (@Composable () -> Unit)? = null) {
    Column(modifier.fillMaxSize().padding(24.dp), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center) {
        if (icon != null) Icon(icon, null, Modifier.size(48.dp), tint = MaterialTheme.colorScheme.onSurfaceVariant)
        Spacer(Modifier.height(12.dp))
        Text(text, color = MaterialTheme.colorScheme.onSurfaceVariant, textAlign = TextAlign.Center)
        if (action != null) { Spacer(Modifier.height(16.dp)); action() }
    }
}

@Composable
fun Chip(text: String, selected: Boolean, onClick: () -> Unit, modifier: Modifier = Modifier, locked: Boolean = false) {
    FocusCard(
        onClick = onClick, modifier = modifier, shape = RoundedCornerShape(50), selected = selected,
        color = MaterialTheme.colorScheme.surfaceContainerHigh,
    ) {
        Text(
            (if (locked) "🔒 " else "") + text, maxLines = 1, overflow = TextOverflow.Ellipsis,
            modifier = Modifier.padding(horizontal = 14.dp, vertical = 8.dp),
            color = if (selected) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurface,
            fontWeight = if (selected) FontWeight.Bold else FontWeight.Normal,
        )
    }
}

fun fmtTime(ms: Long): String = DateFormat.getTimeInstance(DateFormat.SHORT, Locales.num()).format(Date(ms))
fun fmtDay(ms: Long): String = DateFormat.getDateInstance(DateFormat.MEDIUM, Locales.num()).format(Date(ms))
fun fmtDayShort(ms: Long): String = java.text.SimpleDateFormat("EEE d.M", Locales.num()).format(Date(ms))

fun fmtDur(ms: Long): String {
    val s = (ms / 1000).coerceAtLeast(0)
    val h = s / 3600
    val m = (s % 3600) / 60
    val sec = s % 60
    return if (h > 0) "%d:%02d:%02d".format(Locale.US, h, m, sec) else "%02d:%02d".format(Locale.US, m, sec)
}

fun fmtSize(bytes: Long): String = when {
    bytes > 1L shl 30 -> "%.2f GB".format(Locale.US, bytes / (1L shl 30).toDouble())
    bytes > 1L shl 20 -> "%.1f MB".format(Locale.US, bytes / (1L shl 20).toDouble())
    else -> "${bytes / 1024} KB"
}

/** Enter a PIN, or create one first when none exists. Calls [onOk] when the user may pass. */
@Composable
fun PinDialog(onDismiss: () -> Unit, onOk: () -> Unit, forceCreate: Boolean = false) {
    val create = forceCreate || !Prefs.hasPin()
    var pin by remember { mutableStateOf("") }
    var error by remember { mutableStateOf(false) }
    val fr = remember { FocusRequester() }
    LaunchedEffect(Unit) { runCatching { fr.requestFocus() } }
    fun submit() {
        if (create) {
            if (pin.length >= 4) { Prefs.setPin(pin); Prefs.unlocked = true; onOk() } else error = true
        } else if (Prefs.checkPin(pin)) { Prefs.unlocked = true; onOk() } else { error = true; pin = "" }
    }
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text(stringResource(if (create) R.string.pin_new else R.string.pin_enter)) },
        text = {
            Column {
                QrTextField(
                    value = pin,
                    onValueChange = { v ->
                        pin = v.filter { it.isDigit() }.take(8); error = false
                        // known length: checked as soon as the last digit is typed (like the PIN pads)
                        if (!create && Prefs.s.pinLen >= 4 && pin.length == Prefs.s.pinLen) submit()
                    },
                    singleLine = true,
                    visualTransformation = PasswordVisualTransformation(),
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.NumberPassword),
                    isError = error,
                    modifier = Modifier.focusRequester(fr).fillMaxWidth(),
                )
                if (error) Text(stringResource(R.string.pin_wrong), color = MaterialTheme.colorScheme.error, fontSize = 13.sp)
            }
        },
        confirmButton = { TextButton(onClick = ::submit) { Text(stringResource(R.string.action_ok)) } },
        dismissButton = { TextButton(onClick = onDismiss) { Text(stringResource(R.string.action_cancel)) } },
    )
}

/** Single-choice list dialog. */
@Composable
fun <T> ChoiceDialog(title: String, options: List<Pair<T, String>>, selected: T?, onDismiss: () -> Unit, onPick: (T) -> Unit) {
    // the cursor starts on the current choice (not on the first line)
    val sel = options.indexOfFirst { it.first == selected }.coerceAtLeast(0)
    val list = androidx.compose.foundation.lazy.rememberLazyListState(initialFirstVisibleItemIndex = (sel - 2).coerceAtLeast(0))
    val fr = remember { androidx.compose.ui.focus.FocusRequester() }
    LaunchedEffect(Unit) { repeat(5) { kotlinx.coroutines.delay(60); if (runCatching { fr.requestFocus() }.isSuccess) return@LaunchedEffect } }
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text(title) },
        text = {
            LazyColumn(state = list) {
                itemsIndexed(options) { i, (v, label) ->
                    FocusCard(onClick = { onPick(v) }, Modifier.fillMaxWidth().padding(vertical = 2.dp).then(if (i == sel) Modifier.focusRequester(fr) else Modifier), color = Color.Transparent, zoom = 1f) {
                        Row(Modifier.padding(horizontal = 8.dp, vertical = 4.dp), verticalAlignment = Alignment.CenterVertically) {
                            RadioButton(selected = v == selected, onClick = null)
                            Spacer(Modifier.width(8.dp))
                            Text(label)
                        }
                    }
                }
            }
        },
        confirmButton = { TextButton(onClick = onDismiss) { Text(stringResource(R.string.action_close)) } },
    )
}

@Composable
fun ConfirmDialog(text: String, onDismiss: () -> Unit, onConfirm: () -> Unit) {
    AlertDialog(
        onDismissRequest = onDismiss,
        text = { Text(text) },
        confirmButton = { TextButton(onClick = { onConfirm(); onDismiss() }) { Text(stringResource(R.string.action_ok)) } },
        dismissButton = { TextButton(onClick = onDismiss) { Text(stringResource(R.string.action_cancel)) } },
    )
}


/** Per-item focus requesters for lazy lists, so focus can enter a list at the first fully visible item. */
class ItemFocus {
    private val map = HashMap<Any, FocusRequester>()
    fun req(key: Any): FocusRequester = map.getOrPut(key) { FocusRequester().also { owner[it] = this to key } }

    companion object {
        /** focus requester → its list and key: a focused card tells its list "I was the last one" */
        internal val owner = java.util.WeakHashMap<FocusRequester, Pair<ItemFocus, Any>>()
        fun focused(fr: FocusRequester) { owner[fr]?.let { (f, k) -> f.last = k } }
    }
    fun has(key: Any) = map.containsKey(key)
    /** item that had the focus last: coming back into the list lands there again (if visible) */
    var last: Any? = null
}

/** When the remote moves focus into this list from outside, land on the first fully visible item (not the one opposite). */
@OptIn(androidx.compose.ui.ExperimentalComposeUiApi::class)
fun Modifier.enterAtFirstVisible(state: androidx.compose.foundation.lazy.LazyListState, items: ItemFocus): Modifier =
    this.focusProperties {
        enter = {
            val info = state.layoutInfo.visibleItemsInfo
            val back = items.last?.takeIf { l -> info.any { it.key == l } }
            val k = back ?: (info.firstOrNull { it.offset >= state.layoutInfo.viewportStartOffset } ?: info.firstOrNull())?.key
            if (k != null && items.has(k)) items.req(k) else FocusRequester.Default
        }
    }.focusGroup()

@OptIn(androidx.compose.ui.ExperimentalComposeUiApi::class)
fun Modifier.enterAtFirstVisible(state: androidx.compose.foundation.lazy.grid.LazyGridState, items: ItemFocus): Modifier =
    this.focusProperties {
        enter = {
            val info = state.layoutInfo.visibleItemsInfo
            val back = items.last?.takeIf { l -> info.any { it.key == l } }
            val k = back ?: (info.firstOrNull { it.offset.y >= state.layoutInfo.viewportStartOffset } ?: info.firstOrNull())?.key
            if (k != null && items.has(k)) items.req(k) else FocusRequester.Default
        }
    }.focusGroup()

/** Simple action list dialog (long-press menus). */
@Composable
fun ActionMenu(title: String, actions: List<Pair<String, () -> Unit>>, onDismiss: () -> Unit) {
    val first = remember { FocusRequester() }
    LaunchedEffect(Unit) { runCatching { first.requestFocus() } }
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text(title, Modifier.fillMaxWidth(), maxLines = 3, overflow = TextOverflow.Ellipsis, style = centeredText) },
        text = {
            LazyColumn(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                items(actions.size) { i ->
                    val (label, action) = actions[i]
                    FocusCard(
                        onClick = { onDismiss(); action() }, modifier = Modifier.fillMaxWidth(), zoom = 1f,
                        focusRequester = if (i == 0) first else null,
                    ) { Text(label, Modifier.fillMaxWidth().padding(14.dp), style = centeredText) }
                }
            }
        },
        confirmButton = { TextButton(onClick = onDismiss) { Text(stringResource(R.string.action_close)) } },
    )
}

@Composable
fun TextInputDialog(title: String, initial: String, onDismiss: () -> Unit, mask: com.mohdev.faiptv.core.CodeMask.Fmt? = null, onSave: (String) -> Unit) {
    val M = com.mohdev.faiptv.core.CodeMask
    var t by remember { mutableStateOf(if (mask != null) M.clean(mask, initial) else initial) }
    val fr = remember { FocusRequester() }
    LaunchedEffect(Unit) { runCatching { fr.requestFocus() } }
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text(title) },
        text = {
            if (mask == null) QrTextField(t, { t = it }, Modifier.fillMaxWidth().focusRequester(fr), singleLine = true)
            else QrTextField(
                t, { t = M.clean(mask, it) }, Modifier.fillMaxWidth().focusRequester(fr), singleLine = true, title = title,
                visualTransformation = CodeMaskTransformation(mask, MaterialTheme.colorScheme.onSurface.copy(alpha = 0.4f)),
                keyboardOptions = KeyboardOptions(
                    keyboardType = if (mask.digits) KeyboardType.Number else KeyboardType.Ascii,
                    capitalization = androidx.compose.ui.text.input.KeyboardCapitalization.Characters,
                ),
                // codes read left to right in the Arabic interface too; fixed-width digits so the shape does not jump
                textStyle = androidx.compose.material3.LocalTextStyle.current.copy(
                    textDirection = androidx.compose.ui.text.style.TextDirection.Ltr, textAlign = androidx.compose.ui.text.style.TextAlign.Left,
                    fontFeatureSettings = "tnum", fontSize = 22.sp, letterSpacing = 1.sp,
                ),
            )
        },
        confirmButton = { TextButton(onClick = { onSave(if (mask != null) M.format(mask, t) else t); onDismiss() }) { Text(stringResource(R.string.action_save)) } },
        dismissButton = { TextButton(onClick = onDismiss) { Text(stringResource(R.string.action_cancel)) } },
    )
}

/** QR code (for opening the phone page). */
@Composable
fun QrCode(text: String, modifier: Modifier = Modifier) {
    val bmp = remember(text) {
        runCatching {
            val m = com.google.zxing.qrcode.QRCodeWriter().encode(text, com.google.zxing.BarcodeFormat.QR_CODE, 0, 0, mapOf(com.google.zxing.EncodeHintType.MARGIN to 1))
            val w = m.width
            val px = IntArray(w * w) { i -> if (m.get(i % w, i / w)) 0xFF000000.toInt() else 0xFFFFFFFF.toInt() }
            android.graphics.Bitmap.createBitmap(px, w, w, android.graphics.Bitmap.Config.ARGB_8888).asImageBitmap()
        }.getOrNull()
    }
    if (bmp != null) {
        androidx.compose.foundation.Image(
            bmp, null, modifier.clip(RoundedCornerShape(8.dp)).background(Color.White).padding(6.dp),
            filterQuality = androidx.compose.ui.graphics.FilterQuality.None,
        )
    }
}

/** Digits that do not jump around while they change (tabular figures). */
val tabular = androidx.compose.ui.text.TextStyle(fontFeatureSettings = "tnum")

/** Date and time as configured (German order dd.MM.yyyy, 24/12 h, seconds). */
fun clockText(ms: Long = System.currentTimeMillis()): Pair<String, String> {
    val s = Prefs.s
    val loc = Locales.num()
    val time = when {
        s.clock24 && s.clockSeconds -> "HH:mm:ss"
        s.clock24 -> "HH:mm"
        s.clockSeconds -> "h:mm:ss a"
        else -> "h:mm a"
    }
    val date = when (s.dateFormat) { "day" -> "EE, dd.MM."; "long" -> "EEEE, d. MMMM yyyy"; else -> "dd.MM.yyyy" }
    return java.text.SimpleDateFormat(date, loc).format(Date(ms)) to java.text.SimpleDateFormat(time, loc).format(Date(ms))
}

@Composable
fun ClockView(color: Color, size: Float = 18f, modifier: Modifier = Modifier, center: Boolean = false) {
    if (!Prefs.s.showClock && !Prefs.s.showDate) return
    var now by remember { mutableStateOf(System.currentTimeMillis()) }
    LaunchedEffect(Unit) { while (true) { kotlinx.coroutines.delay(if (Prefs.s.clockSeconds) 1000 else 5000); now = System.currentTimeMillis() } }
    val (d, t) = clockText(now)
    Column(modifier, horizontalAlignment = if (center) Alignment.CenterHorizontally else Alignment.End) {
        if (Prefs.s.showClock) Text(t, color = color, fontSize = size.sp, fontWeight = FontWeight.Medium, style = tabular)
        if (Prefs.s.showDate) Text(d, color = color, fontSize = (size * 0.66f).sp, style = tabular)
    }
}

/** Small, unobtrusive "updating channels and media" indicator in a corner. */
@Composable
fun RefreshBadge(modifier: Modifier = Modifier) {
    val p = com.mohdev.faiptv.data.Repo.progress ?: return
    val s = Prefs.s
    if (!s.refreshBadge) return
    val scale = when (s.badgeSize) { "s" -> 0.8f; "l" -> 1.3f; else -> 1f }
    val c = when (s.badgeColor) { "white" -> Color.White; "amber" -> Brand.Amber; "green" -> Color(0xFF34D399); else -> MaterialTheme.colorScheme.primary }
    Row(
        modifier.padding(12.dp).clip(RoundedCornerShape(50))
            .background(Color(0xFF0B1220).copy(alpha = s.badgeOpacity / 100f))
            .padding(horizontal = (10 * scale).dp, vertical = (5 * scale).dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        if (p < 0f) CircularProgressIndicator(Modifier.size((12 * scale).dp), strokeWidth = 2.dp, color = c)
        else androidx.compose.material3.LinearProgressIndicator(
            progress = { p }, modifier = Modifier.width((60 * scale).dp).height((4 * scale).dp).clip(RoundedCornerShape(2.dp)),
            color = c, trackColor = Color(0x33FFFFFF),
        )
        Spacer(Modifier.width((8 * scale).dp))
        Text(
            if (p < 0f) "⟳" else "${(p * 100).toInt()}%", color = Color.White, fontSize = (11 * scale).sp, style = tabular,
        )
    }
}

/** Several choices (checkboxes). */
@Composable
fun MultiChoiceDialog(title: String, options: List<Pair<String, String>>, selected: Set<String>, header: (@Composable () -> Unit)? = null, onDismiss: () -> Unit, onSave: (Set<String>) -> Unit) {
    var sel by remember { mutableStateOf(selected) }
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text(title) },
        text = {
            Column {
                header?.invoke()
                LazyColumn(Modifier.height(360.dp)) {
                    items(options) { (k, label) ->
                        FocusCard(onClick = { sel = if (k in sel) sel - k else sel + k }, modifier = Modifier.fillMaxWidth().padding(vertical = 1.dp), color = Color.Transparent, zoom = 1f) {
                            Row(Modifier.padding(horizontal = 6.dp, vertical = 2.dp), verticalAlignment = Alignment.CenterVertically) {
                                androidx.compose.material3.Checkbox(k in sel, null)
                                Text(label)
                            }
                        }
                    }
                }
            }
        },
        confirmButton = { TextButton(onClick = { onSave(sel); onDismiss() }) { Text(stringResource(R.string.action_save)) } },
        dismissButton = { TextButton(onClick = onDismiss) { Text(stringResource(R.string.action_cancel)) } },
    )
}

/** A number chosen freely: − / + (also ◀ ▶ on the remote, held = fast), quick values, or typed in. */
data class NumReq(val title: String, val value: Int, val min: Int, val max: Int, val step: Int, val unit: String, val zeroLabel: String? = null, val presets: List<Int> = emptyList(), val pick: (Int) -> Unit)

@OptIn(androidx.compose.foundation.layout.ExperimentalLayoutApi::class)
@Composable
fun NumberDialog(r: NumReq, onDismiss: () -> Unit) {
    var v by remember { mutableStateOf(r.value.coerceIn(r.min, r.max)) }
    var typed by remember { mutableStateOf("") }
    fun label(x: Int) = if (x == 0 && r.zeroLabel != null) r.zeroLabel else (if (r.min < 0 && x > 0) "+" else "") + "$x ${r.unit}".trim()
    fun bump(d: Int, fast: Boolean) { v = (v + d * r.step * (if (fast) 5 else 1)).coerceIn(r.min, r.max) }
    val fr = remember { androidx.compose.ui.focus.FocusRequester() }
    LaunchedEffect(Unit) { repeat(5) { kotlinx.coroutines.delay(60); if (runCatching { fr.requestFocus() }.isSuccess) return@LaunchedEffect } }
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text(r.title) },
        text = {
            Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = androidx.compose.foundation.layout.Arrangement.spacedBy(12.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    FocusCard(onClick = { bump(-1, false) }, onLongClick = { bump(-1, true) }, shape = androidx.compose.foundation.shape.CircleShape) {
                        Text("−", fontSize = 28.sp, modifier = Modifier.padding(horizontal = 18.dp, vertical = 4.dp))
                    }
                    var held by remember { mutableStateOf(0) }
                    FocusCard(
                        onClick = { r.pick(v); onDismiss() },
                        modifier = Modifier.padding(horizontal = 12.dp).width(170.dp).focusRequester(fr).onPreviewKeyEvent { e ->
                            val dir = when (e.key) { Key.DirectionLeft -> -1; Key.DirectionRight -> 1; else -> 0 }
                            if (dir == 0) return@onPreviewKeyEvent false
                            if (e.type == KeyEventType.KeyDown) { held++; bump(dir, held > 6) } else held = 0
                            true
                        },
                        zoom = 1.05f,
                    ) {
                        Column(Modifier.fillMaxWidth().padding(vertical = 10.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                            Text(label(v), fontSize = 30.sp, fontWeight = androidx.compose.ui.text.font.FontWeight.Bold, style = tabular, maxLines = 1)
                            Text("◀  ▶", fontSize = 11.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        }
                    }
                    FocusCard(onClick = { bump(1, false) }, onLongClick = { bump(1, true) }, shape = androidx.compose.foundation.shape.CircleShape) {
                        Text("+", fontSize = 28.sp, modifier = Modifier.padding(horizontal = 18.dp, vertical = 4.dp))
                    }
                }
                androidx.compose.material3.Slider(
                    value = v.toFloat(), onValueChange = { x -> v = ((x / r.step).toInt() * r.step).coerceIn(r.min, r.max) },
                    valueRange = r.min.toFloat()..r.max.toFloat(), modifier = Modifier.fillMaxWidth().focusProperties { canFocus = false },
                )
                if (r.presets.isNotEmpty()) androidx.compose.foundation.layout.FlowRow(horizontalArrangement = androidx.compose.foundation.layout.Arrangement.spacedBy(6.dp), verticalArrangement = androidx.compose.foundation.layout.Arrangement.spacedBy(6.dp)) {
                    r.presets.forEach { p ->
                        FocusCard(onClick = { v = p }, selected = p == v, shape = RoundedCornerShape(16.dp), zoom = 1.05f) {
                            Text(label(p), fontSize = 13.sp, modifier = Modifier.padding(horizontal = 12.dp, vertical = 6.dp), style = tabular)
                        }
                    }
                }
                QrTextField(
                    typed, { t -> typed = t.filter { it.isDigit() || it == '-' }.take(6); typed.toIntOrNull()?.let { v = it.coerceIn(r.min, r.max) } },
                    Modifier.fillMaxWidth(), label = { Text("${r.min} … ${r.max} ${r.unit}") }, singleLine = true, title = r.title,
                    keyboardOptions = androidx.compose.foundation.text.KeyboardOptions(keyboardType = androidx.compose.ui.text.input.KeyboardType.Number),
                )
            }
        },
        confirmButton = { TextButton(onClick = { r.pick(v); onDismiss() }) { Text(stringResource(R.string.action_save)) } },
        dismissButton = { TextButton(onClick = onDismiss) { Text(stringResource(R.string.action_cancel)) } },
    )
}

/** Small label under a focused button saying what it does. */
@Composable
fun Tip(text: String, below: Boolean = true) {
    if (!Prefs.s.showTips || text.isBlank()) return
    val gap = with(androidx.compose.ui.platform.LocalDensity.current) { 6.dp.roundToPx() }
    // placed next to the button by the popup itself (not shifted afterwards, which cut the label off),
    // flipped to the other side and kept inside the screen when there is no room
    val place = remember(below, gap) {
        object : androidx.compose.ui.window.PopupPositionProvider {
            override fun calculatePosition(
                anchorBounds: androidx.compose.ui.unit.IntRect, windowSize: androidx.compose.ui.unit.IntSize,
                layoutDirection: androidx.compose.ui.unit.LayoutDirection, popupContentSize: androidx.compose.ui.unit.IntSize,
            ): androidx.compose.ui.unit.IntOffset {
                val x = (anchorBounds.center.x - popupContentSize.width / 2)
                    .coerceAtMost(windowSize.width - popupContentSize.width).coerceAtLeast(0)
                val under = anchorBounds.bottom + gap
                val over = anchorBounds.top - gap - popupContentSize.height
                val fitsUnder = under + popupContentSize.height <= windowSize.height
                val y = if ((below && fitsUnder) || (!below && over < 0)) under else over
                return androidx.compose.ui.unit.IntOffset(x, y.coerceAtLeast(0))
            }
        }
    }
    androidx.compose.ui.window.Popup(
        popupPositionProvider = place,
        properties = androidx.compose.ui.window.PopupProperties(focusable = false),
    ) {
        Box(
            Modifier.clip(RoundedCornerShape(6.dp)).background(Color(0xEE0B1220))
                .border(1.dp, MaterialTheme.colorScheme.primary, RoundedCornerShape(6.dp)).padding(horizontal = 8.dp, vertical = 4.dp),
        ) { Text(text, color = Color.White, fontSize = 12.sp, maxLines = 1) }
    }
}

/** Icon button that shows its name while focused (same use as material3 IconButton, plus [tip]). */
@Composable
fun IconButton(onClick: () -> Unit, modifier: Modifier = Modifier, enabled: Boolean = true, tip: String? = null, content: @Composable () -> Unit) {
    var focused by remember { mutableStateOf(false) }
    Box {
        androidx.compose.material3.IconButton(onClick, modifier.onFocusChanged { focused = it.isFocused }, enabled, content = content)
        if (focused && tip != null) Tip(tip)
    }
}

/** Direction of a text from its first letter: Arabic / Hebrew / Persian → right-to-left, everything else left-to-right. */
fun textDir(text: String): androidx.compose.ui.unit.LayoutDirection {
    for (c in text) {
        when (Character.getDirectionality(c)) {
            Character.DIRECTIONALITY_RIGHT_TO_LEFT, Character.DIRECTIONALITY_RIGHT_TO_LEFT_ARABIC -> return androidx.compose.ui.unit.LayoutDirection.Rtl
            Character.DIRECTIONALITY_LEFT_TO_RIGHT -> return androidx.compose.ui.unit.LayoutDirection.Ltr
        }
    }
    return androidx.compose.ui.unit.LayoutDirection.Ltr
}

/**
 * Text that scrolls when it does not fit and [active] (focused): every name can be read completely.
 * Follows the language of the text itself: English starts on the left and runs to the left, Arabic starts on the right
 * and runs to the right. [fill] = take the full width so the alignment (left / right) is visible.
 */
@OptIn(androidx.compose.foundation.ExperimentalFoundationApi::class)
@Composable
fun MarqueeText(
    text: String, active: Boolean, modifier: Modifier = Modifier, color: Color = Color.Unspecified,
    fontSize: androidx.compose.ui.unit.TextUnit = androidx.compose.ui.unit.TextUnit.Unspecified,
    fontWeight: androidx.compose.ui.text.font.FontWeight? = null, style: androidx.compose.ui.text.TextStyle = androidx.compose.material3.LocalTextStyle.current,
    fill: Boolean = false, center: Boolean = false,
) {
    androidx.compose.runtime.CompositionLocalProvider(androidx.compose.ui.platform.LocalLayoutDirection provides textDir(text)) {
        Text(
            text, color = color, fontSize = fontSize, fontWeight = fontWeight, maxLines = 1,
            style = style.copy(textAlign = if (center) androidx.compose.ui.text.style.TextAlign.Center else androidx.compose.ui.text.style.TextAlign.Start),
            overflow = if (active) androidx.compose.ui.text.style.TextOverflow.Clip else androidx.compose.ui.text.style.TextOverflow.Ellipsis,
            modifier = modifier.then(if (fill) Modifier.fillMaxWidth() else Modifier)
                .then(if (active) Modifier.basicMarquee(iterations = Int.MAX_VALUE, initialDelayMillis = 700, repeatDelayMillis = 1500) else Modifier),
        )
    }
}

/**
 * Where the user was, kept while the app runs: the pages are rebuilt after the full-screen player,
 * so groups, scroll positions and the last focused items are stored here (not in the page itself).
 */
object UiMemory {
    val text = HashMap<String, String>()
    val pos = HashMap<String, Pair<Int, Int>>()
    val maps = HashMap<String, HashMap<String, String>>()
    fun map(key: String) = maps.getOrPut(key) { HashMap() }
}

@Composable
fun rememberListMemory(key: String): androidx.compose.foundation.lazy.LazyListState {
    val p = UiMemory.pos[key]
    val st = androidx.compose.foundation.lazy.rememberLazyListState(p?.first ?: 0, p?.second ?: 0)
    androidx.compose.runtime.DisposableEffect(key) { onDispose { UiMemory.pos[key] = st.firstVisibleItemIndex to st.firstVisibleItemScrollOffset } }
    return st
}

@Composable
fun rememberGridMemory(key: String): androidx.compose.foundation.lazy.grid.LazyGridState {
    val p = UiMemory.pos[key]
    val st = androidx.compose.foundation.lazy.grid.rememberLazyGridState(p?.first ?: 0, p?.second ?: 0)
    androidx.compose.runtime.DisposableEffect(key) { onDispose { UiMemory.pos[key] = st.firstVisibleItemIndex to st.firstVisibleItemScrollOffset } }
    return st
}

/** OK key held for a long press: swallow the rest of that press. */
object OkKey { @Volatile var swallow = false }

/** Centred, and each text in its own direction (Arabic right-to-left, English left-to-right). */
val centeredText = androidx.compose.ui.text.TextStyle(textAlign = androidx.compose.ui.text.style.TextAlign.Center, textDirection = androidx.compose.ui.text.style.TextDirection.Content)

/**
 * Put the cursor back on an item after the page was rebuilt (e.g. back from the full-screen player).
 * Tries for up to ~2 s: scrolls the item into view, requests focus, stops as soon as the list really has the focus.
 */
suspend fun restoreFocus(fr: FocusRequester, hasFocus: () -> Boolean, isVisible: () -> Boolean, scrollTo: suspend () -> Unit) {
    repeat(20) { n ->
        if (hasFocus()) return
        if (!isVisible()) runCatching { scrollTo() }
        kotlinx.coroutines.delay(if (n == 0) 60 else 100)
        if (isVisible()) runCatching { fr.requestFocus() }
    }
}

/**
 * Dialog that always fits the screen (TV 720p, large text): at most ~88 % of the height, the middle part scrolls
 * — also with the remote (▲ ▼ while it has the focus) — and the buttons stay visible at the bottom.
 */
@Composable
fun FitDialog(
    onDismiss: () -> Unit,
    title: String,
    icon: (@Composable () -> Unit)? = null,
    dismissible: Boolean = true,
    maxWidth: androidx.compose.ui.unit.Dp = 640.dp,
    buttons: @Composable androidx.compose.foundation.layout.RowScope.() -> Unit,
    content: @Composable androidx.compose.foundation.layout.ColumnScope.() -> Unit,
) {
    val h = androidx.compose.ui.platform.LocalConfiguration.current.screenHeightDp
    val scroll = androidx.compose.foundation.rememberScrollState()
    val scope = androidx.compose.runtime.rememberCoroutineScope()
    androidx.compose.ui.window.Dialog(
        onDismissRequest = { if (dismissible) onDismiss() },
        properties = androidx.compose.ui.window.DialogProperties(dismissOnBackPress = dismissible, dismissOnClickOutside = false, usePlatformDefaultWidth = false),
    ) {
        Column(
            Modifier.padding(16.dp).widthIn(max = maxWidth).heightIn(max = (h * 0.88f).dp)
                .clip(RoundedCornerShape(24.dp)).background(dialogBackground())
                .border(1.dp, MaterialTheme.colorScheme.outline, RoundedCornerShape(24.dp)).padding(22.dp),
        ) {
          androidx.compose.runtime.CompositionLocalProvider(androidx.compose.material3.LocalContentColor provides MaterialTheme.colorScheme.onSurface) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                icon?.let { it(); Spacer(Modifier.width(12.dp)) }
                Text(title, style = MaterialTheme.typography.headlineSmall, maxLines = 2)
            }
            Spacer(Modifier.height(12.dp))
            Column(
                Modifier.weight(1f, fill = false).verticalScroll(scroll)
                    .onPreviewKeyEvent { e ->
                        if (e.type != KeyEventType.KeyDown) return@onPreviewKeyEvent false
                        when {
                            e.key == Key.DirectionDown && scroll.value < scroll.maxValue -> { scope.launch { scroll.animateScrollBy(220f) }; true }
                            e.key == Key.DirectionUp && scroll.value > 0 -> { scope.launch { scroll.animateScrollBy(-220f) }; true }
                            else -> false
                        }
                    }.focusable(),
                content = content,
            )
            Spacer(Modifier.height(14.dp))
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp, Alignment.End), verticalAlignment = Alignment.CenterVertically, content = buttons)
          }
        }
    }
}
