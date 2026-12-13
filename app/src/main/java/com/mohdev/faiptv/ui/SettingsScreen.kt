@file:OptIn(androidx.compose.ui.ExperimentalComposeUiApi::class)

package com.mohdev.faiptv.ui

import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.focusGroup
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.focus.focusProperties
import androidx.compose.ui.layout.positionInRoot
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.key
import androidx.compose.foundation.background
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.luminance
import androidx.compose.ui.input.key.Key
import androidx.compose.ui.input.key.KeyEventType
import androidx.compose.ui.input.key.key as keyOf
import androidx.compose.ui.input.key.onPreviewKeyEvent
import androidx.compose.ui.input.key.type
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.material3.Icon
import androidx.compose.material.icons.automirrored.filled.KeyboardArrowRight
import androidx.compose.material.icons.filled.BarChart
import androidx.compose.material.icons.filled.NetworkCheck
import androidx.compose.material.icons.filled.Info
import androidx.compose.material.icons.filled.VpnKey
import androidx.compose.material.icons.filled.Build
import androidx.compose.material.icons.filled.SystemUpdate
import androidx.compose.material.icons.filled.Sync
import androidx.compose.material.icons.filled.Cloud
import androidx.compose.material.icons.filled.CloudOff
import androidx.compose.material.icons.filled.PhonelinkLock
import com.mohdev.faiptv.core.Cloud
import androidx.compose.material.icons.filled.Storage
import androidx.compose.material.icons.filled.Lock
import androidx.compose.material.icons.filled.Speed
import androidx.compose.material.icons.filled.Subtitles
import androidx.compose.material.icons.filled.PlayCircle
import androidx.compose.material.icons.filled.People
import androidx.compose.material.icons.filled.Palette
import androidx.compose.material.icons.Icons
import androidx.compose.foundation.lazy.items
import androidx.compose.ui.focus.focusRequester
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.BoxWithConstraints
import android.content.Intent
import androidx.appcompat.app.AppCompatDelegate
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.os.LocaleListCompat
import coil.imageLoader
import com.mohdev.faiptv.BuildConfig
import com.mohdev.faiptv.R
import com.mohdev.faiptv.core.AppLog
import com.mohdev.faiptv.core.AppSettings
import com.mohdev.faiptv.core.LanServer
import com.mohdev.faiptv.core.SilentUpdate
import com.mohdev.faiptv.core.Sync
import androidx.compose.foundation.layout.size
import com.mohdev.faiptv.core.AppLock
import com.mohdev.faiptv.core.Prefs
import com.mohdev.faiptv.core.License
import com.mohdev.faiptv.core.Updater
import com.mohdev.faiptv.data.Net
import com.mohdev.faiptv.data.Repo
import com.mohdev.faiptv.player.External
import kotlinx.coroutines.launch
import java.io.File

private class Choice<T>(val title: String, val options: List<Pair<T, String>>, val selected: T?, val pick: (T) -> Unit)

@Composable
fun SettingsScreen() {
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    val s = Prefs.s
    val acc = Prefs.active
    var choice by remember { mutableStateOf<Choice<Any>?>(null) }
    var textEdit by remember { mutableStateOf<Triple<String, String, (String) -> Unit>?>(null) }
    var codeEdit by remember { mutableStateOf<Triple<String, com.mohdev.faiptv.core.CodeMask.Fmt, (String) -> Unit>?>(null) }
    var pinStep by remember { mutableStateOf(0) } // 1 = verify old then create, 2 = create, 3 = verify then remove, 4 = verify then unlock all
    var confirm by remember { mutableStateOf<Pair<String, () -> Unit>?>(null) }
    var langDialog by remember { mutableStateOf(false) }
    var keyDialog by remember { mutableStateOf(false) }
    var restoreDialog by remember { mutableStateOf(false) }
    var backupDialog by remember { mutableStateOf(false) }
    var codeDialog by remember { mutableStateOf(false) }
    var manageDialog by remember { mutableStateOf(false) }
    var addCodeDialog by remember { mutableStateOf(false) }
    // app lock: check the current lock first, a new password / pattern, a new PIN for the lock
    var lockVerify by remember { mutableStateOf<(() -> Unit)?>(null) }
    var lockCreate by remember { mutableStateOf<String?>(null) }
    var pinForLock by remember { mutableStateOf(false) }
    val clip = androidx.compose.ui.platform.LocalClipboardManager.current

    @Suppress("UNCHECKED_CAST")
    fun <T> ask(title: String, options: List<Pair<T, String>>, selected: T?, pick: (T) -> Unit) {
        choice = Choice(title, options, selected, pick) as Choice<Any>
    }
    fun set(f: (AppSettings) -> AppSettings) = Prefs.update(f)
    var numEdit by remember { mutableStateOf<NumReq?>(null) }
    var sec by rememberSaveable { mutableIntStateOf(0) }
    val rowFocus = remember { RowFocus() }
    fun num(title: String, value: Int, min: Int, max: Int, step: Int, unit: String, zero: String? = null, presets: List<Int> = emptyList(), pick: (Int) -> Unit) {
        numEdit = NumReq(title, value, min, max, step, unit, zero, presets, pick)
    }

    val lang = com.mohdev.faiptv.core.Locales.current()
    val langs = listOf("" to stringResource(R.string.lang_system), "ar" to "العربية", "en" to "English", "de" to "Deutsch")
    val themes = listOf("system" to stringResource(R.string.theme_system), "dark" to stringResource(R.string.theme_dark), "light" to stringResource(R.string.theme_light), "sun" to stringResource(R.string.theme_sun))
    val layouts = listOf("auto" to stringResource(R.string.layout_auto), "tv" to stringResource(R.string.layout_tv), "phone" to stringResource(R.string.layout_phone))
    val players = listOf("internal" to stringResource(R.string.player_internal), "external" to stringResource(R.string.player_external), "ask" to stringResource(R.string.player_ask))
    val buffers = listOf("small" to stringResource(R.string.buffer_small), "normal" to stringResource(R.string.buffer_normal), "large" to stringResource(R.string.buffer_large))
    val updModes = listOf("silent" to stringResource(R.string.update_silent), "auto" to stringResource(R.string.update_auto), "ask" to stringResource(R.string.update_ask))
    val uaPresets = listOf(
        "" to "FA-IPTV (Standard)",
        "VLC/3.0.20 LibVLC/3.0.20" to "VLC",
        "IPTVSmartersPlayer" to "IPTV Smarters",
        "Mozilla/5.0 (Linux; Android 11) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36" to "Browser",
        "*custom" to stringResource(R.string.custom),
    )
    val none = stringResource(R.string.update_none)
    val lockedCount = acc?.let { Prefs.pd.locked[it.id]?.size } ?: 0

    // blue cloud = the same on all devices of this sync code (tap: this device only), struck cloud = this device only
    val marks = syncMarks()
    // Settings: main topics on the left (or first on a phone), their settings on the right
    androidx.compose.runtime.CompositionLocalProvider(LocalSyncMarks provides (if (Sync.cloudOn || Sync.enabled) marks else emptyMap())) {
    BoxWithConstraints(Modifier.fillMaxSize()) {
        val wide = maxWidth >= 720.dp
        val cats = settingsCats()
        if (wide && sec == 0) sec = cats.first().first
        val body: androidx.compose.foundation.lazy.LazyListScope.() -> Unit = {
            item {
                Text(stringResource(sec), fontSize = 20.sp, fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.primary, modifier = Modifier.padding(start = 4.dp, bottom = 10.dp))
                if (sec != R.string.set_sync && sec != R.string.set_about && Sync.cloudOn) {
                    Text(stringResource(R.string.sync_legend), fontSize = 13.sp, color = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.padding(start = 4.dp, bottom = 8.dp))
                }
            }
        if (sec == R.string.set_general) {
            // screen saver
            item { Row_(stringResource(R.string.set_saver), if (s.saverMin == 0) stringResource(R.string.afr_none) else "${s.saverMin} min") { num(ctx.getString(R.string.set_saver), s.saverMin, 0, 120, 1, "min", zero = ctx.getString(R.string.afr_none), presets = listOf(0, 5, 10, 15, 30, 60)) { v -> set { it.copy(saverMin = v) } } } }
            if (s.saverMin > 0) {
                item { Toggle(stringResource(R.string.set_saver_weather), s.saverWeather) { v -> set { it.copy(saverWeather = v) } } }
                item { Toggle(stringResource(R.string.set_saver_prayer), s.saverPrayer) { v -> set { it.copy(saverPrayer = v) } } }
                if (s.saverPrayer) item {
                    Row_(stringResource(R.string.set_mawaqit), s.mawaqitUrl.ifBlank { stringResource(R.string.mawaqit_calc) }) {
                        textEdit = Triple(ctx.getString(R.string.set_mawaqit), s.mawaqitUrl) { v -> set { it.copy(mawaqitUrl = v.trim()) }; com.mohdev.faiptv.data.SaverData.reset() }
                    }
                }
                item { Row_(stringResource(R.string.saver_try), "") { UiEnv.saver = true } }
            }
            item {
                Row_(stringResource(R.string.set_language), langs.firstOrNull { it.first == lang }?.second ?: langs[0].second) {
                    ask(ctx.getString(R.string.set_language), langs, lang) { t ->
                        com.mohdev.faiptv.core.Locales.set(t)
                    }
                }
            }
            item { Row_(stringResource(R.string.set_theme), themes.first { it.first == s.theme }.second) { ask(ctx.getString(R.string.set_theme), themes, s.theme) { v -> set { it.copy(theme = v) } } } }
            if (s.theme == "sun") item {
                // automatic (internet address, else time zone), a city found by its name, or coordinates; the same as the TV app
                val (lat, lon) = sunPlace()
                val t = com.mohdev.faiptv.core.Sun.times(System.currentTimeMillis(), lat, lon)
                val auto = com.mohdev.faiptv.core.SunPlace.auto(s)
                val name = com.mohdev.faiptv.core.SunPlace.name(s)
                Row_(
                    stringResource(R.string.sun_place),
                    (if (auto) stringResource(R.string.sun_auto) + " · " else "") + name.ifBlank { String.format(java.util.Locale.US, "%.2f, %.2f", lat, lon) } +
                        (t?.let { "  ☀ " + fmtTime(it.first) + " – " + fmtTime(it.second) } ?: ""),
                ) {
                    fun toast(m: String) = android.widget.Toast.makeText(ctx, m, android.widget.Toast.LENGTH_LONG).show()
                    val modes = listOf(
                        "ip" to ctx.getString(R.string.sun_auto_ip),
                        "city" to ctx.getString(R.string.sun_city) + "…",
                        "coords" to ctx.getString(R.string.sun_coords) + "…",
                    )
                    val cur = if (auto) "ip" else if (s.sunCity.isNotBlank()) "city" else "coords"
                    ask(ctx.getString(R.string.sun_place), modes, cur) { m ->
                        when (m) {
                            "ip" -> {
                                set { it.copy(sunLat = 999.0, sunLon = 999.0, sunCity = "") }
                                scope.launch {
                                    val ok = com.mohdev.faiptv.core.SunPlace.refreshIp(force = true)
                                    if (ok) toast("✓ " + com.mohdev.faiptv.core.SunPlace.name().ifBlank { String.format(java.util.Locale.US, "%.2f, %.2f", Prefs.s.sunIpLat, Prefs.s.sunIpLon) })
                                    else toast(ctx.getString(R.string.sun_ip_failed))
                                }
                            }
                            "city" -> textEdit = Triple(ctx.getString(R.string.sun_city_hint), s.sunCity) { v ->
                                scope.launch {
                                    val lang = com.mohdev.faiptv.core.Locales.current().ifBlank { java.util.Locale.getDefault().language }
                                    val list = runCatching { com.mohdev.faiptv.core.SunPlace.search(v, lang) }.getOrNull()
                                    when {
                                        list == null -> toast(ctx.getString(R.string.acc_err_net))
                                        list.isEmpty() -> toast(ctx.getString(R.string.sun_city_none))
                                        else -> ask(ctx.getString(R.string.sun_city), list.map { c -> c to (if (c.where.isBlank()) c.name else c.name + " — " + c.where) }, null) { c ->
                                            set { it.copy(sunLat = c.lat, sunLon = c.lon, sunCity = c.name) }
                                            com.mohdev.faiptv.data.SaverData.reset()
                                        }
                                    }
                                }
                            }
                            else -> textEdit = Triple(ctx.getString(R.string.sun_place_hint), if (auto) "" else String.format(java.util.Locale.US, "%.4f, %.4f", s.sunLat, s.sunLon)) { v ->
                                val p = v.replace(";", ",").split(",", " ").mapNotNull { it.trim().toDoubleOrNull() }
                                if (p.size >= 2 && p[0] in -90.0..90.0 && p[1] in -180.0..180.0) set { it.copy(sunLat = p[0], sunLon = p[1], sunCity = "") }
                                else set { it.copy(sunLat = 999.0, sunLon = 999.0, sunCity = "") }
                                com.mohdev.faiptv.data.SaverData.reset()
                            }
                        }
                    }
                }
            }
            item {
                val pals = listOf(
                    "navy" to stringResource(R.string.palette_navy), "contrast" to stringResource(R.string.palette_contrast), "gray" to stringResource(R.string.palette_gray),
                    "ocean" to stringResource(R.string.palette_ocean), "green" to stringResource(R.string.palette_green), "purple" to stringResource(R.string.palette_purple),
                    "gold" to stringResource(R.string.palette_gold), "red" to stringResource(R.string.palette_red),
                )
                Row_(stringResource(R.string.set_palette), pals.firstOrNull { it.first == s.palette }?.second ?: pals[0].second) {
                    ask(ctx.getString(R.string.set_palette), pals, s.palette) { v -> set { it.copy(palette = v) } }
                }
            }
            item {
                val sizes = listOf("m" to stringResource(R.string.text_m), "l" to stringResource(R.string.text_l), "xl" to stringResource(R.string.text_xl))
                Row_(stringResource(R.string.set_text_size), sizes.first { it.first == s.textSize }.second) { ask(ctx.getString(R.string.set_text_size), sizes, s.textSize) { v -> set { it.copy(textSize = v) } } }
            }
            item {
                val ws = listOf("light" to stringResource(R.string.fw_light), "normal" to stringResource(R.string.fw_normal), "medium" to stringResource(R.string.fw_medium), "bold" to stringResource(R.string.fw_bold))
                Row_(stringResource(R.string.set_font_weight), ws.firstOrNull { it.first == s.fontWeight }?.second ?: "") { ask(ctx.getString(R.string.set_font_weight), ws, s.fontWeight) { v -> set { it.copy(fontWeight = v) } } }
            }
            item {
                val ws = listOf("condensed" to stringResource(R.string.fwd_condensed), "normal" to stringResource(R.string.fw_normal), "wide" to stringResource(R.string.fwd_wide))
                Row_(stringResource(R.string.set_font_width), ws.firstOrNull { it.first == s.fontWidth }?.second ?: "") { ask(ctx.getString(R.string.set_font_width), ws, s.fontWidth) { v -> set { it.copy(fontWidth = v) } } }
            }
            item { Toggle(stringResource(R.string.set_tips), s.showTips) { v -> set { it.copy(showTips = v) } } }
            item { Row_(stringResource(R.string.set_layout), layouts.first { it.first == s.layout }.second) { ask(ctx.getString(R.string.set_layout), layouts, s.layout) { v -> set { it.copy(layout = v) } } } }

        }
        if (sec == R.string.set_profiles) {
            item { ProfilesManageRow() }
            item { Toggle(stringResource(R.string.set_ask_profile), s.askProfile) { v -> set { it.copy(askProfile = v) } } }

        }
        if (sec == R.string.set_player) {
            item { Toggle(stringResource(R.string.set_live_preview), s.livePreview) { v -> set { it.copy(livePreview = v) } } }
            if (s.livePreview) item { Toggle(stringResource(R.string.set_preview_sound), s.previewSound) { v -> set { it.copy(previewSound = v) } } }
            item { Row_(stringResource(R.string.set_player_default), players.first { it.first == s.player }.second) { ask(ctx.getString(R.string.set_player_default), players, s.player) { v -> set { it.copy(player = v) } } } }
            item {
                val apps = remember { listOf("" to ctx.getString(R.string.ext_chooser)) + External.installed(ctx) }
                Row_(stringResource(R.string.set_external_app), apps.firstOrNull { it.first == s.externalPackage }?.second ?: s.externalPackage) {
                    ask(ctx.getString(R.string.set_external_app), apps, s.externalPackage) { v -> set { it.copy(externalPackage = v) } }
                }
            }
            item { Row_(stringResource(R.string.set_live_format), s.liveFormat.uppercase()) { ask(ctx.getString(R.string.set_live_format), listOf("ts" to "MPEG-TS (.ts)", "m3u8" to "HLS (.m3u8)"), s.liveFormat) { v -> set { it.copy(liveFormat = v) } } } }
            item {
                val engines = listOf("auto" to stringResource(R.string.engine_auto), "exo" to "ExoPlayer (Media3)", "vlc" to "VLC")
                Row_(stringResource(R.string.set_engine), engines.first { it.first == s.engine }.second) { ask(ctx.getString(R.string.set_engine), engines, s.engine) { v -> set { it.copy(engine = v) } } }
            }
            item {
                val qs = listOf("auto" to stringResource(R.string.quality_auto), "max" to stringResource(R.string.quality_max), "2160" to "4K (2160p)", "1080" to "Full HD (1080p)", "720" to "HD (720p)", "480" to "SD (480p)", "360" to "360p")
                Row_(stringResource(R.string.set_quality), qs.first { it.first == s.quality }.second) { ask(ctx.getString(R.string.set_quality), qs, s.quality) { v -> set { it.copy(quality = v) } } }
            }
            item { Toggle(stringResource(R.string.set_fast_start), s.fastStart) { v -> set { it.copy(fastStart = v) } } }
            item { Toggle(stringResource(R.string.set_deinterlace), s.deinterlace) { v -> set { it.copy(deinterlace = v) } } }
            if (UiEnv.isTv) item { Toggle(stringResource(R.string.set_tunneling), s.tunneling) { v -> set { it.copy(tunneling = v) } } }
            item { Row_(stringResource(R.string.set_zap_delay), "${s.zapDelayMs} ms") { num(ctx.getString(R.string.set_zap_delay), s.zapDelayMs, 0, 3000, 50, "ms", presets = listOf(0, 150, 250, 400, 700, 1000)) { v -> set { it.copy(zapDelayMs = v) } } } }

        }
        if (sec == R.string.set_infobar) {
            item { Row_(stringResource(R.string.set_info_seconds), if (s.infoSeconds == 0) stringResource(R.string.info_always) else "${s.infoSeconds} s") { num(ctx.getString(R.string.set_info_seconds), s.infoSeconds, 0, 60, 1, "s", zero = ctx.getString(R.string.info_always), presets = listOf(3, 5, 8, 10, 15, 0)) { v -> set { it.copy(infoSeconds = v) } } } }
            item { Row_(stringResource(R.string.set_info_opacity), "${s.infoOpacity}%") { num(ctx.getString(R.string.set_info_opacity), s.infoOpacity, 10, 100, 5, "%", presets = listOf(30, 45, 60, 75, 90, 100)) { v -> set { it.copy(infoOpacity = v) } } } }
            item {
                val sizes = listOf("s" to stringResource(R.string.size_s), "m" to stringResource(R.string.size_m), "l" to stringResource(R.string.size_l))
                Row_(stringResource(R.string.set_info_size), sizes.first { it.first == s.infoSize }.second) { ask(ctx.getString(R.string.set_info_size), sizes, s.infoSize) { v -> set { it.copy(infoSize = v) } } }
            }
            item { Toggle(stringResource(R.string.set_info_top), s.infoTop) { v -> set { it.copy(infoTop = v) } } }
            item { Toggle(stringResource(R.string.set_info_tech), s.infoTech) { v -> set { it.copy(infoTech = v) } } }
            item { Toggle(stringResource(R.string.set_show_speeds), s.showSpeeds) { v -> set { it.copy(showSpeeds = v) } } }
            item { Toggle(stringResource(R.string.set_show_clock), s.showClock) { v -> set { it.copy(showClock = v) } } }
            item { Toggle(stringResource(R.string.set_show_date), s.showDate) { v -> set { it.copy(showDate = v) } } }
            item { Toggle(stringResource(R.string.set_clock24), s.clock24) { v -> set { it.copy(clock24 = v) } } }
            item { Toggle(stringResource(R.string.set_clock_seconds), s.clockSeconds) { v -> set { it.copy(clockSeconds = v) } } }
            item {
                val now = System.currentTimeMillis()
                val fmts = listOf("short", "day", "long").map { f ->
                    f to java.text.SimpleDateFormat(when (f) { "day" -> "EE, dd.MM."; "long" -> "EEEE, d. MMMM yyyy"; else -> "dd.MM.yyyy" }, com.mohdev.faiptv.core.Locales.num()).format(java.util.Date(now))
                }
                Row_(stringResource(R.string.set_date_format), fmts.first { it.first == s.dateFormat }.second) { ask(ctx.getString(R.string.set_date_format), fmts, s.dateFormat) { v -> set { it.copy(dateFormat = v) } } }
            }
            item { Row_(stringResource(R.string.set_overlay_opacity), "${s.overlayOpacity}%") { num(ctx.getString(R.string.set_overlay_opacity), s.overlayOpacity, 10, 100, 5, "%", presets = listOf(40, 55, 70, 85, 100)) { v -> set { it.copy(overlayOpacity = v) } } } }

        }
        if (sec == R.string.set_player_more) {
            // series helpers
            item { Toggle(stringResource(R.string.set_intro), s.introSkip) { v -> set { it.copy(introSkip = v) } } }
            item { Row_(stringResource(R.string.set_countdown), if (s.nextCountdown == 0) stringResource(R.string.afr_none) else "${s.nextCountdown} s") { num(ctx.getString(R.string.set_countdown), s.nextCountdown, 0, 30, 1, "s", zero = ctx.getString(R.string.afr_none), presets = listOf(0, 5, 10, 15, 20)) { v -> set { it.copy(nextCountdown = v) } } } }
            // subtitles
            item { Row_(stringResource(R.string.set_sub_size), "${s.subSize} sp") { num(ctx.getString(R.string.set_sub_size), s.subSize, 12, 60, 1, "sp", presets = listOf(18, 22, 24, 28, 34, 40)) { v -> set { it.copy(subSize = v) } } } }
            item { Row_(stringResource(R.string.set_sub_bottom), "${s.subBottom} %") { num(ctx.getString(R.string.set_sub_bottom), s.subBottom, 0, 40, 1, "%", presets = listOf(2, 5, 8, 12, 20)) { v -> set { it.copy(subBottom = v) } } } }
            item { Toggle(stringResource(R.string.set_sub_bg), s.subBg) { v -> set { it.copy(subBg = v) } } }
            item { Row_(stringResource(R.string.set_sub_langs), s.subLangs) { textEdit = Triple(ctx.getString(R.string.set_sub_langs), s.subLangs) { v -> set { it.copy(subLangs = v.lowercase().replace(" ", "")) } } } }
            item { Row_(stringResource(R.string.set_os_key), if (s.osApiKey.isBlank()) "—" else "••••" + s.osApiKey.takeLast(4)) { textEdit = Triple(ctx.getString(R.string.set_os_key), s.osApiKey) { v -> set { it.copy(osApiKey = v.trim()) } } } }
            item { Row_(stringResource(R.string.set_os_user), s.osUser.ifBlank { "—" }) { textEdit = Triple(ctx.getString(R.string.set_os_user), s.osUser) { v -> set { it.copy(osUser = v.trim()) } } } }
            item { Row_(stringResource(R.string.set_os_pass), if (s.osPass.isBlank()) "—" else "••••") { textEdit = Triple(ctx.getString(R.string.set_os_pass), s.osPass) { v -> set { it.copy(osPass = v) } } } }
            item { Row_(stringResource(R.string.set_live_pause), if (s.livePauseMin == 0) stringResource(R.string.afr_none) else "${s.livePauseMin} min") { num(ctx.getString(R.string.set_live_pause), s.livePauseMin, 0, 10, 1, "min", zero = ctx.getString(R.string.afr_none), presets = listOf(0, 1, 2, 3, 5)) { v -> set { it.copy(livePauseMin = v) } } } }
            item { Toggle(stringResource(R.string.set_alt_source), s.altSource) { v -> set { it.copy(altSource = v) } } }
            item { Toggle(stringResource(R.string.set_night), s.nightMode) { v -> set { it.copy(nightMode = v) } } }
            item { Toggle(stringResource(R.string.set_leveling), s.leveling) { v -> set { it.copy(leveling = v) } } }
            item { Toggle(stringResource(R.string.set_passthrough), s.passthrough) { v -> set { it.copy(passthrough = v) } } }
            item { Toggle(stringResource(R.string.set_afr), s.afr) { v -> set { it.copy(afr = v) } } }
            if (s.afr) item {
                val opts = listOf(0 to stringResource(R.string.afr_none), 50 to "50 Hz", 60 to "60 Hz")
                Row_(stringResource(R.string.set_afr_fallback), opts.first { it.first == s.afrFallback }.second) { ask(ctx.getString(R.string.set_afr_fallback), opts, s.afrFallback) { v -> set { it.copy(afrFallback = v) } } }
            }
            item {
                val opts = listOf("normal" to stringResource(R.string.vodbuf_normal), "large" to stringResource(R.string.vodbuf_large), "max" to stringResource(R.string.vodbuf_max))
                Row_(stringResource(R.string.set_vod_buffer), opts.first { it.first == s.vodBuffer }.second) { ask(ctx.getString(R.string.set_vod_buffer), opts, s.vodBuffer) { v -> set { it.copy(vodBuffer = v) } } }
            }
            item { Toggle(stringResource(R.string.set_vod_minibar), s.vodMiniBar) { v -> set { it.copy(vodMiniBar = v) } } }
            item { Row_(stringResource(R.string.set_remind_min), "${s.remindMin} min") { num(ctx.getString(R.string.set_remind_min), s.remindMin, 0, 120, 1, "min", presets = listOf(1, 2, 5, 10, 15, 30)) { v -> set { it.copy(remindMin = v) } } } }
            item { Row_(stringResource(R.string.set_buffer), buffers.first { it.first == s.buffer }.second) { ask(ctx.getString(R.string.set_buffer), buffers, s.buffer) { v -> set { it.copy(buffer = v) } } } }
            if (UiEnv.pipSupported) item { Toggle(stringResource(R.string.set_auto_pip), s.autoPip) { v -> set { it.copy(autoPip = v) } } }
            item { Toggle(stringResource(R.string.set_auto_next), s.autoNext) { v -> set { it.copy(autoNext = v) } } }
            item {
                Row_(stringResource(R.string.set_user_agent), uaPresets.firstOrNull { it.first == s.userAgent }?.second ?: s.userAgent) {
                    ask(ctx.getString(R.string.set_user_agent), uaPresets, s.userAgent) { v ->
                        if (v == "*custom") textEdit = Triple(ctx.getString(R.string.set_user_agent), s.userAgent.ifBlank { Net.defaultUserAgent }) { t -> set { it.copy(userAgent = t.trim()) } }
                        else set { it.copy(userAgent = v) }
                    }
                }
            }
            item {
                Row_(stringResource(R.string.set_epg_shift), "${s.epgShiftMin} min") { num(ctx.getString(R.string.set_epg_shift), s.epgShiftMin, -720, 720, 15, "min") { v -> set { it.copy(epgShiftMin = v) } } }
            }

        }
        if (sec == R.string.set_parental) {
            // app lock (this device only, never synced): PIN, password, pattern (touch), fingerprint / face on top
            item {
                val on = AppLock.enabled
                val kinds = buildList {
                    add("off" to stringResource(R.string.player_off))
                    add("pin" to stringResource(R.string.app_lock_pin))
                    add("password" to stringResource(R.string.app_lock_password))
                    if (!UiEnv.isTv) add("pattern" to stringResource(R.string.app_lock_pattern))
                }
                val cur = if (on) AppLock.kind else "off"
                Column {
                    Row_(stringResource(R.string.set_app_lock), kinds.firstOrNull { it.first == cur }?.second ?: "") {
                        ask(ctx.getString(R.string.set_app_lock), kinds, cur) { v ->
                            val apply: () -> Unit = {
                                when (v) {
                                    "off" -> AppLock.set("off")
                                    "pin" -> { if (Prefs.hasPin()) AppLock.set("pin") else { pinForLock = true } }
                                    else -> { lockCreate = v }
                                }
                            }
                            if (v != cur) { if (on) { lockVerify = apply } else apply() }
                        }
                    }
                    Text(stringResource(R.string.set_app_lock_hint), fontSize = 12.sp, lineHeight = 16.sp, color = MaterialTheme.colorScheme.onSurfaceVariant,
                        modifier = Modifier.widthIn(max = 760.dp).padding(horizontal = 16.dp, vertical = 2.dp))
                }
            }
            if (AppLock.enabled) {
                if (AppLock.bio || AppLock.bioAvailable(ctx)) item {
                    Toggle(stringResource(R.string.app_lock_bio), AppLock.bio) { v ->
                        val act = ctx as? androidx.fragment.app.FragmentActivity
                        when {
                            !v -> { lockVerify = { AppLock.changeBio(false) } }
                            !AppLock.bioAvailable(ctx) -> { Nav.toast = ctx.getString(R.string.app_lock_bio_none) }
                            act != null -> AppLock.prompt(act, ctx.getString(R.string.app_lock_bio_title), ctx.getString(R.string.action_cancel), screenLock = false) { AppLock.changeBio(true) }
                        }
                    }
                }
                item {
                    val opts = listOf(0 to stringResource(R.string.app_lock_now_opt), 1 to "1 min", 5 to "5 min", 15 to "15 min", 30 to "30 min")
                    Row_(stringResource(R.string.app_lock_after), opts.firstOrNull { it.first == AppLock.after }?.second ?: "${AppLock.after} min") {
                        ask(ctx.getString(R.string.app_lock_after), opts, AppLock.after) { v -> AppLock.changeAfter(v) }
                    }
                }
                item { Row_(stringResource(R.string.app_lock_lock_now), "") { AppLock.lock() } }
            }
            item {
                if (!Prefs.hasPin()) Row_(stringResource(R.string.pin_set), "") { pinStep = 2 }
                else Column {
                    Row_(stringResource(R.string.pin_change), "••••") { pinStep = 1 }
                    Row_(stringResource(R.string.pin_remove), "") { pinStep = 3 }
                    if (Prefs.unlocked) Row_(stringResource(R.string.pin_lock_now), "") { Prefs.unlocked = false }
                }
            }
            item { Toggle(stringResource(R.string.set_auto_lock_adult), s.autoLockAdult) { v -> if (v) set { it.copy(autoLockAdult = true) } else Nav.guarded(true) { set { it.copy(autoLockAdult = false) } } } }
            item {
                // without a PIN the protection means nothing: switching it on asks for a new PIN first
                Column {
                    Toggle(stringResource(R.string.set_srv_lock), s.srvLock && Prefs.hasPin()) { v ->
                        if (!v) Nav.guarded(true) { set { it.copy(srvLock = false) } }
                        else { set { it.copy(srvLock = true) }; if (!Prefs.hasPin()) pinStep = 2 }
                    }
                    Text(stringResource(R.string.set_srv_lock_hint), fontSize = 12.sp, lineHeight = 16.sp, color = MaterialTheme.colorScheme.onSurfaceVariant,
                        modifier = Modifier.widthIn(max = 760.dp).padding(horizontal = 16.dp, vertical = 2.dp))
                }
            }
            item { Row_(stringResource(R.string.set_locked_count, lockedCount), stringResource(R.string.set_locked_hint)) { if (lockedCount > 0) pinStep = 4 } }

        }
        if (sec == R.string.set_data) {
            // channels that do not answer
            item {
                val modes = listOf("mark" to stringResource(R.string.broken_mark), "alt" to stringResource(R.string.broken_alt), "off" to stringResource(R.string.afr_none))
                Row_(stringResource(R.string.set_broken), modes.first { it.first == s.brokenMode }.second) { ask(ctx.getString(R.string.set_broken), modes, s.brokenMode) { v -> set { it.copy(brokenMode = v) } } }
            }
            if (s.brokenMode != "off") item {
                val b = com.mohdev.faiptv.data.Broken
                val info = if (b.running) "…" else if (b.lastRun == 0L) "—" else fmtDay(b.lastRun) + " " + fmtTime(b.lastRun) + " · " + stringResource(R.string.broken_result, b.checked, acc?.let { b.count(it.id) } ?: 0)
                Row_(stringResource(R.string.broken_now), info) { com.mohdev.faiptv.record.Nightly.runNow(ctx.applicationContext) }
            }
            if (s.brokenMode != "off") item { Row_(stringResource(R.string.broken_clear), "") { com.mohdev.faiptv.data.Broken.clear() } }
            item { Toggle(stringResource(R.string.set_smart_row), s.smartRow) { v -> set { it.copy(smartRow = v) } } }
            item { Row_(stringResource(R.string.set_sub_warn), if (s.subWarnDays == 0) stringResource(R.string.afr_none) else "${s.subWarnDays} " + stringResource(R.string.days)) { num(ctx.getString(R.string.set_sub_warn), s.subWarnDays, 0, 30, 1, ctx.getString(R.string.days), zero = ctx.getString(R.string.afr_none), presets = listOf(0, 3, 7, 14)) { v -> set { it.copy(subWarnDays = v) } } } }
            item {
                val keep = acc?.let { s.langFilter[it.id] }.orEmpty()
                Row_(stringResource(R.string.set_lang_filter), if (keep.isEmpty()) stringResource(R.string.lang_all) else keep.joinToString(", ")) { if (acc != null) langDialog = true }
            }
            item { Toggle(stringResource(R.string.set_badge), s.refreshBadge) { v -> set { it.copy(refreshBadge = v) } } }
            if (s.refreshBadge) {
                item {
                    val opts = listOf("tl" to stringResource(R.string.pos_tl), "tr" to stringResource(R.string.pos_tr), "bl" to stringResource(R.string.pos_bl), "br" to stringResource(R.string.pos_br))
                    Row_(stringResource(R.string.set_badge_pos), opts.first { it.first == s.badgePos }.second) { ask(ctx.getString(R.string.set_badge_pos), opts, s.badgePos) { v -> set { it.copy(badgePos = v) } } }
                }
                item {
                    val opts = listOf("s" to stringResource(R.string.size_s), "m" to stringResource(R.string.size_m), "l" to stringResource(R.string.size_l))
                    Row_(stringResource(R.string.set_info_size), opts.first { it.first == s.badgeSize }.second) { ask(ctx.getString(R.string.set_info_size), opts, s.badgeSize) { v -> set { it.copy(badgeSize = v) } } }
                }
                item {
                    val opts = listOf("accent" to stringResource(R.string.color_accent), "white" to stringResource(R.string.color_white), "amber" to stringResource(R.string.color_amber), "green" to stringResource(R.string.color_green))
                    Row_(stringResource(R.string.set_badge_color), opts.first { it.first == s.badgeColor }.second) { ask(ctx.getString(R.string.set_badge_color), opts, s.badgeColor) { v -> set { it.copy(badgeColor = v) } } }
                }
                item { Row_(stringResource(R.string.set_info_opacity), "${s.badgeOpacity}%") { num(ctx.getString(R.string.set_info_opacity), s.badgeOpacity, 10, 100, 5, "%", presets = listOf(40, 60, 85, 100)) { v -> set { it.copy(badgeOpacity = v) } } } }
            }
            item {
                val opts = listOf("auto" to stringResource(R.string.dns_auto), "system" to stringResource(R.string.dns_system), "cloudflare" to "Cloudflare (1.1.1.1)", "google" to "Google (8.8.8.8)", "quad9" to "Quad9 (9.9.9.9)")
                Row_(stringResource(R.string.set_dns), opts.first { it.first == s.dns }.second) { ask(ctx.getString(R.string.set_dns), opts, s.dns) { v -> set { it.copy(dns = v) } } }
            }
            item {
                val n = acc?.let { Prefs.custom(it.id).hidden.size } ?: 0
                Row_(stringResource(R.string.set_hidden, n), stringResource(R.string.set_unhide_all)) { if (n > 0) confirm = ctx.getString(R.string.set_unhide_all) to { acc?.let { Prefs.unhideAll(it.id) } } }
            }
            item { Row_(stringResource(R.string.set_refresh_hours), "${s.refreshHours} h") { num(ctx.getString(R.string.set_refresh_hours), s.refreshHours, 1, 72, 1, "h", presets = listOf(1, 3, 6, 12, 24)) { v -> set { it.copy(refreshHours = v) } } } }
            item {
                Row_(stringResource(R.string.set_clear_history), "") {
                    confirm = ctx.getString(R.string.set_clear_history) to {
                        acc?.let { a -> Prefs.editPd { d -> d.copy(resume = d.resume.filterValues { it.accountId != a.id }, recentLive = d.recentLive - a.id) } }
                    }
                }
            }
            item {
                Row_(stringResource(R.string.set_clear_cache), "") {
                    confirm = ctx.getString(R.string.set_clear_cache) to {
                        File(ctx.filesDir, "cache").deleteRecursively()
                        ctx.imageLoader.memoryCache?.clear()
                        ctx.imageLoader.diskCache?.clear()
                        acc?.let { a -> appScope.launch { Repo.refresh(a) } }
                    }
                }
            }

        }
        if (sec == R.string.set_sync) {
            if (Cloud.available) {
                // this device's public number (like a MAC address): copy on tap, opens nothing by itself
                item {
                    val label = Cloud.publicId
                    Row_(stringResource(R.string.device_id), label) { clip.setText(androidx.compose.ui.text.AnnotatedString(label)); Nav.toast = ctx.getString(R.string.copied) }
                }
                item {
                    Row_(stringResource(R.string.sync_code), if (s.syncPass.isBlank()) stringResource(R.string.sync_off) else if (Cloud.isSyncCode(s.syncPass)) s.syncPass.take(4) + "-••••" else "••••••••") {
                        Nav.guarded(Prefs.hasPin()) { codeDialog = true }
                    }
                }
                // an own pass phrase from before the sync codes: one tap to a generated code, nothing is lost
                if (s.syncPass.isNotBlank() && !Cloud.isSyncCode(s.syncPass)) item {
                    Row_(stringResource(R.string.sync_upgrade), stringResource(R.string.sync_upgrade_hint)) {
                        Nav.guarded(Prefs.hasPin()) {
                            confirm = ctx.getString(R.string.sync_upgrade_q) to { scope.launch { Nav.toast = Sync.newCode() ?: ctx.getString(R.string.sync_new_done, Prefs.s.syncPass) } }
                        }
                    }
                }
                // phone: straight to the page in the browser; TV: QR code for the phone
                if (s.syncPass.isNotBlank()) item {
                    Row_(stringResource(R.string.manage_online), Cloud.base.substringAfter("://") + "/m") {
                        Nav.guarded(Prefs.hasPin()) {
                            val url = Cloud.base + "/m#c=" + android.net.Uri.encode(Prefs.s.syncPass)
                            val opened = !UiEnv.isTv && runCatching { ctx.startActivity(Intent(Intent.ACTION_VIEW, android.net.Uri.parse(url)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) }.isSuccess
                            if (!opened) manageDialog = true
                        }
                    }
                }
                if (s.syncPass.isNotBlank()) item {
                    Row_(stringResource(R.string.manage_add), stringResource(R.string.manage_add_hint)) { Nav.guarded(Prefs.hasPin()) { addCodeDialog = true } }
                }
                item { Toggle(stringResource(R.string.sync_cloud), s.syncCloud) { v -> set { it.copy(syncCloud = v) }; if (v) { Sync.start(); scope.launch { Sync.syncNow(manual = true) } } } }
                item {
                    Row_(stringResource(R.string.link_new_device), stringResource(R.string.link_new_device_hint)) {
                        codeEdit = Triple(ctx.getString(R.string.link_new_device_hint), com.mohdev.faiptv.core.CodeMask.LINK) { t ->
                            scope.launch { Nav.toast = Sync.sendLink(t)?.let { e -> ctx.getString(R.string.link_bad_code) + " ($e)" } ?: ctx.getString(R.string.link_sent) }
                        }
                    }
                }
                item {
                    Row_(stringResource(R.string.sync_join), "") {
                        Nav.guarded(Prefs.hasPin()) {
                            codeEdit = Triple(ctx.getString(R.string.sync_join_hint), com.mohdev.faiptv.core.CodeMask.SYNC) { t ->
                                scope.launch { Nav.toast = Sync.link(t) ?: ctx.getString(R.string.link_done, Prefs.accounts.size, Prefs.profiles.size) }
                            }
                        }
                    }
                }
            }
            if (Sync.enabled) item {
                val last = if (Sync.lastSync > 0) fmtDay(Sync.lastSync) + " " + fmtTime(Sync.lastSync) else "—"
                Row_(stringResource(R.string.sync_now), if (Sync.running) "…" else Sync.status.ifBlank { last }) { scope.launch { Sync.syncNow(manual = true) } }
            }
            if (Sync.cloudOn || (Sync.enabled && s.ghRepo.isNotBlank() && s.ghToken.isNotBlank())) item { Row_(stringResource(R.string.backup_title), stringResource(R.string.backup_hint)) { backupDialog = true } }
            if (Cloud.available && Cloud.isSyncCode(s.syncPass)) item {
                Row_(stringResource(R.string.sync_new_code), "") {
                    Nav.guarded(Prefs.hasPin()) {
                        confirm = ctx.getString(R.string.sync_new_code_q) to { scope.launch { Nav.toast = Sync.newCode() ?: ctx.getString(R.string.sync_new_done, Prefs.s.syncPass) } }
                    }
                }
            }
            if (Sync.enabled) {
                item { Toggle(stringResource(R.string.sync_lan), s.syncLan) { v -> set { it.copy(syncLan = v) } } }
                if (s.syncLan) item {
                    Text(
                        stringResource(R.string.sync_devices, Sync.peers.size) + Sync.peers.joinToString("") { "\n• " + it.name },
                        fontSize = 13.sp, color = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.padding(horizontal = 16.dp, vertical = 4.dp),
                    )
                }
            }
            // advanced: own pass phrase and own private GitHub repository (as before)
            item { Text(stringResource(R.string.sync_advanced), fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.primary, modifier = Modifier.padding(start = 16.dp, end = 16.dp, top = 18.dp, bottom = 4.dp)) }
            item { Text(stringResource(R.string.sync_hint), fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.padding(horizontal = 16.dp, vertical = 4.dp)) }
            item {
                Row_(stringResource(R.string.sync_pass), if (s.syncPass.isBlank()) stringResource(R.string.sync_off) else "••••••••") {
                    Nav.guarded(Prefs.hasPin()) {
                        textEdit = Triple(ctx.getString(R.string.sync_pass_hint), "") { t -> val c = Cloud.normCode(t); if (c.length >= 8) { set { it.copy(syncPass = c) }; Sync.start() } }
                    }
                }
            }
            if (Sync.enabled) {
                item { Row_(stringResource(R.string.sync_gh_repo), s.ghRepo.ifBlank { "—" }) { textEdit = Triple(ctx.getString(R.string.sync_gh_repo), s.ghRepo.ifBlank { "Moh-F/FA-IPTV-sync" }) { t -> set { it.copy(ghRepo = Sync.repoName(t)) } } } }
                item { Row_(stringResource(R.string.sync_gh_token), if (s.ghToken.isBlank()) "—" else "••••" + s.ghToken.takeLast(4)) { textEdit = Triple(ctx.getString(R.string.sync_gh_token), s.ghToken) { t -> set { it.copy(ghToken = t.trim()) } } } }
            }
            if (Sync.enabled && s.ghRepo.isNotBlank() && s.ghToken.isNotBlank()) item { Row_(stringResource(R.string.restore_key), stringResource(R.string.restore_key_short)) { keyDialog = true } }
            item { Row_(stringResource(R.string.restore_title) + " (GitHub)", "") { restoreDialog = true } }

        }
        if (sec == R.string.set_updates) {
            item { Toggle(stringResource(R.string.set_check_updates), s.checkUpdates) { v -> set { it.copy(checkUpdates = v) } } }
            item { Row_(stringResource(R.string.set_update_mode), (updModes.firstOrNull { it.first == s.updateMode } ?: updModes[0]).second) { ask(ctx.getString(R.string.set_update_mode), updModes, s.updateMode) { v -> set { it.copy(updateMode = v) } } } }
            // silent updates need "Install unknown apps" once (Android 12+); older Android always asks
            if (s.updateMode == "silent" && android.os.Build.VERSION.SDK_INT >= 31 && !SilentUpdate.possible(ctx)) item {
                Row_(stringResource(R.string.update_allow), stringResource(R.string.update_allow_hint)) {
                    runCatching {
                        ctx.startActivity(android.content.Intent(android.provider.Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, android.net.Uri.parse("package:${ctx.packageName}")).addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK))
                    }
                }
            }
            item {
                Row_(stringResource(R.string.set_check_now), "v${BuildConfig.VERSION_NAME} (${BuildConfig.VERSION_CODE})") {
                    scope.launch { Updater.check(ctx, ignoreSnooze = true)?.let { Nav.update = it } ?: run { Nav.toast = none } }
                }
            }

        }
        if (sec == R.string.set_advanced) {
            item { Toggle(stringResource(R.string.set_lan), s.lanServer) { v -> set { it.copy(lanServer = v) } } }
            if (s.lanServer && LanServer.url.isNotBlank()) item {
                QrCode(LanServer.url, Modifier.padding(horizontal = 16.dp, vertical = 6.dp).size(160.dp))
            }
            if (s.lanServer && LanServer.url.isNotBlank()) item {
                Text(LanServer.url, color = MaterialTheme.colorScheme.primary, modifier = Modifier.padding(horizontal = 16.dp, vertical = 4.dp))
            }
            item { Row_(stringResource(R.string.set_log), "") { Nav.showLog = true } }
            item {
                Row_(stringResource(R.string.set_share_log), "") {
                    val text = AppLog.readAll().takeLast(200_000)
                    ctx.startActivity(
                        Intent.createChooser(
                            Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_SUBJECT, "FA IPTV log ${BuildConfig.VERSION_NAME}")
                                .putExtra(Intent.EXTRA_TEXT, AppLog.deviceInfo + "\n\n" + text),
                            null,
                        )
                    )
                }
            }
            item { Toggle(stringResource(R.string.set_ribbon), s.showRibbon) { v -> set { it.copy(showRibbon = v) } } }

        }
        if (sec == R.string.set_license) {
            // this device's app licence (core/License.kt); the dialogs live in LicenseUi.kt
            item { Row_(stringResource(R.string.lic_device), License.pubId) { } }
            item { Row_(stringResource(R.string.lic_state), licLabel(ctx)) { Nav.lic = 1 } }
            if (License.state.st != "off" && License.state.st != "blocked") item { Row_(stringResource(R.string.lic_buy), stringResource(R.string.lic_buy_row)) { licBuy(ctx) } }
            item { Row_(stringResource(R.string.lic_redeem), "") { Nav.lic = 2 } }
            if (License.state.st == "active" || License.state.st == "grace") item { Row_(stringResource(R.string.lic_manage), stringResource(R.string.lic_manage_hint)) { licBuy(ctx, manage = true) } }
            License.payload?.key?.takeIf { License.state.st != "off" }?.let { k ->
                item { Row_(stringResource(R.string.lic_key), License.fmtKey(k)) { Nav.toast = ctx.getString(R.string.lic_key_hint) } }
            }
            item { Row_(stringResource(R.string.lic_transfer), "") { Nav.lic = 3 } }
            if (License.state.st == "trial" || License.state.st == "expired") item { Row_(stringResource(R.string.lic_request), "") { licRequest(ctx, scope, "trial") } }
            item { Row_(stringResource(R.string.lic_request_move), "") { licRequest(ctx, scope, "transfer") } }
            item {
                Row_(stringResource(R.string.lic_check_now), "") {
                    scope.launch { Nav.toast = runCatching { License.check(ctx) }.fold({ licLabel(ctx) }, { licError(ctx, it) }) }
                }
            }
        }
        if (sec == R.string.set_about) {
            item { Toggle(stringResource(R.string.set_stats), s.stats) { v -> set { it.copy(stats = v) } } }
            item {
                Column(Modifier.padding(16.dp)) {
                    Text("FA IPTV v${BuildConfig.VERSION_NAME} (${BuildConfig.VERSION_CODE})", fontWeight = FontWeight.Bold)
                    Text(stringResource(R.string.about_text), color = MaterialTheme.colorScheme.onSurfaceVariant, fontSize = 13.sp, modifier = Modifier.padding(top = 6.dp))
                    Text(stringResource(R.string.privacy_text), color = MaterialTheme.colorScheme.onSurfaceVariant, fontSize = 13.sp, modifier = Modifier.padding(top = 6.dp))
                }
            }
        }
        }
        if (wide) Row(Modifier.fillMaxSize()) {
            SettingsCats(cats, sec, wide = true, modifier = Modifier.weight(0.34f).fillMaxHeight(), onFocus = { sec = it }) { id ->
                if (id == -1) Nav.push(Route.Stats) else if (id == -2) Nav.push(Route.NetTest) else { sec = id; rowFocus.focusLater(sec) }
            }
            // own list per topic; entering it lands on the first setting, later on the last one used in this topic
            key(sec) {
                val st = rememberSaveable(sec, saver = androidx.compose.foundation.lazy.LazyListState.Saver) { androidx.compose.foundation.lazy.LazyListState() }
                LaunchedEffect(rowFocus.openTick) {
                    if (!rowFocus.pending) return@LaunchedEffect
                    kotlinx.coroutines.delay(150)
                    rowFocus.pending = false
                    rowFocus.target(sec)?.let { runCatching { it.requestFocus() } }
                }
                androidx.compose.runtime.CompositionLocalProvider(LocalRowFocus provides rowFocus.forSection(sec)) {
                    LazyColumn(
                        Modifier.weight(0.66f).fillMaxHeight().onGloballyPositioned { rowFocus.top = it.positionInRoot().y }
                            .focusProperties { enter = { rowFocus.enter(sec) } }.focusGroup(),
                        state = st, contentPadding = PaddingValues(16.dp), content = body,
                    )
                }
            }
        } else if (sec == 0) {
            SettingsCats(cats, sec, wide = false, modifier = Modifier.fillMaxSize(), onFocus = {}) { id -> if (id == -1) Nav.push(Route.Stats) else if (id == -2) Nav.push(Route.NetTest) else sec = id }
        } else {
            androidx.activity.compose.BackHandler { sec = 0 }
            androidx.compose.runtime.CompositionLocalProvider(LocalRowFocus provides rowFocus.forSection(sec)) {
                LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(16.dp)) {
                    item { TextButton(onClick = { sec = 0 }) { Text("← " + stringResource(R.string.nav_settings)) } }
                    body()
                }
            }
        }
    }

    }
    numEdit?.let { r -> NumberDialog(r) { numEdit = null } }
    choice?.let { c -> ChoiceDialog(c.title, c.options, c.selected, onDismiss = { choice = null }) { v -> choice = null; c.pick(v) } }
    codeEdit?.let { (title, mask, save) -> TextInputDialog(title, "", onDismiss = { codeEdit = null }, mask = mask) { v -> save(v) } }
    textEdit?.let { (title, initial, save) ->
        var t by remember { mutableStateOf(initial) }
        AlertDialog(
            onDismissRequest = { textEdit = null },
            title = { Text(title) },
            text = { QrTextField(t, { t = it }, Modifier.fillMaxWidth(), singleLine = true, title = title, keyboardActions = androidx.compose.foundation.text.KeyboardActions(onDone = { save(t); textEdit = null })) },
            confirmButton = { TextButton(onClick = { save(t); textEdit = null }) { Text(stringResource(R.string.action_save)) } },
            dismissButton = { TextButton(onClick = { textEdit = null }) { Text(stringResource(R.string.action_cancel)) } },
        )
    }
    confirm?.let { (text, action) -> ConfirmDialog(text, onDismiss = { confirm = null }, onConfirm = action) }
    if (keyDialog) RestoreKeyDialog { keyDialog = false }
    if (restoreDialog) RestoreDialog { restoreDialog = false }
    if (backupDialog) BackupDialog { backupDialog = false }
    if (codeDialog) SyncCodeDialog { codeDialog = false }
    if (manageDialog) ManageOnlineDialog { manageDialog = false }
    if (addCodeDialog) AddCodeDialog { addCodeDialog = false }
    if (langDialog && acc != null) {
        val full = Repo.full
        val codes = remember(full) { full?.let { com.mohdev.faiptv.data.LangFilter.available(it) }.orEmpty() }
        MultiChoiceDialog(
            stringResource(R.string.set_lang_filter),
            codes.map { (c, n) -> c to "$c  ($n)" },
            s.langFilter[acc.id].orEmpty().toSet(),
            header = {
                Text(stringResource(R.string.lang_filter_hint), fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Switch(s.langKeepUnknown, { v -> set { it.copy(langKeepUnknown = v) } })
                    Spacer(Modifier.width(8.dp))
                    Text(stringResource(R.string.lang_keep_unknown), fontSize = 13.sp)
                }
            },
            onDismiss = { langDialog = false },
        ) { sel ->
            set { it.copy(langFilter = it.langFilter + (acc.id to sel.toList())) }
            Repo.rebuild()
        }
    }
    lockVerify?.let { then ->
        LockPadDialog(AppLock.kind, create = false, onDismiss = { lockVerify = null }) { v -> AppLock.check(v).also { if (it) { lockVerify = null; then() } } }
    }
    lockCreate?.let { k ->
        LockPadDialog(k, create = true, onDismiss = { lockCreate = null }) { v -> AppLock.set(k, v); lockCreate = null; Nav.toast = "🔒"; true }
    }
    if (pinForLock) PinDialog(onDismiss = { pinForLock = false }, onOk = { pinForLock = false; AppLock.set("pin") }, forceCreate = true)
    when (pinStep) {
        1 -> PinDialog(onDismiss = { pinStep = 0 }, onOk = { pinStep = 2 })
        2 -> PinDialog(onDismiss = { pinStep = 0 }, onOk = { pinStep = 0 }, forceCreate = true)
        3 -> PinDialog(onDismiss = { pinStep = 0 }, onOk = { Prefs.setPin(""); pinStep = 0 })
        4 -> PinDialog(onDismiss = { pinStep = 0 }, onOk = {
            acc?.let { a -> Prefs.editPd { d -> d.copy(locked = d.locked - a.id) } }
            pinStep = 0
        })
    }
}

@Composable
private fun Header(res: Int) {
    Text(
        stringResource(res), color = MaterialTheme.colorScheme.primary, fontWeight = FontWeight.Bold,
        modifier = Modifier.padding(start = 16.dp, end = 16.dp, top = 22.dp, bottom = 6.dp),
    )
}

/** Settings rows with a cloud, by their title: the AppSettings fields behind them (empty = this device only). */
val LocalSyncMarks = androidx.compose.runtime.staticCompositionLocalOf<Map<String, List<String>>> { emptyMap() }

@Composable
private fun syncMarks(): Map<String, List<String>> {
    val synced = listOf(
        R.string.set_saver to "saverMin", R.string.set_saver_weather to "saverWeather", R.string.set_saver_prayer to "saverPrayer",
        R.string.set_mawaqit to "mawaqitUrl", R.string.set_theme to "theme", R.string.sun_place to "sunLat,sunLon,sunCity",
        R.string.set_palette to "palette", R.string.set_text_size to "textSize", R.string.set_font_weight to "fontWeight",
        R.string.set_font_width to "fontWidth", R.string.set_tips to "showTips", R.string.set_ask_profile to "askProfile",
        R.string.set_live_preview to "livePreview", R.string.set_preview_sound to "previewSound", R.string.set_player_default to "player",
        R.string.set_live_format to "liveFormat", R.string.set_engine to "engine", R.string.set_quality to "quality",
        R.string.set_fast_start to "fastStart", R.string.set_deinterlace to "deinterlace", R.string.set_zap_delay to "zapDelayMs",
        R.string.set_info_seconds to "infoSeconds", R.string.set_info_opacity to "infoOpacity", R.string.set_info_size to "infoSize",
        R.string.set_info_top to "infoTop", R.string.set_info_tech to "infoTech", R.string.set_show_speeds to "showSpeeds",
        R.string.set_show_clock to "showClock", R.string.set_show_date to "showDate", R.string.set_clock24 to "clock24",
        R.string.set_clock_seconds to "clockSeconds", R.string.set_date_format to "dateFormat", R.string.set_overlay_opacity to "overlayOpacity",
        R.string.set_intro to "introSkip", R.string.set_countdown to "nextCountdown", R.string.set_sub_size to "subSize",
        R.string.set_sub_bottom to "subBottom", R.string.set_sub_bg to "subBg", R.string.set_sub_langs to "subLangs",
        R.string.set_os_key to "osApiKey", R.string.set_os_user to "osUser", R.string.set_os_pass to "osPass",
        R.string.set_live_pause to "livePauseMin", R.string.set_alt_source to "altSource", R.string.set_night to "nightMode",
        R.string.set_leveling to "leveling", R.string.set_vod_buffer to "vodBuffer", R.string.set_vod_minibar to "vodMiniBar",
        R.string.set_remind_min to "remindMin", R.string.set_buffer to "buffer", R.string.set_auto_pip to "autoPip",
        R.string.set_auto_next to "autoNext", R.string.set_user_agent to "userAgent", R.string.set_epg_shift to "epgShiftMin",
        R.string.set_auto_lock_adult to "autoLockAdult", R.string.set_srv_lock to "srvLock", R.string.pin_set to "pinHash", R.string.pin_change to "pinHash",
        R.string.set_broken to "brokenMode", R.string.set_smart_row to "smartRow", R.string.set_sub_warn to "subWarnDays",
        R.string.set_lang_filter to "langFilter", R.string.set_badge to "refreshBadge", R.string.set_badge_pos to "badgePos",
        R.string.set_badge_color to "badgeColor,badgeOpacity", R.string.set_dns to "dns", R.string.set_refresh_hours to "refreshHours",
        R.string.set_check_updates to "checkUpdates", R.string.set_update_mode to "updateMode", R.string.set_ribbon to "showRibbon",
        R.string.set_stats to "stats",
    )
    val local = listOf(
        R.string.set_language, R.string.set_layout, R.string.set_external_app, R.string.set_tunneling, R.string.set_passthrough,
        R.string.set_afr, R.string.set_afr_fallback, R.string.set_lan,
        R.string.set_app_lock, R.string.app_lock_bio, R.string.app_lock_after,
    )
    val ctx = LocalContext.current
    return remember(com.mohdev.faiptv.core.Locales.current()) {
        synced.associate { (id, keys) -> ctx.getString(id) to keys.split(',') } + local.associate { ctx.getString(it) to emptyList<String>() }
    }
}

/** The cloud after a synced setting: reached with → (← in Arabic) on the remote, or tapped; OK switches syncing of that setting. */
private class SyncTg(val keys: List<String>) {
    var sel by mutableStateOf(false)
    val synced: Boolean get() = keys.all { Prefs.isSynced(it) }
    fun toggle() { val on = !synced; keys.forEach { Prefs.setSynced(it, on) } }
}

@Composable
private fun rememberSyncTg(title: String): SyncTg? {
    val keys = LocalSyncMarks.current[title] ?: return null
    return remember(title, keys) { SyncTg(keys) }
}

@Composable
private fun Modifier.syncKeys(tg: SyncTg?): Modifier {
    if (tg == null || tg.keys.isEmpty()) return this
    val rtl = androidx.compose.ui.platform.LocalLayoutDirection.current == androidx.compose.ui.unit.LayoutDirection.Rtl
    return this
        .onFocusChanged { if (!it.hasFocus) tg.sel = false }
        .onPreviewKeyEvent { e ->
            val k = e.keyOf
            val down = e.type == KeyEventType.KeyDown
            val ok = k == Key.DirectionCenter || k == Key.Enter || k == Key.NumPadEnter || k == Key.ButtonA
            when {
                !tg.sel -> if (down && k == (if (rtl) Key.DirectionLeft else Key.DirectionRight)) { tg.sel = true; true } else false
                ok -> { if (e.type == KeyEventType.KeyUp) tg.toggle(); true }
                k == Key.DirectionUp || k == Key.DirectionDown -> { if (down) tg.sel = false; false }
                else -> { if (down) tg.sel = false; true }
            }
        }
}

/** Blue cloud after a synced setting, grey struck cloud after one kept on this device by choice, device with a lock for device-only settings. */
@Composable
private fun SyncMark(tg: SyncTg?) {
    tg ?: return
    val on = tg.keys.isNotEmpty() && tg.synced
    val dark = MaterialTheme.colorScheme.background.luminance() < 0.5f
    val tint = when {
        tg.sel -> MaterialTheme.colorScheme.onPrimary
        on -> if (dark) Color(0xFF38BDF8) else Color(0xFF0369A1)
        else -> MaterialTheme.colorScheme.onSurfaceVariant
    }
    var m = Modifier.padding(start = 10.dp).size(34.dp).clip(androidx.compose.foundation.shape.CircleShape)
    if (tg.sel) m = m.background(MaterialTheme.colorScheme.primary)
    if (tg.keys.isNotEmpty()) m = m.pointerInput(tg) { detectTapGestures { tg.toggle() } }
    androidx.compose.foundation.layout.Box(m, contentAlignment = Alignment.Center) {
        // device-only settings (no keys) get a device with a lock, not the struck cloud of a setting switched off by hand
        val never = tg.keys.isEmpty()
        Icon(
            when { on -> Icons.Default.Cloud; never -> Icons.Default.PhonelinkLock; else -> Icons.Default.CloudOff },
            stringResource(when { on -> R.string.sync_mark_on; never -> R.string.sync_mark_never; else -> R.string.sync_mark_off }),
            tint = tint, modifier = Modifier.size(22.dp).then(if (never) Modifier.alpha(0.75f) else Modifier),
        )
    }
}

/** Title with its cloud right after it (the cloud is on the left in Arabic). */
@Composable
private fun androidx.compose.foundation.layout.RowScope.TitleWithMark(title: String, tg: SyncTg?) {
    Row(Modifier.weight(1f), verticalAlignment = Alignment.CenterVertically) {
        Text(title, Modifier.weight(1f, fill = false))
        SyncMark(tg)
    }
}

@Composable
private fun Row_(title: String, value: String, onClick: () -> Unit) {
    val tg = rememberSyncTg(title)
    FocusCard(onClick = onClick, modifier = Modifier.widthIn(max = 760.dp).fillMaxWidth().padding(vertical = 2.dp).rowFocus(title).syncKeys(tg), zoom = 1.01f) {
        Row(Modifier.padding(horizontal = 16.dp, vertical = 14.dp), verticalAlignment = Alignment.CenterVertically) {
            TitleWithMark(title, tg)
            if (value.isNotBlank()) {
                Spacer(Modifier.width(12.dp))
                Text(value, color = MaterialTheme.colorScheme.onSurfaceVariant, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.widthIn(max = 280.dp))
            }
        }
    }
}

@Composable
private fun Toggle(title: String, checked: Boolean, onChange: (Boolean) -> Unit) {
    val tg = rememberSyncTg(title)
    FocusCard(onClick = { onChange(!checked) }, modifier = Modifier.widthIn(max = 760.dp).fillMaxWidth().padding(vertical = 2.dp).rowFocus(title).syncKeys(tg), zoom = 1.01f) {
        Row(Modifier.padding(horizontal = 16.dp, vertical = 8.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween) {
            TitleWithMark(title, tg)
            Switch(checked = checked, onCheckedChange = null)
        }
    }
}


/** Main topics of the settings, with icon and a short hint of what is inside. -1 = statistics page. */
@Composable
private fun settingsCats(): List<Triple<Int, androidx.compose.ui.graphics.vector.ImageVector, String>> = listOfNotNull(
    Triple(R.string.set_general, Icons.Default.Palette, stringResource(R.string.cat_general_hint)),
    Triple(R.string.set_profiles, Icons.Default.People, stringResource(R.string.cat_profiles_hint)),
    Triple(R.string.set_player, Icons.Default.PlayCircle, stringResource(R.string.cat_player_hint)),
    Triple(R.string.set_infobar, Icons.Default.Subtitles, stringResource(R.string.cat_infobar_hint)),
    Triple(R.string.set_player_more, Icons.Default.Speed, stringResource(R.string.cat_player_more_hint)),
    Triple(R.string.set_parental, Icons.Default.Lock, stringResource(R.string.cat_parental_hint)),
    Triple(R.string.set_data, Icons.Default.Storage, stringResource(R.string.cat_data_hint)),
    Triple(R.string.set_sync, Icons.Default.Sync, stringResource(R.string.cat_sync_hint)),
    Triple(R.string.set_updates, Icons.Default.SystemUpdate, stringResource(R.string.cat_updates_hint)),
    Triple(R.string.set_advanced, Icons.Default.Build, stringResource(R.string.cat_advanced_hint)),
    if (License.enabled) Triple(R.string.set_license, Icons.Default.VpnKey, stringResource(R.string.cat_license_hint)) else null,
    Triple(R.string.set_about, Icons.Default.Info, "FA IPTV v${BuildConfig.VERSION_NAME}"),
    Triple(-1, Icons.Default.BarChart, stringResource(R.string.stats_hint)),
    Triple(-2, Icons.Default.NetworkCheck, stringResource(R.string.net_hint)),
)

@Composable
private fun SettingsCats(
    cats: List<Triple<Int, androidx.compose.ui.graphics.vector.ImageVector, String>>, sec: Int, wide: Boolean,
    modifier: Modifier, onFocus: (Int) -> Unit, onOpen: (Int) -> Unit,
) {
    val state = rememberLazyListState()
    val itemFocus = remember { ItemFocus() }
    LaunchedEffect(Unit) { itemFocus.last = sec.takeIf { it != 0 } }
    LazyColumn(modifier.enterAtFirstVisible(state, itemFocus), state = state, contentPadding = PaddingValues(12.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
        item { Text(stringResource(R.string.nav_settings), fontSize = 22.sp, fontWeight = FontWeight.Bold, modifier = Modifier.padding(start = 6.dp, bottom = 10.dp)) }
        items(cats, key = { it.first }) { (id, icon, hint) ->
            val on = wide && id == sec
            FocusCard(
                onClick = { onOpen(id) }, onFocus = { if (id > 0) onFocus(id) },
                modifier = Modifier.fillMaxWidth(), selected = on, zoom = 1.02f, focusRequester = itemFocus.req(id),
                color = if (on) MaterialTheme.colorScheme.primary.copy(alpha = 0.16f) else MaterialTheme.colorScheme.surfaceContainer,
            ) {
                Row(Modifier.padding(horizontal = 14.dp, vertical = 12.dp), verticalAlignment = Alignment.CenterVertically) {
                    Icon(icon, null, tint = MaterialTheme.colorScheme.primary, modifier = Modifier.size(26.dp))
                    Spacer(Modifier.width(14.dp))
                    Column(Modifier.weight(1f)) {
                        Text(stringResource(when (id) { -1 -> R.string.stats_title; -2 -> R.string.net_title; else -> id }), fontWeight = FontWeight.Bold, maxLines = 1)
                        Text(hint, fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    }
                    if (!wide || id < 0) Icon(Icons.AutoMirrored.Filled.KeyboardArrowRight, null, tint = MaterialTheme.colorScheme.onSurfaceVariant)
                }
            }
        }
    }
}


/**
 * Cursor memory for the settings rows (they have no list keys): each row registers itself by its title.
 * Entering a topic lands on the row used last in it, otherwise on the top visible row.
 */
class RowFocus {
    class Entry(val fr: androidx.compose.ui.focus.FocusRequester) { var y = 0f; var placed = false }
    private val rows = HashMap<String, Entry>()
    private val lastBySec = HashMap<Int, String>()
    var top = 0f
    private var sec = 0
    var pending = false

    fun forSection(s: Int): RowFocus { sec = s; return this }
    fun entry(title: String) = rows.getOrPut(title) { Entry(androidx.compose.ui.focus.FocusRequester()) }
    fun drop(title: String) { rows[title]?.placed = false }
    fun focused(title: String) { lastBySec[sec] = title }

    fun target(s: Int): androidx.compose.ui.focus.FocusRequester? {
        lastBySec[s]?.let { rows[it] }?.takeIf { it.placed && it.y >= top - 4 }?.let { return it.fr }
        return rows.values.filter { it.placed && it.y >= top - 4 }.minByOrNull { it.y }?.fr
    }

    fun enter(s: Int): androidx.compose.ui.focus.FocusRequester = target(s) ?: androidx.compose.ui.focus.FocusRequester.Default

    /** after a click on a topic: move into it once its rows are on screen */
    var openTick by androidx.compose.runtime.mutableIntStateOf(0)
    fun focusLater(s: Int) { sec = s; pending = true; openTick++ }
}

val LocalRowFocus = androidx.compose.runtime.staticCompositionLocalOf<RowFocus?> { null }

@Composable
private fun Modifier.rowFocus(title: String): Modifier {
    val reg = LocalRowFocus.current ?: return this
    val e = remember(title) { reg.entry(title) }
    DisposableEffect(title) { onDispose { reg.drop(title) } }
    return this.focusRequester(e.fr)
        .onGloballyPositioned { e.y = it.positionInRoot().y; e.placed = true }
        .onFocusChanged { if (it.isFocused) reg.focused(title) }
}


/** The sync code: shown big and as QR, with what it means. */
@Composable
private fun SyncCodeDialog(onDismiss: () -> Unit) {
    val code = Prefs.s.syncPass
    val clip = androidx.compose.ui.platform.LocalClipboardManager.current
    val copied = stringResource(R.string.copied)
    FitDialog(onDismiss = onDismiss, title = "☁ " + stringResource(R.string.sync_code), maxWidth = 720.dp, buttons = {
        if (code.isNotBlank()) TextButton(onClick = { clip.setText(androidx.compose.ui.text.AnnotatedString(code)); Nav.toast = copied }) { Text(stringResource(R.string.action_copy)) }
        TextButton(onClick = onDismiss) { Text(stringResource(R.string.action_close)) }
    }) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            if (code.isNotBlank()) QrCode(code, Modifier.size(170.dp))
            Spacer(Modifier.width(18.dp))
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Text(code.ifBlank { "—" }, fontSize = 26.sp, fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.primary, style = tabular)
                Text(stringResource(R.string.sync_code_hint), fontSize = 14.sp, lineHeight = 20.sp, color = MaterialTheme.colorScheme.onSurface)
            }
        }
    }
}

/** The online page for this device's subscriptions (dashboard /m), as QR with the sync code in the #fragment (never sent to the server). */
@Composable
private fun ManageOnlineDialog(onDismiss: () -> Unit) {
    // also an own pass phrase from before the sync codes (1.10.0): encoded, the page decodes it
    val url = Cloud.base + "/m#c=" + android.net.Uri.encode(Prefs.s.syncPass)
    FitDialog(onDismiss = onDismiss, title = stringResource(R.string.manage_online), maxWidth = 720.dp, buttons = {
        TextButton(onClick = onDismiss) { Text(stringResource(R.string.action_close)) }
    }) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            QrCode(url, Modifier.size(190.dp))
            Spacer(Modifier.width(18.dp))
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Text(Cloud.base.substringAfter("://") + "/m", fontSize = 20.sp, fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.primary)
                Text(stringResource(R.string.manage_online_hint, ""), fontSize = 14.sp, lineHeight = 20.sp, color = MaterialTheme.colorScheme.onSurface)
                Text(stringResource(R.string.sync_code_hint), fontSize = 12.sp, lineHeight = 17.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
        }
    }
}

/** Short temporary code (8 characters, 15 minutes) that adds this device to "My devices" on the online page. */
@Composable
private fun AddCodeDialog(onDismiss: () -> Unit) {
    var code by remember { mutableStateOf<String?>(null) }
    var failed by remember { mutableStateOf(false) }
    var left by remember { mutableStateOf(15 * 60) }
    LaunchedEffect(Unit) {
        val c = Sync.offerManage()
        if (c == null) failed = true else code = c
        while (code != null && left > 0) { kotlinx.coroutines.delay(1000); left-- }
        if (left <= 0) onDismiss()
    }
    FitDialog(onDismiss = onDismiss, title = stringResource(R.string.manage_code_title), maxWidth = 720.dp, buttons = {
        TextButton(onClick = onDismiss) { Text(stringResource(R.string.action_close)) }
    }) {
        Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
            when {
                failed -> Text(stringResource(R.string.manage_code_fail), color = MaterialTheme.colorScheme.error)
                code == null -> androidx.compose.material3.CircularProgressIndicator(Modifier.size(28.dp))
                else -> {
                    Text(code!!, fontSize = 40.sp, fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.primary, style = tabular)
                    Text("%d:%02d".format(java.util.Locale.US, left / 60, left % 60), fontSize = 14.sp, color = MaterialTheme.colorScheme.onSurfaceVariant, style = tabular)
                }
            }
            Text(stringResource(R.string.manage_code_hint), fontSize = 14.sp, lineHeight = 20.sp, color = MaterialTheme.colorScheme.onSurface)
            Text(Cloud.base.substringAfter("://") + "/m", fontSize = 14.sp, fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.onSurfaceVariant)
            Text(stringResource(R.string.device_id) + ": " + Cloud.publicId, fontSize = 13.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
    }
}

/** Earlier saved states from the cloud (one per day) and GitHub: pick a date to go back to it. */
@Composable
private fun BackupDialog(onDismiss: () -> Unit) {
    val scope = androidx.compose.runtime.rememberCoroutineScope()
    var list by remember { mutableStateOf<List<Sync.Backup>?>(null) }
    var err by remember { mutableStateOf<String?>(null) }
    var pick by remember { mutableStateOf<Sync.Backup?>(null) }
    var busy by remember { mutableStateOf(false) }
    LaunchedEffect(Unit) { runCatching { Sync.backups() }.onSuccess { list = it }.onFailure { err = it.message } }
    AlertDialog(
        onDismissRequest = { if (!busy) onDismiss() },
        title = { Text(stringResource(R.string.backup_title)) },
        text = {
            Column {
                Text(stringResource(R.string.backup_explain), fontSize = 13.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                err?.let { Text(it, color = MaterialTheme.colorScheme.error, fontSize = 13.sp) }
                if ((list == null && err == null) || busy) androidx.compose.material3.CircularProgressIndicator(Modifier.padding(12.dp).size(26.dp))
                list?.let { l ->
                    if (l.isEmpty()) Text("—")
                    LazyColumn(Modifier.height(320.dp)) {
                        items(l) { b ->
                            FocusCard(onClick = { pick = b }, modifier = Modifier.fillMaxWidth().padding(vertical = 2.dp), zoom = 1f) {
                                Text((if (b.cloud) "☁  " else "GitHub · ") + fmtDay(b.at) + "   " + fmtTime(b.at), Modifier.padding(12.dp), style = tabular)
                            }
                        }
                    }
                }
            }
        },
        confirmButton = { TextButton(onClick = onDismiss, enabled = !busy) { Text(stringResource(R.string.action_close)) } },
    )
    pick?.let { b ->
        ConfirmDialog(stringResource(R.string.backup_confirm, fmtDay(b.at) + " " + fmtTime(b.at)), onDismiss = { pick = null }) {
            busy = true; pick = null
            scope.launch {
                val e = Sync.restoreBackup(b)
                busy = false
                if (e == null) { Nav.toast = "✓"; onDismiss() } else err = e
            }
        }
    }
}
