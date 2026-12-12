package com.mohdev.faiptv.player

import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.offset
import androidx.compose.material.icons.filled.SwapHoriz
import androidx.compose.material.icons.filled.PictureInPicture
import androidx.compose.material.icons.filled.ClosedCaption
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.border
import androidx.compose.runtime.key
import androidx.compose.material.icons.filled.MoreHoriz
import androidx.compose.material.icons.filled.SkipPrevious
import androidx.compose.material.icons.filled.Close
import android.app.Activity
import android.app.PictureInPictureParams
import android.content.Context
import android.os.Build
import android.util.Rational
import androidx.activity.compose.BackHandler
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInHorizontally
import androidx.compose.animation.slideOutHorizontally
import androidx.compose.foundation.background
import androidx.compose.foundation.focusable
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.gestures.detectVerticalDragGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.automirrored.filled.List
import androidx.compose.material.icons.filled.AspectRatio
import androidx.compose.material.icons.filled.GridView
import androidx.compose.material.icons.filled.History
import androidx.compose.material.icons.filled.CalendarViewWeek
import androidx.compose.material.icons.filled.FastForward
import androidx.compose.material.icons.filled.FastRewind
import androidx.compose.material.icons.filled.Favorite
import androidx.compose.material.icons.filled.FavoriteBorder
import androidx.compose.material.icons.filled.FiberManualRecord
import androidx.compose.material.icons.filled.HighQuality
import androidx.compose.material.icons.filled.Info
import androidx.compose.material.icons.filled.KeyboardArrowDown
import androidx.compose.material.icons.filled.KeyboardArrowUp
import androidx.compose.material.icons.filled.Memory
import androidx.compose.material.icons.filled.OpenInNew
import androidx.compose.material.icons.filled.Pause
import androidx.compose.material.icons.filled.PictureInPictureAlt
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.SkipNext
import androidx.compose.material.icons.filled.Speed
import androidx.compose.material.icons.filled.Subtitles
import com.mohdev.faiptv.ui.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.RadioButton
import androidx.compose.material3.Slider
import androidx.compose.material3.SliderDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.input.key.Key
import androidx.compose.ui.input.key.KeyEventType
import androidx.compose.ui.input.key.key
import androidx.compose.ui.input.key.onPreviewKeyEvent
import androidx.compose.ui.input.key.type
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.mohdev.faiptv.MainActivity
import com.mohdev.faiptv.R
import com.mohdev.faiptv.core.AppLog
import com.mohdev.faiptv.core.Prefs
import com.mohdev.faiptv.core.Resume
import com.mohdev.faiptv.data.Kind
import com.mohdev.faiptv.data.Live
import com.mohdev.faiptv.data.PlayRequest
import com.mohdev.faiptv.data.Programme
import com.mohdev.faiptv.data.Repo
import com.mohdev.faiptv.data.Quality
import com.mohdev.faiptv.data.Alternatives
import com.mohdev.faiptv.record.RecordService
import com.mohdev.faiptv.ui.Brand
import com.mohdev.faiptv.ui.ChoiceDialog
import com.mohdev.faiptv.ui.FocusCard
import com.mohdev.faiptv.ui.ItemFocus
import com.mohdev.faiptv.ui.Nav
import com.mohdev.faiptv.ui.NetImage
import com.mohdev.faiptv.ui.Route
import com.mohdev.faiptv.ui.UiEnv
import com.mohdev.faiptv.ui.Vis
import com.mohdev.faiptv.ui.channelsOf
import com.mohdev.faiptv.ui.fmtDur
import com.mohdev.faiptv.ui.fmtSize
import com.mohdev.faiptv.ui.fmtTime
import com.mohdev.faiptv.ui.liveGroups
import com.mohdev.faiptv.ui.enterAtFirstVisible
import com.mohdev.faiptv.ui.rememberVis
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import java.util.Locale

/** True while the internal player is on screen and playing (used for auto picture-in-picture). */
object PlayerState {
    var playing = false
}

fun enterPip(ctx: Context) {
    val a = ctx as? Activity ?: return
    if (Build.VERSION.SDK_INT < 26 || !UiEnv.pipSupported) return
    runCatching {
        a.enterPictureInPictureMode(PictureInPictureParams.Builder().setAspectRatio(Rational(16, 9)).build())
    }.onFailure { AppLog.w("pip", "failed: ${it.message}") }
}

private val digitKeys = mapOf(
    Key.Zero to 0, Key.One to 1, Key.Two to 2, Key.Three to 3, Key.Four to 4, Key.Five to 5, Key.Six to 6, Key.Seven to 7, Key.Eight to 8, Key.Nine to 9,
    Key.NumPad0 to 0, Key.NumPad1 to 1, Key.NumPad2 to 2, Key.NumPad3 to 3, Key.NumPad4 to 4,
    Key.NumPad5 to 5, Key.NumPad6 to 6, Key.NumPad7 to 7, Key.NumPad8 to 8, Key.NumPad9 to 9,
)

private fun engineFor(req: PlayRequest): String = when (Prefs.s.engine) {
    "vlc" -> "vlc"
    "exo" -> "exo"
    else -> if (req.key in Prefs.s.vlcKeys) "vlc" else "exo"
}

/** Players always run left-to-right (channel names, seek bar, buttons), also with Arabic UI. */
@Composable
fun PlayerScreen(req: PlayRequest) {
    androidx.compose.runtime.CompositionLocalProvider(androidx.compose.ui.platform.LocalLayoutDirection provides androidx.compose.ui.unit.LayoutDirection.Ltr) {
        PlayerContent(req)
    }
}

@Composable
private fun PlayerContent(req: PlayRequest) {
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    val cur by rememberUpdatedState(req)
    val acc = Prefs.active
    val lib = Repo.lib
    val vis: Vis? = if (lib != null && acc != null) rememberVis(lib, acc.id) else null
    val isVod = req.kind != Kind.LIVE || req.isCatchup
    val isLive = !isVod

    // ---------------- state
    var engineKind by remember { mutableStateOf(engineFor(req)) }
    var isPlaying by remember { mutableStateOf(false) }
    var buffering by remember { mutableStateOf(true) }
    var pos by remember { mutableLongStateOf(0L) }
    var dur by remember { mutableLongStateOf(0L) }
    var error by remember { mutableStateOf<String?>(null) }
    /** likely cause from the connection check (no network, no internet, server down …), shown with the error */
    var netCause by remember { mutableStateOf("") }
    var retries by remember { mutableIntStateOf(0) }
    var triedHls by remember { mutableStateOf(false) }
    var resizeIdx by remember { mutableIntStateOf(0) }
    var controls by remember { mutableStateOf(false) }
    var infoUntil by remember { mutableLongStateOf(System.currentTimeMillis() + 5000) }
    var overlay by remember { mutableStateOf(false) }
    var lastInput by remember { mutableLongStateOf(System.currentTimeMillis()) }
    var hint by remember { mutableStateOf<String?>(null) }
    var dialog by remember { mutableStateOf<String?>(null) }  // tracks | quality | speed
    var stats by remember { mutableStateOf(Stats()) }
    var rateKbps by remember { mutableIntStateOf(0) }
    var sessionBytes by remember { mutableLongStateOf(0L) }
    var txKbps by remember { mutableIntStateOf(0) }
    var epgNow by remember { mutableStateOf<Programme?>(null) }
    var epgNext by remember { mutableStateOf<Programme?>(null) }
    var zapTarget by remember { mutableStateOf<Live?>(null) }
    var digits by remember { mutableStateOf("") }
    val rootFocus = remember { FocusRequester() }

    fun poke() { lastInput = System.currentTimeMillis() }
    fun showInfo() {
        val secs = Prefs.s.infoSeconds
        infoUntil = if (secs == 0) Long.MAX_VALUE else System.currentTimeMillis() + secs * 1000L
    }
    fun showHint(s: String) { hint = s; poke() }

    // ---------------- engine
    val loadStart = remember { longArrayOf(0L, 0L) }     // [load time, 1 = start already counted]
    val fx = remember { AudioFx() }
    var pausedAt by remember { mutableLongStateOf(0L) }
    var behindMs by remember { mutableLongStateOf(0L) }   // live pause: how far behind the live picture
    val triedAlt = remember { HashSet<String>() }
    val listener = remember {
        object : EngineListener {
            var onErr: (String, Boolean) -> Unit = { _, _ -> }
            var onEnd: () -> Unit = {}
            var onReadyHook: () -> Unit = {}
            override fun onState(playing: Boolean, buffering0: Boolean) {
                if (buffering0 && !buffering && loadStart[1] == 1L && playing) Quality.rebuffer(cur.key)
                isPlaying = playing; buffering = buffering0; PlayerState.playing = playing
            }
            override fun onReady() { retries = 0; error = null; buffering = false; onReadyHook() }
            override fun onEnded() = onEnd()
            override fun onError(code: String, unsupported: Boolean) = onErr(code, unsupported)
        }
    }
    val engine: Engine = remember(engineKind) {
        if (engineKind == "vlc") runCatching { VlcEngine(ctx, listener) as Engine }.getOrElse {
            AppLog.e("player", "VLC engine failed", it); ExoEngine(ctx, listener, isVod)
        } else ExoEngine(ctx, listener, isVod)
    }
    DisposableEffect(engine) { onDispose { engine.release() } }

    // Watch position: saved every 3 s from the first second, on pause, on every episode switch, on Back and when the app goes to the
    // background. [resumeGuard] holds the request the engine really plays and the saved point it must reach first:
    // until it is reached (the seek at the start can be slow or ignored) nothing is written, so a resume point is
    // never overwritten with "a few seconds in" or with the position of the episode played just before.
    val resumeGuard = remember { ResumeGuard() }
    fun saveResume() {
        val r = cur
        if (r.kind == Kind.LIVE || acc == null) return
        if (resumeGuard.key != r.key || !resumeGuard.ok) return
        val d = engine.duration()
        if (d <= 0) return
        val p = engine.position()
        if (p < 1_000) return
        Prefs.saveResume(
            Resume(
                key = r.key, accountId = acc.id, kind = r.kind.name, title = r.title, poster = r.poster,
                posMs = p, durMs = d, updated = System.currentTimeMillis(),
                seriesId = r.seriesId ?: "", episodeId = r.episodeId ?: "",
                itemId = if (r.kind == Kind.MOVIE) r.key.removePrefix("movie:") else "",
            )
        )
    }

    val queue: List<Live> = Nav.liveQueue.ifEmpty { vis?.allLive ?: emptyList() }
    fun currentLive(): Live? = cur.liveId?.let { id -> lib?.liveById?.get(id) }

    fun playLive(ch0: Live) {
        val a = acc ?: return
        zapTarget = null
        // a channel marked as not working: play another version of it instead (setting "alternative")
        val ch = if (Prefs.s.brokenMode == "alt" && com.mohdev.faiptv.data.Broken.isBroken(a.id, ch0.id))
            Alternatives.find(vis?.allLive ?: emptyList(), ch0) { Quality["live:${it.id}"].score }.firstOrNull { !com.mohdev.faiptv.data.Broken.isBroken(a.id, it.id) } ?: ch0
        else ch0
        Prefs.pushRecent(a.id, ch.id)
        Nav.replaceTop(Route.Player(Repo.playLive(a, ch)))
    }

    /** Back to the channel watched before (like the "last" key of a receiver). */
    fun lastChannel() {
        val a = acc ?: return
        val prev = Prefs.pd.recentLive[a.id].orEmpty().firstOrNull { it != cur.liveId } ?: return
        lib?.liveById?.get(prev)?.let { playLive(it) }
    }

    /** Zapping: the info bar shows the target at once, the stream opens after a short pause (saves connections). */
    fun zap(step: Int) {
        if (!isLive || queue.isEmpty()) return
        val from = zapTarget?.id ?: cur.liveId
        val i = queue.indexOfFirst { it.id == from }
        // channels marked as not working are skipped while zapping
        var j = (if (i < 0) 0 else i)
        for (n in queue.indices) {
            j = (j + step).mod(queue.size)
            if (acc == null || Prefs.s.brokenMode != "mark" || !com.mohdev.faiptv.data.Broken.isBroken(acc.id, queue[j].id)) break
        }
        zapTarget = queue[j]
        showInfo()
    }

    fun nextEpisode(): Boolean {
        val a = acc ?: return false
        val q = Nav.episodeQueue
        val i = q.indexOfFirst { it.second.id == cur.episodeId }
        if (i < 0 || i + 1 >= q.size) return false
        saveResume()
        val (s, e) = q[i + 1]
        // both ways (next and previous) continue where that episode was left; a finished one starts again
        Nav.replaceTop(Route.Player(Repo.playEpisode(a, s, e)))
        return true
    }

    // series helpers: "skip intro" in the first 2 minutes, "next episode in N s" at the end
    val nextCancel = remember(cur.key) { booleanArrayOf(false) }
    var nextCancelState by remember(cur.key) { mutableStateOf(false) }
    var introDone by remember(cur.key) { mutableStateOf(false) }
    var cornerId by remember { mutableStateOf<String?>(null) }
    val epIdx = Nav.episodeQueue.indexOfFirst { it.second.id == cur.episodeId }
    val hasNextEp = cur.kind == Kind.SERIES && epIdx >= 0 && epIdx + 1 < Nav.episodeQueue.size
    val introEnd = cur.seriesId?.let { com.mohdev.faiptv.data.SeriesMemory.introEnd(it) } ?: 0L
    val introOn = Prefs.s.introSkip && cur.kind == Kind.SERIES && !introDone && dur > 10 * 60_000 && pos in 3_000..120_000 && pos < introEnd - 3_000
    val countdownOn = Prefs.s.nextCountdown > 0 && hasNextEp && Prefs.s.autoNext && !nextCancelState && dur > 60_000 && dur - pos in 1..(Prefs.s.nextCountdown * 1000L + 400)
    fun skipIntro() { introDone = true; resumeGuard.ok = true; cur.seriesId?.let { engine.seekTo(com.mohdev.faiptv.data.SeriesMemory.introEnd(it)) } }
    LaunchedEffect(countdownOn, pos / 1000) { if (countdownOn && dur - pos <= 600) nextEpisode() }

    /** Seeking by hand early in an episode teaches where the intro of this series ends. */
    fun userSeek(to0: Long) {
        val to = to0.coerceAtLeast(0)
        val from = engine.position()
        val sid = cur.seriesId
        if (sid != null && from < 180_000 && to > from && to in 20_000..300_000) com.mohdev.faiptv.data.SeriesMemory.setIntro(sid, to)
        resumeGuard.ok = true // the user chose the position
        engine.seekTo(to)
    }

    fun prevEpisode(): Boolean {
        val a = acc ?: return false
        val q = Nav.episodeQueue
        val i = q.indexOfFirst { it.second.id == cur.episodeId }
        if (i <= 0) return false
        saveResume()
        val (s, e) = q[i - 1]
        Nav.replaceTop(Route.Player(Repo.playEpisode(a, s, e)))
        return true
    }

    listener.onEnd = {
        saveResume()
        if (cur.kind == Kind.SERIES && Prefs.s.autoNext && !nextCancel[0]) nextEpisode()
        else if (isLive) engine.load(cur)
    }
    listener.onReadyHook = {
        if (loadStart[1] == 0L) {
            loadStart[1] = 1L
            Quality.started(cur.key, System.currentTimeMillis() - loadStart[0])
            acc?.let { a ->
                com.mohdev.faiptv.data.Usage.started(a.id, System.currentTimeMillis() - loadStart[0])
                cur.liveId?.let { com.mohdev.faiptv.data.Broken.ok(a.id, it) }
            }
            acc?.let { com.mohdev.faiptv.data.Usage.watch(Prefs.profileId, it.id, cur, 0, true) }
            // it plays: an old "server does not answer" is out of date
            acc?.let { a -> if (com.mohdev.faiptv.core.NetCheck.servers[a.id]?.level == "down") com.mohdev.faiptv.core.NetCheck.quickAsync() }
        }
        fx.apply(engine.audioSession(), Prefs.s.nightMode, Prefs.s.leveling)
        engine.subtitleStyle(Prefs.s.subSize, Prefs.s.subBottom, Prefs.s.subBg)
        // the same audio / subtitle language as last time in this series
        cur.seriesId?.let { id -> com.mohdev.faiptv.data.SeriesMemory[id].let { p -> if (p.audio.isNotBlank() || p.text.isNotBlank()) engine.preferLanguages(p.audio, p.text) } }
    }
    listener.onErr = { code, unsupported ->
        val r = cur
        val alt = if (isLive && Prefs.s.altSource && retries >= 3) currentLive()?.let { ch ->
            Alternatives.find(vis?.allLive ?: emptyList(), ch) { Quality["live:${it.id}"].score }.firstOrNull { it.id !in triedAlt }
        } else null
        when {
            engineKind == "exo" && unsupported && !triedHls && !r.url.contains(".m3u8") -> { triedHls = true; engine.load(r, forceHls = true) }
            engineKind == "exo" && Prefs.s.engine == "auto" && (unsupported || retries >= 2) -> {
                Prefs.update { s -> s.copy(vlcKeys = (listOf(r.key) + (s.vlcKeys - r.key)).take(300)) }
                showHint(ctx.getString(R.string.player_switch_vlc))
                engineKind = "vlc"
            }
            alt != null -> {
                // same channel from another source (FHD → HD → SD / backup feed)
                Quality.failed(r.key)
                triedAlt += alt.id
                showHint(ctx.getString(R.string.player_alt_source, vis?.liveName(alt) ?: alt.name))
                playLive(alt)
            }
            isLive && retries < 5 -> {
                retries++
                // second failed try: check the connection so the user sees at once why it does not play
                if (retries == 2) scope.launch {
                    val c = com.mohdev.faiptv.core.NetCheck.quick()
                    if (c.isNotEmpty() && error == null) showHint(com.mohdev.faiptv.core.NetCheck.causeText(ctx, c))
                }
                scope.launch {
                    hint = ctx.getString(R.string.player_reconnecting)
                    delay(1200L * retries)
                    engine.load(cur, forceHls = triedHls)
                }
            }
            else -> {
                Quality.failed(r.key); acc?.let { com.mohdev.faiptv.data.Usage.failed(it.id) }; error = code
                netCause = ""
                scope.launch { netCause = com.mohdev.faiptv.core.NetCheck.causeText(ctx, com.mohdev.faiptv.core.NetCheck.quick()) }
            }
        }
    }

    // (re)load on a new request or engine
    LaunchedEffect(engine, req) {
        error = null; retries = 0; triedHls = false; epgNow = null; epgNext = null; sessionBytes = 0
        loadStart[0] = System.currentTimeMillis(); loadStart[1] = 0L; pausedAt = 0L; behindMs = 0L
        engine.setResize(resizeIdx)
        resumeGuard.arm(req)
        runCatching { engine.load(req) }.onFailure { error = it.message }
        showInfo()
        runCatching { rootFocus.requestFocus() }
        if (isLive && !req.isCatchup && acc != null) {
            val ch = currentLive()
            if (ch != null) {
                val list = Repo.epg(acc, ch, full = false)
                val now = System.currentTimeMillis()
                epgNow = list.firstOrNull { it.isNow(now) }
                epgNext = list.firstOrNull { it.start >= now }
            }
        }
    }

    // zapping debounce
    LaunchedEffect(zapTarget) {
        val t = zapTarget ?: return@LaunchedEffect
        delay(Prefs.s.zapDelayMs.toLong())
        playLive(t)
    }

    // number entry
    LaunchedEffect(digits) {
        if (digits.isEmpty()) return@LaunchedEffect
        delay(1500)
        val n = digits.toIntOrNull()
        val zero = digits == "0"
        digits = ""
        if (zero) { lastChannel(); return@LaunchedEffect }
        val target = n?.let { num -> queue.firstOrNull { it.num == num } ?: vis?.allLive?.firstOrNull { it.num == num } }
        if (target != null) playLive(target) else showHint("—")
    }

    val behindMsBase = remember { longArrayOf(0L) }
    fun togglePause() {
        if (engine.isPlaying()) {
            engine.pause()
            if (isLive && !cur.isCatchup) pausedAt = System.currentTimeMillis()
        } else {
            if (pausedAt > 0) { behindMsBase[0] += System.currentTimeMillis() - pausedAt; behindMs = behindMsBase[0]; pausedAt = 0 }
            engine.play()
        }
    }
    fun backToLive() { behindMsBase[0] = 0; behindMs = 0; pausedAt = 0; engine.load(cur) }

    // ticker: progress, stats, auto-hide
    LaunchedEffect(engine) {
        var tick = 0
        var lastBytes = 0L
        var lastT = System.currentTimeMillis()
        val uid = android.os.Process.myUid()
        var lastRx = android.net.TrafficStats.getUidRxBytes(uid)
        var lastTx = android.net.TrafficStats.getUidTxBytes(uid)
        while (true) {
            pos = engine.position()
            dur = engine.duration()
            val now = System.currentTimeMillis()
            resumeGuard.check(pos, engine.isPlaying(), now)?.let { AppLog.i("player", "resume seek again → ${it / 1000} s"); engine.seekTo(it) }
            if (tick % 2 == 0) {
                val st = engine.stats()
                val dt = (now - lastT).coerceAtLeast(1)
                val rx = android.net.TrafficStats.getUidRxBytes(uid)
                val tx = android.net.TrafficStats.getUidTxBytes(uid)
                if (rx >= 0 && lastRx >= 0) {
                    // whole app traffic (works for both engines): receive and send speed
                    val d = (rx - lastRx).coerceAtLeast(0)
                    rateKbps = (d * 8 / dt).toInt()
                    txKbps = ((tx - lastTx).coerceAtLeast(0) * 8 / dt).toInt()
                    sessionBytes += d
                } else {
                    val delta = (st.bytes - lastBytes).coerceAtLeast(0)
                    if (lastBytes > 0) rateKbps = (delta * 8 / dt).toInt()
                    if (st.bytes >= lastBytes) sessionBytes += delta
                }
                lastRx = rx; lastTx = tx
                lastBytes = st.bytes; lastT = now
                if (engine.isPlaying() && dt < 10_000) acc?.let { com.mohdev.faiptv.data.Usage.watch(Prefs.profileId, it.id, cur, dt, false) }
                stats = st
            }
            // paused by the user: the position at once
            if (isVod && !engine.isPlaying() && !engine.playWhenReady() && pos != resumeGuard.savedPausedAt) { resumeGuard.savedPausedAt = pos; saveResume() }
            // the position at once at any point: every 3 s while it plays
            if (isVod && tick % 6 == 5) saveResume()
            if (++tick % 20 == 0) { saveResume(); if (isLive && rateKbps > 0) Quality.rate(cur.key, rateKbps) }
            if (pausedAt > 0) behindMs = System.currentTimeMillis() - pausedAt + behindMsBase[0]
            val idle = now - lastInput
            if (controls && isPlaying && idle > 6000 && dialog == null) controls = false
            if (overlay && idle > 15000 && dialog == null) overlay = false
            if (hint != null && idle > 2500) hint = null
            delay(500)
        }
    }

    // pause in background, immersive while open
    val lifecycleOwner = androidx.lifecycle.compose.LocalLifecycleOwner.current
    DisposableEffect(lifecycleOwner) {
        (ctx as? MainActivity)?.setBarsHidden(true)
        var resumeOnStart = false
        val obs = androidx.lifecycle.LifecycleEventObserver { _, ev ->
            if (ev == androidx.lifecycle.Lifecycle.Event.ON_STOP) { resumeOnStart = engine.playWhenReady(); engine.pause(); saveResume() }
            if (ev == androidx.lifecycle.Lifecycle.Event.ON_START && resumeOnStart) engine.play()
        }
        lifecycleOwner.lifecycle.addObserver(obs)
        onDispose {
            saveResume()
            fx.release()
            Quality.save()
            com.mohdev.faiptv.data.Usage.save()
            lifecycleOwner.lifecycle.removeObserver(obs)
            (ctx as? MainActivity)?.setBarsHidden(false)
            PlayerState.playing = false
        }
    }

    // match the display refresh rate to the video (50/60 Hz)
    val fpsKnown = stats.fps
    LaunchedEffect(fpsKnown, req.key) {
        if (!Prefs.s.afr) return@LaunchedEffect
        val fps = if (fpsKnown > 0) fpsKnown else if (isLive) Prefs.s.afrFallback.toFloat() else 0f
        (ctx as? Activity)?.let { DisplayRate.match(it, fps) }
    }
    DisposableEffect(Unit) { onDispose { (ctx as? Activity)?.let { DisplayRate.reset(it) } } }

    LaunchedEffect(controls, overlay) { if (!controls && !overlay) runCatching { rootFocus.requestFocus() } }

    BackHandler {
        when {
            countdownOn -> { nextCancel[0] = true; nextCancelState = true }
            UiEnv.inPip -> Nav.pop()
            digits.isNotEmpty() -> digits = ""
            overlay -> overlay = false
            controls -> controls = false
            else -> Nav.pop()
        }
    }

    val infoVisible = isLive && (System.currentTimeMillis() < infoUntil || controls || zapTarget != null) && !overlay
    // re-evaluate info visibility every second
    var clock by remember { mutableLongStateOf(0L) }
    LaunchedEffect(Unit) { while (true) { delay(1000); clock = System.currentTimeMillis() } }
    @Suppress("UNUSED_EXPRESSION") clock

    Box(
        Modifier
            .fillMaxSize()
            .background(Color.Black)
            .focusRequester(rootFocus)
            .onPreviewKeyEvent { e ->
                if (e.type != KeyEventType.KeyDown) return@onPreviewKeyEvent false
                poke()
                val d = digitKeys[e.key]
                when {
                    e.key == Key.MediaPlayPause || e.key == Key.MediaPlay || e.key == Key.MediaPause || e.key == Key.Spacebar -> {
                        togglePause(); true
                    }
                    e.key == Key.ChannelUp || e.key == Key.PageUp -> { zap(-1); true }
                    e.key == Key.ChannelDown || e.key == Key.PageDown -> { zap(1); true }
                    e.key == Key.MediaFastForward -> { resumeGuard.ok = true; engine.seekTo(engine.position() + 30_000); true }
                    e.key == Key.MediaRewind -> { resumeGuard.ok = true; engine.seekTo((engine.position() - 30_000).coerceAtLeast(0)); true }
                    e.key == Key.MediaNext -> { if (cur.kind == Kind.SERIES) nextEpisode() else zap(1); true }
                    e.key == Key.MediaPrevious -> { zap(-1); true }
                    e.key == Key.Info || e.key == Key.Guide -> { if (System.currentTimeMillis() < infoUntil) infoUntil = 0 else showInfo(); true }
                    d != null && isLive && !overlay && dialog == null -> { digits = (digits + d).take(4); true }
                    overlay || dialog != null -> false
                    controls -> when {
                        // live: up/down always switch channels, even with the buttons visible
                        isLive && (e.key == Key.DirectionUp || e.key == Key.DirectionDown) -> { zap(if (e.key == Key.DirectionUp) -1 else 1); true }
                        else -> false
                    }
                    isLive -> when (e.key) {
                        Key.DirectionUp -> { zap(-1); true }
                        Key.DirectionDown -> { zap(1); true }
                        Key.DirectionLeft, Key.DirectionRight -> { overlay = true; true }
                        Key.DirectionCenter, Key.Enter, Key.NumPadEnter, Key.Menu, Key.ButtonA -> { controls = true; showInfo(); true }
                        else -> false
                    }
                    else -> when (e.key) {
                        Key.DirectionLeft -> { userSeek(engine.position() - 10_000); showHint("-10s"); true }
                        Key.DirectionRight -> { userSeek(engine.position() + 10_000); showHint("+10s"); true }
                        // OK while "skip intro" / "next episode" is offered = take it
                        Key.DirectionCenter, Key.Enter, Key.NumPadEnter, Key.ButtonA -> {
                            when {
                                countdownOn -> nextEpisode()
                                introOn -> skipIntro()
                                else -> controls = true
                            }
                            true
                        }
                        Key.DirectionUp, Key.DirectionDown, Key.Menu -> { controls = true; true }
                        else -> false
                    }
                }
            }
            .focusable()
            .pointerInput(isLive) {
                detectTapGestures(
                    onTap = { controls = !controls; if (controls) showInfo(); poke() },
                    onDoubleTap = { o ->
                        if (!isLive) {
                            val fwd = o.x > size.width / 2
                            resumeGuard.ok = true
                            engine.seekTo((engine.position() + if (fwd) 10_000 else -10_000).coerceAtLeast(0))
                            showHint(if (fwd) "+10s" else "-10s")
                        }
                    },
                )
            }
            .pointerInput(isLive) {
                if (isLive) {
                    var total = 0f
                    detectVerticalDragGestures(
                        onDragStart = { total = 0f },
                        onDragEnd = { if (total < -120) zap(1) else if (total > 120) zap(-1) },
                        onVerticalDrag = { _, dy -> total += dy },
                    )
                }
            },
    ) {
        androidx.compose.runtime.key(engine) { engine.Surface(Modifier.fillMaxSize()) }

        if (buffering && error == null) {
            CircularProgressIndicator(Modifier.align(Alignment.Center).size(56.dp), color = Brand.Cyan)
        }

        hint?.let {
            Text(
                it, color = Color.White, fontSize = 18.sp,
                modifier = Modifier.align(Alignment.Center).padding(top = 130.dp)
                    .clip(RoundedCornerShape(10.dp)).background(Color(0xAA000000)).padding(horizontal = 16.dp, vertical = 8.dp),
            )
        }

        // second channel small in the corner (muted), e.g. a match while watching something else
        val cornerCh = cornerId?.let { lib?.liveById?.get(it) }
        if (isLive && cornerCh != null && acc != null && !UiEnv.inPip) {
            Box(
                Modifier.align(Alignment.BottomEnd).padding(24.dp).fillMaxWidth(0.3f).aspectRatio(16f / 9f)
                    .clip(RoundedCornerShape(10.dp)).border(2.dp, Brand.Cyan, RoundedCornerShape(10.dp)).background(Color.Black),
            ) { key(cornerCh.id) { CornerPlayer(acc, cornerCh) } }
        }
        // "skip intro" / "next episode in N s": OK takes it
        if (!isLive && (introOn || countdownOn) && !UiEnv.inPip && dialog == null) {
            Column(
                Modifier.align(Alignment.BottomEnd).padding(end = 32.dp, bottom = if (controls) 190.dp else 48.dp)
                    .clip(RoundedCornerShape(12.dp)).background(Color(0xD90B1220)).border(1.dp, Brand.Cyan, RoundedCornerShape(12.dp))
                    .padding(horizontal = 18.dp, vertical = 12.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
            ) {
                if (countdownOn) {
                    val left = ((dur - pos) / 1000).coerceAtLeast(0)
                    Text(stringResource(R.string.next_in, left), color = Color.White, fontSize = 16.sp, fontWeight = FontWeight.Bold, style = com.mohdev.faiptv.ui.tabular)
                    Text(stringResource(R.string.next_hint), color = Color(0xFFCBD5E1), fontSize = 12.sp)
                } else {
                    Text("⏭  " + stringResource(R.string.skip_intro), color = Color.White, fontSize = 16.sp, fontWeight = FontWeight.Bold)
                    Text(stringResource(R.string.skip_hint), color = Color(0xFFCBD5E1), fontSize = 12.sp)
                }
            }
        }
        if (isLive && behindMs > 2000 && !UiEnv.inPip) {
            Text(
                "⏸ -" + fmtDur(behindMs), color = Color.White, fontSize = 14.sp, style = com.mohdev.faiptv.ui.tabular,
                modifier = Modifier.align(Alignment.TopStart).padding(20.dp).clip(RoundedCornerShape(8.dp)).background(Color(0xCC000000)).padding(horizontal = 10.dp, vertical = 4.dp),
            )
        }
        if (digits.isNotEmpty()) {
            Text(
                digits, color = Color.White, fontSize = 44.sp, fontWeight = FontWeight.Bold,
                modifier = Modifier.align(Alignment.TopEnd).padding(28.dp)
                    .clip(RoundedCornerShape(12.dp)).background(Color(0xCC000000)).padding(horizontal = 20.dp, vertical = 8.dp),
            )
        }

        error?.let { err ->
            Column(
                Modifier.align(Alignment.Center).clip(RoundedCornerShape(16.dp)).background(Color(0xE6111A2B)).padding(24.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
            ) {
                Text(stringResource(R.string.player_error, err), color = Color.White)
                if (netCause.isNotEmpty()) Text(stringResource(R.string.net_cause, netCause), color = Color(0xFFFBBF24), modifier = Modifier.padding(top = 8.dp))
                Spacer(Modifier.height(16.dp))
                Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    Button(onClick = { error = null; retries = 0; engine.load(cur, triedHls) }) {
                        Icon(Icons.Default.Refresh, null); Spacer(Modifier.width(6.dp)); Text(stringResource(R.string.retry))
                    }
                    OutlinedButton(onClick = { error = null; engineKind = if (engineKind == "vlc") "exo" else "vlc" }) {
                        Text(if (engineKind == "vlc") "ExoPlayer" else "VLC")
                    }
                    OutlinedButton(onClick = { External.open(ctx, cur.copy(startAtMs = engine.position())) }) {
                        Text(stringResource(R.string.action_external))
                    }
                }
            }
        }

        if (!UiEnv.inPip) {
            val opacity = Prefs.s.infoOpacity / 100f
            val scale = when (Prefs.s.infoSize) { "s" -> 0.85f; "l" -> 1.2f; else -> 1f }
            val shownLive = zapTarget ?: currentLive()
            val info: @Composable () -> Unit = {
                InfoBar(
                    ch = shownLive, title = if (shownLive != null && vis != null) vis.liveName(shownLive) else cur.title,
                    sub = cur.subtitle, now = if (zapTarget == null) epgNow else null, next = if (zapTarget == null) epgNext else null,
                    stats = if (zapTarget == null) stats else null, rateKbps = rateKbps, txKbps = txKbps, sessionBytes = sessionBytes,
                    engine = engine.name, opacity = opacity, scale = scale, catchup = cur.isCatchup,
                )
            }
            if (Prefs.s.infoTop) {
                AnimatedVisibility(infoVisible, enter = fadeIn(), exit = fadeOut(), modifier = Modifier.align(Alignment.TopCenter)) { info() }
            }
            Column(Modifier.align(Alignment.BottomCenter).fillMaxWidth()) {
                if (!Prefs.s.infoTop) AnimatedVisibility(infoVisible, enter = fadeIn(), exit = fadeOut()) { info() }
                AnimatedVisibility(controls && !overlay, enter = fadeIn(), exit = fadeOut()) {
                    Controls(
                        req = cur, isVod = isVod, isPlaying = isPlaying, pos = pos, dur = dur, engineName = engine.name, poke = ::poke,
                        onPlayPause = { togglePause() },
                        behindMs = behindMs, onLive = { backToLive() }, onLast = { lastChannel() },
                        onMulti = { cur.liveId?.let { id -> Nav.push(Route.Multi(listOf(id) + queue.map { it.id }.filter { it != id }.take(1))) } },
                        onSeek = { userSeek(it) },
                        onZap = ::zap,
                        onChannels = { controls = false; overlay = true },
                        onNext = { nextEpisode() }, onPrev = { prevEpisode() },
                        cornerOn = cornerId != null,
                        onSwap = { val c = cornerId?.let { lib?.liveById?.get(it) }; if (c != null) { cornerId = cur.liveId; playLive(c) } },
                        hasPrev = cur.kind == Kind.SERIES && Nav.episodeQueue.indexOfFirst { it.second.id == cur.episodeId } > 0,
                        hasNext = cur.kind == Kind.SERIES && Nav.episodeQueue.indexOfFirst { it.second.id == cur.episodeId }.let { it >= 0 && it + 1 < Nav.episodeQueue.size },
                        onDialog = { dialog = it },
                        onAspect = { resizeIdx = (resizeIdx + 1) % 3; engine.setResize(resizeIdx); showHint(ctx.getString(listOf(R.string.aspect_fit, R.string.aspect_zoom, R.string.aspect_fill)[resizeIdx])) },
                        onEngine = { engineKind = if (engineKind == "vlc") "exo" else "vlc"; showHint(if (engineKind == "vlc") "VLC" else "ExoPlayer") },
                        onPip = { enterPip(ctx) },
                        onExternal = { engine.pause(); External.open(ctx, cur.copy(startAtMs = engine.position())) },
                        onRecord = {
                            (ctx as? MainActivity)?.askNotificationPermission()
                            RecordService.startNow(ctx, cur.url, cur.title, cur.userAgent, 0L)
                            showHint(ctx.getString(R.string.rec_started, cur.title))
                        },
                        onInfo = { if (System.currentTimeMillis() < infoUntil) infoUntil = 0 else showInfo() },
                        onBack = { Nav.pop() },
                        onGuide = { Nav.push(Route.Guide(Nav.liveGroup)) },
                        tech = buildList {
                            if (stats.width > 0) add("${stats.width}×${stats.height} ${qualityLabel(stats.height)}")
                            if (Prefs.s.showSpeeds) { add(String.format(Locale.US, "▼ %.1f Mb/s", rateKbps / 1000f)); add(String.format(Locale.US, "▲ %.0f kb/s", txKbps.toFloat())) }
                            add(engine.name)
                        }.joinToString("  ·  "),
                    )
                }
            }
            if (isVod && dur > 0 && !controls && Prefs.s.vodMiniBar) {
                Box(Modifier.align(Alignment.BottomCenter).fillMaxWidth().height(3.dp).background(Color(0x33FFFFFF))) {
                    Box(Modifier.fillMaxHeight().fillMaxWidth((pos.toFloat() / dur).coerceIn(0f, 1f)).background(Brand.Cyan.copy(alpha = 0.8f)))
                }
            }
            if (isLive && vis != null) {
                AnimatedVisibility(
                    overlay, enter = slideInHorizontally { -it } + fadeIn(), exit = slideOutHorizontally { -it } + fadeOut(),
                    modifier = Modifier.align(Alignment.CenterStart).fillMaxHeight(),
                ) {
                    ChannelOverlay(vis, cur.liveId, Prefs.s.overlayOpacity / 100f, poke = ::poke, onPick = { ch, list, g ->
                        if (ch.id == cur.liveId) overlay = false else { Nav.liveQueue = list; Nav.liveGroup = g; playLive(ch) }
                    })
                }
            }
        }
    }

    when (dialog) {
        "tracks" -> TracksDialog(
            engine,
            onAudio = { l -> cur.seriesId?.let { if (l.isNotBlank()) com.mohdev.faiptv.data.SeriesMemory.setAudio(it, l) } },
            onText = { l -> cur.seriesId?.let { if (l.isNotBlank()) com.mohdev.faiptv.data.SeriesMemory.setText(it, l) } },
        ) { dialog = null; poke() }
        "subs" -> SubtitleSearchDialog(cur, onDismiss = { dialog = null }) { file, lang ->
            engine.addSubtitle(file, lang)
            cur.seriesId?.let { com.mohdev.faiptv.data.SeriesMemory.setText(it, lang) }
            dialog = null; showHint("✓ " + lang.uppercase(Locale.US))
        }
        "corner" -> CornerPickDialog(vis, queue, cur.liveId, onDismiss = { dialog = null }) { id -> cornerId = id; dialog = null }
        "quality" -> {
            // real other qualities of a live channel = its other versions on the server (FHD / HD / SD …)
            val alts = if (isLive) currentLive()?.let { ch ->
                Alternatives.find(vis?.allLive ?: emptyList(), ch) { Quality["live:${it.id}"].score }.take(8).map { a ->
                    (vis?.liveName(a) ?: a.name) to { playLive(a) }
                }
            }.orEmpty() else emptyList()
            val now = if (stats.width > 0) "${stats.width}×${stats.height} (${qualityLabel(stats.height)})" else ""
            QualityDialog(engine, alts, now) { dialog = null; poke() }
        }
        "speed" -> {
            val speeds = listOf(0.5f, 0.75f, 1f, 1.25f, 1.5f, 2f)
            ChoiceDialog(stringResource(R.string.player_speed), speeds.map { it to "${it}x" }, engine.speed(), onDismiss = { dialog = null }) {
                engine.setSpeed(it); dialog = null
            }
        }
    }
}

/** Bottom (or top) bar while zapping: channel, programme, real picture/stream data. */
@Composable
private fun InfoBar(
    ch: Live?, title: String, sub: String, now: Programme?, next: Programme?, stats: Stats?, rateKbps: Int, txKbps: Int, sessionBytes: Long,
    engine: String, opacity: Float, scale: Float, catchup: Boolean,
) {
    Column(
        Modifier.fillMaxWidth().padding(horizontal = 24.dp, vertical = 12.dp)
            .clip(RoundedCornerShape(16.dp)).background(Color.Black.copy(alpha = opacity)).padding((14 * scale).dp),
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            // fixed sizes for every part: the bar keeps its size while zapping, only the content changes.
            // far left: channel logo, its number centred below
            if (ch != null) {
                Column(Modifier.width((96 * scale).dp), horizontalAlignment = Alignment.CenterHorizontally) {
                    Box(Modifier.size(width = (88 * scale).dp, height = (54 * scale).dp).clip(RoundedCornerShape(8.dp)).background(Color(0x22FFFFFF)), contentAlignment = Alignment.Center) {
                        NetImage(ch.logo, Modifier.fillMaxSize().padding(4.dp), ContentScale.Fit, fallback = ch.name)
                    }
                    Text(
                        if (ch.num > 0) ch.num.toString() else " ", color = Brand.Cyan, fontSize = (18 * scale).sp, fontWeight = FontWeight.Bold,
                        maxLines = 1, style = com.mohdev.faiptv.ui.tabular, textAlign = androidx.compose.ui.text.style.TextAlign.Center,
                        modifier = Modifier.padding(top = 2.dp),
                    )
                }
                Spacer(Modifier.width((12 * scale).dp))
            }
            // texts in the middle of the bar (centred)
            Column(Modifier.weight(1f), horizontalAlignment = Alignment.CenterHorizontally) {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.Center) {
                    if (!catchup && ch != null) {
                        Text(
                            stringResource(R.string.player_live), color = Color.White, fontSize = (10 * scale).sp, fontWeight = FontWeight.Bold,
                            modifier = Modifier.clip(RoundedCornerShape(4.dp)).background(Brand.Live).padding(horizontal = 6.dp, vertical = 1.dp),
                        )
                        Spacer(Modifier.width(8.dp))
                    }
                    com.mohdev.faiptv.ui.MarqueeText(title, true, color = Color.White, fontSize = (20 * scale).sp, fontWeight = FontWeight.Bold, center = true)
                }
                val line = now?.let { "${fmtTime(it.start)}–${fmtTime(it.end)}  ${it.title}" } ?: sub
                com.mohdev.faiptv.ui.MarqueeText(line.ifBlank { " " }, true, color = Color(0xFFE2E8F0), fontSize = (14 * scale).sp, center = true)
                val t = System.currentTimeMillis()
                LinearProgressIndicator(
                    progress = { now?.let { p -> ((t - p.start).toFloat() / (p.end - p.start).coerceAtLeast(1)).coerceIn(0f, 1f) } ?: 0f },
                    modifier = Modifier.padding(top = 4.dp).widthIn(max = 420.dp).fillMaxWidth().height(3.dp),
                    color = if (now != null) Brand.Cyan else Color.Transparent, trackColor = if (now != null) Color(0x44FFFFFF) else Color.Transparent,
                )
                Text(
                    next?.let { "${stringResource(R.string.epg_next)}: ${fmtTime(it.start)}  ${it.title}" } ?: " ",
                    color = Color(0xFFCBD5E1), fontSize = (12 * scale).sp, maxLines = 1, overflow = TextOverflow.Ellipsis,
                    textAlign = androidx.compose.ui.text.style.TextAlign.Center,
                )
            }
            com.mohdev.faiptv.ui.ClockView(Color.White, 18 * scale, center = true)
        }
        if (Prefs.s.infoTech) {
            // fixed slots and widths: nothing jumps while the numbers change
            val stats = stats ?: Stats()
            val dash = "—"
            val chips = buildList<Pair<String, Int>> {
                add((if (stats.width > 0) "${stats.width}×${stats.height}" else dash) to 86)
                add(qualityLabel(stats.height).ifBlank { dash } to 44)
                add((if (stats.fps > 0) String.format(Locale.US, "%.0f fps", stats.fps) else dash) to 56)
                add(stats.vcodec.ifBlank { dash } to 60)
                add((if (stats.acodec.isNotBlank()) stats.acodec + when (stats.channels) { 6 -> " 5.1"; 8 -> " 7.1"; 2 -> " 2.0"; 1 -> " 1.0"; else -> "" } else dash) to 76)
                if (Prefs.s.showSpeeds) {
                    add(String.format(Locale.US, "▼ %.1f Mb/s", rateKbps / 1000f) to 96)
                    add(String.format(Locale.US, "▲ %d kb/s", txKbps) to 88)
                    add((if (stats.netEstimateKbps > 0) String.format(Locale.US, "⇅ %.1f Mb/s", stats.netEstimateKbps / 1000f) else "⇅ $dash") to 96)
                }
                add((if (sessionBytes > 0) fmtSize(sessionBytes) else dash) to 70)
                add(engine to 76)
                if (stats.dropped > 0) add("⚠ ${stats.dropped}" to 56)
            }
            Row(Modifier.fillMaxWidth().padding(top = (8 * scale).dp), horizontalArrangement = Arrangement.spacedBy(6.dp, Alignment.CenterHorizontally)) {
                chips.forEach { (text, w) ->
                    Box(
                        Modifier.width((w * scale).dp).clip(RoundedCornerShape(6.dp)).background(Color(0x33FFFFFF)).padding(vertical = 2.dp),
                        contentAlignment = Alignment.Center,
                    ) {
                        Text(text, color = Color.White, fontSize = (11 * scale).sp, maxLines = 1, style = com.mohdev.faiptv.ui.tabular)
                    }
                }
            }
        }
    }
}

/** Semi-transparent channel list over the running picture: categories + channels, navigable with the remote. */
@Composable
private fun ChannelOverlay(vis: Vis, currentId: String?, opacity: Float, poke: () -> Unit, onPick: (Live, List<Live>, String) -> Unit) {
    val groups = liveGroups(vis, withNew = false)
    var group by remember { mutableStateOf(Nav.liveGroup.takeIf { g -> groups.any { it.id == g } } ?: com.mohdev.faiptv.ui.CAT_ALL) }
    val channels = remember(vis, group) { channelsOf(vis, group) }
    val chState = rememberLazyListState()
    val chFocus = remember { ItemFocus() }
    val gState = rememberLazyListState()
    val gFocus = remember { ItemFocus() }
    LaunchedEffect(channels) {
        val idx = channels.indexOfFirst { it.id == currentId }.coerceAtLeast(0)
        if (idx > 3) chState.scrollToItem(idx - 3)
        delay(80)
        runCatching { chFocus.req(channels.getOrNull(idx)?.id ?: "").requestFocus() }
    }
    val bg = Color(0xFF0B1220).copy(alpha = opacity)
    Column(Modifier.fillMaxHeight().background(bg)) {
    Row(Modifier.width(540.dp).padding(horizontal = 16.dp, vertical = 8.dp), verticalAlignment = Alignment.CenterVertically) {
        Text(stringResource(R.string.player_channels), color = Color.White, fontWeight = FontWeight.Bold, modifier = Modifier.weight(1f))
        com.mohdev.faiptv.ui.ClockView(Color.White, 16f)
    }
    Row(Modifier.weight(1f)) {
        LazyColumn(
            Modifier.width(210.dp).fillMaxHeight().enterAtFirstVisible(gState, gFocus),
            state = gState, contentPadding = PaddingValues(8.dp),
        ) {
            items(groups, key = { it.id }) { g ->
                FocusCard(
                    onClick = { group = g.id; poke() }, onFocus = poke, modifier = Modifier.fillMaxWidth(),
                    selected = g.id == group, color = Color.Transparent, zoom = 1f, focusRequester = gFocus.req(g.id),
                ) { gf ->
                    com.mohdev.faiptv.ui.MarqueeText(
                        g.label, gf, Modifier.padding(horizontal = 10.dp, vertical = 9.dp), color = if (g.id == group) Brand.Cyan else Color.White, fontSize = 13.sp,
                    )
                }
            }
        }
        LazyColumn(
            Modifier.width(330.dp).fillMaxHeight().enterAtFirstVisible(chState, chFocus),
            state = chState, contentPadding = PaddingValues(8.dp), verticalArrangement = Arrangement.spacedBy(2.dp),
        ) {
            items(channels, key = { it.id }) { ch ->
                FocusCard(
                    onClick = { onPick(ch, channels, group) }, onFocus = poke, modifier = Modifier.fillMaxWidth(),
                    selected = ch.id == currentId, color = Color.Transparent, zoom = 1f, focusRequester = chFocus.req(ch.id),
                ) { cf ->
                    Row(Modifier.padding(horizontal = 8.dp, vertical = 6.dp), verticalAlignment = Alignment.CenterVertically) {
                        Text(if (ch.num > 0) ch.num.toString() else "", color = Color(0xFFCBD5E1), fontSize = 12.sp, modifier = Modifier.width(36.dp), style = com.mohdev.faiptv.ui.tabular)
                        Box(Modifier.size(width = 48.dp, height = 30.dp).clip(RoundedCornerShape(4.dp)).background(Color(0x22FFFFFF))) {
                            NetImage(ch.logo, Modifier.fillMaxSize().padding(2.dp), ContentScale.Fit, fallback = ch.name)
                        }
                        Spacer(Modifier.width(10.dp))
                        Column {
                            com.mohdev.faiptv.ui.MarqueeText(vis.liveName(ch), cf, color = Color.White, fontSize = 14.sp)
                            Repo.nowTitle(ch)?.let { com.mohdev.faiptv.ui.MarqueeText(it, cf, color = Color(0xFFCBD5E1), fontSize = 11.sp) }
                        }
                    }
                }
            }
        }
    }
    }
}

@Composable
private fun Controls(
    req: PlayRequest, isVod: Boolean, isPlaying: Boolean, pos: Long, dur: Long, engineName: String, poke: () -> Unit,
    onPlayPause: () -> Unit, onSeek: (Long) -> Unit, onZap: (Int) -> Unit, onChannels: () -> Unit, onNext: () -> Unit, hasNext: Boolean,
    onDialog: (String) -> Unit, onAspect: () -> Unit, onEngine: () -> Unit, onPip: () -> Unit, onExternal: () -> Unit,
    onRecord: () -> Unit, onInfo: () -> Unit, onBack: () -> Unit, onGuide: () -> Unit, tech: String,
    behindMs: Long, onLive: () -> Unit, onLast: () -> Unit, onMulti: () -> Unit,
    onPrev: () -> Unit = {}, hasPrev: Boolean = false,
    cornerOn: Boolean = false, onSwap: () -> Unit = {},
) {
    if (isVod) {
        VodControls(
            req, isPlaying, pos, dur, tech, poke, onPlayPause, onSeek, onPrev, hasPrev, onNext, hasNext, onBack,
            more = buildList {
                add(Triple(Icons.Default.Subtitles, stringResource(R.string.player_tracks)) { onDialog("tracks") })
                add(Triple(Icons.Default.ClosedCaption, stringResource(R.string.subs_online)) { onDialog("subs") })
                add(Triple(Icons.Default.HighQuality, stringResource(R.string.player_video)) { onDialog("quality") })
                add(Triple(Icons.Default.Speed, stringResource(R.string.player_speed)) { onDialog("speed") })
                add(Triple(Icons.Default.AspectRatio, stringResource(R.string.player_aspect), onAspect))
                add(Triple(Icons.Default.FastRewind, "−10 s") { onSeek((pos - 10_000).coerceAtLeast(0)) })
                add(Triple(Icons.Default.FastForward, "+10 s") { onSeek(pos + 10_000) })
                add(Triple(Icons.Default.Memory, engineName, onEngine))
                if (UiEnv.pipSupported) add(Triple(Icons.Default.PictureInPictureAlt, stringResource(R.string.player_pip), onPip))
                add(Triple(Icons.Default.OpenInNew, stringResource(R.string.action_external), onExternal))
            },
        )
        return
    }
    val playFocus = remember { FocusRequester() }
    LaunchedEffect(Unit) { runCatching { playFocus.requestFocus() } }
    val acc = Prefs.active
    val isLive = !isVod
    Column(
        Modifier.fillMaxWidth().background(androidx.compose.ui.graphics.Brush.verticalGradient(listOf(Color.Transparent, Color(0xE6000000))))
            .padding(horizontal = 24.dp, vertical = 14.dp),
    ) {
        if (isVod && dur > 0) {
            var dragging by remember { mutableStateOf(false) }
            var dragValue by remember { mutableFloatStateOf(0f) }
            Slider(
                value = if (dragging) dragValue else pos.toFloat().coerceIn(0f, dur.toFloat()),
                onValueChange = { dragging = true; dragValue = it; poke() },
                onValueChangeFinished = { onSeek(dragValue.toLong()); dragging = false },
                valueRange = 0f..dur.toFloat(),
                colors = SliderDefaults.colors(thumbColor = Brand.Cyan, activeTrackColor = Brand.Cyan, inactiveTrackColor = Color(0x55FFFFFF)),
            )
            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                Text(fmtDur(if (dragging) dragValue.toLong() else pos) + " / " + fmtDur(dur), color = Color.White, fontSize = 13.sp, style = com.mohdev.faiptv.ui.tabular)
                Spacer(Modifier.weight(1f))
                Box(Modifier.width(380.dp), contentAlignment = Alignment.Center) {
                    Text(tech, color = Color(0xFFCBD5E1), fontSize = 12.sp, maxLines = 1, style = com.mohdev.faiptv.ui.tabular)
                }
                Spacer(Modifier.width(12.dp))
                Text("-" + fmtDur(dur - pos), color = Color.White, fontSize = 13.sp, style = com.mohdev.faiptv.ui.tabular)
            }
        }
        LazyRow(
            Modifier.fillMaxWidth().padding(top = 6.dp),
            horizontalArrangement = Arrangement.spacedBy(4.dp, Alignment.CenterHorizontally), verticalAlignment = Alignment.CenterVertically,
        ) {
            item { CtlButton(Icons.AutoMirrored.Filled.ArrowBack, stringResource(R.string.action_close), poke, onBack) }
            if (isLive) item { CtlButton(Icons.AutoMirrored.Filled.List, stringResource(R.string.player_channels), poke, onChannels, label = true) }
            if (isLive) item { CtlButton(Icons.Default.KeyboardArrowUp, "-", poke, { onZap(-1) }) }
            if (isVod) item { CtlButton(Icons.Default.FastRewind, "-10", poke, { onSeek((pos - 10_000).coerceAtLeast(0)) }) }
            item { CtlButton(if (isPlaying) Icons.Default.Pause else Icons.Default.PlayArrow, "play", poke, onPlayPause, big = true, focus = playFocus) }
            if (isVod) item { CtlButton(Icons.Default.FastForward, "+10", poke, { onSeek(pos + 10_000) }) }
            if (isLive) item { CtlButton(Icons.Default.KeyboardArrowDown, "+", poke, { onZap(1) }) }
            if (hasNext) item { CtlButton(Icons.Default.SkipNext, stringResource(R.string.player_next_ep), poke, onNext, label = true) }
            item { CtlButton(Icons.Default.Subtitles, stringResource(R.string.player_tracks), poke, { onDialog("tracks") }, label = true) }
            item { CtlButton(Icons.Default.HighQuality, stringResource(R.string.player_video), poke, { onDialog("quality") }, label = true) }
            item { CtlButton(Icons.Default.AspectRatio, stringResource(R.string.player_aspect), poke, onAspect, label = true) }
            if (isVod) item { CtlButton(Icons.Default.Speed, stringResource(R.string.player_speed), poke, { onDialog("speed") }, label = true) }
            if (isLive && behindMs > 2000) item { CtlButton(Icons.Default.SkipNext, stringResource(R.string.player_back_live) + " (-" + fmtDur(behindMs) + ")", poke, onLive, label = true, tint = Brand.Live) }
            if (isLive) item { CtlButton(Icons.Default.History, stringResource(R.string.player_last), poke, onLast, label = true) }
            if (isLive) item { CtlButton(Icons.Default.GridView, stringResource(R.string.player_multi), poke, onMulti, label = true) }
            if (isLive) item { CtlButton(Icons.Default.PictureInPicture, stringResource(R.string.corner_title), poke, { onDialog("corner") }, label = true) }
            if (isLive && cornerOn) item { CtlButton(Icons.Default.SwapHoriz, stringResource(R.string.corner_swap), poke, onSwap, label = true) }
            if (isLive) item { CtlButton(Icons.Default.Info, stringResource(R.string.player_info), poke, onInfo, label = true) }
            if (isLive) item { CtlButton(Icons.Default.CalendarViewWeek, stringResource(R.string.guide), poke, onGuide, label = true) }
            if (isLive && !req.isCatchup) {
                item { CtlButton(Icons.Default.FiberManualRecord, stringResource(R.string.action_record), poke, onRecord, label = true, tint = Brand.Live) }
                if (acc != null && req.liveId != null && !Prefs.isKids) item {
                    val key = "live:${req.liveId}"
                    val fav = Prefs.isFav(acc.id, key)
                    CtlButton(
                        if (fav) Icons.Default.Favorite else Icons.Default.FavoriteBorder,
                        stringResource(if (fav) R.string.action_fav_remove else R.string.action_fav_add), poke,
                        { Prefs.toggleFav(acc.id, key) }, label = true, tint = if (fav) Brand.Pink else Color.White,
                    )
                }
            }
            item { CtlButton(Icons.Default.Memory, engineName, poke, onEngine, label = true) }
            if (UiEnv.pipSupported) item { CtlButton(Icons.Default.PictureInPictureAlt, stringResource(R.string.player_pip), poke, onPip, label = true) }
            item { CtlButton(Icons.Default.OpenInNew, stringResource(R.string.action_external), poke, onExternal, label = true) }
        }
    }
}

@Composable
private fun CtlButton(
    icon: ImageVector, desc: String, poke: () -> Unit, onClick: () -> Unit,
    big: Boolean = false, focus: FocusRequester? = null, label: Boolean = false, tint: Color = Color.White,
) {
    var focused by remember { mutableStateOf(false) }
    // fixed width: the label under the focused button must not push the other buttons around
    Column(horizontalAlignment = Alignment.CenterHorizontally, modifier = Modifier.width(if (big) 62.dp else 54.dp)) {
        androidx.compose.material3.IconButton(
            onClick = { poke(); onClick() },
            modifier = Modifier
                .then(if (focus != null) Modifier.focusRequester(focus) else Modifier)
                .onFocusChanged { focused = it.isFocused; if (it.isFocused) poke() }
                .size(if (big) 46.dp else 36.dp)
                .clip(CircleShape)
                .background(if (focused) Brand.Cyan else Color(0x40FFFFFF)),
        ) {
            Icon(icon, desc, tint = if (focused) Color.Black else tint, modifier = Modifier.size(if (big) 25.dp else 19.dp))
        }
        // the name of the button always appears while it has the focus (scrolls if long)
        Box(Modifier.fillMaxWidth(), contentAlignment = Alignment.Center) {
            com.mohdev.faiptv.ui.MarqueeText(if (focused && (label || Prefs.s.showTips)) desc else " ", focused, color = Color.White, fontSize = 11.sp)
        }
    }
}

@Composable
private fun TracksDialog(engine: Engine, onAudio: (String) -> Unit = {}, onText: (String) -> Unit = {}, onDismiss: () -> Unit) {
    val t = remember { engine.tracks() }
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text(stringResource(R.string.player_tracks)) },
        text = {
            LazyColumn(Modifier.height(380.dp)) {
                item { TrackHeader(stringResource(R.string.player_audio)) }
                if (t.audio.isEmpty()) item { Text("—") }
                items(t.audio.size) { i -> val o = t.audio[i]; TrackRow(o.label, o.selected) { o.apply(); onAudio(o.lang); onDismiss() } }
                item { TrackHeader(stringResource(R.string.player_subtitles)) }
                item { TrackRow(stringResource(R.string.player_off), t.textIsOff) { t.textOff(); onText("off"); onDismiss() } }
                items(t.text.size) { i -> val o = t.text[i]; TrackRow(o.label, o.selected && !t.textIsOff) { o.apply(); onText(o.lang); onDismiss() } }
            }
        },
        confirmButton = { TextButton(onClick = onDismiss) { Text(stringResource(R.string.action_close)) } },
    )
}

/** Like YouTube: automatic, maximum, or a fixed resolution (helps on weak connections). */
@Composable
private fun QualityDialog(engine: Engine, alts: List<Pair<String, () -> Unit>>, now: String, onDismiss: () -> Unit) {
    val t = remember { engine.tracks() }
    val presets = listOf(
        "auto" to stringResource(R.string.quality_auto), "max" to stringResource(R.string.quality_max),
        "1080" to "1080p", "720" to "720p", "480" to "480p", "360" to "360p",
    )
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text(stringResource(R.string.player_video)) },
        text = {
            LazyColumn(Modifier.height(380.dp)) {
                items(presets.size) { i ->
                    val (k, label) = presets[i]
                    TrackRow(label, false) { engine.setQuality(k); if (k == "auto") t.videoAuto(); onDismiss() }
                }
                if (t.video.size <= 1) item {
                    // most IPTV streams carry ONE picture size: the presets above can only choose when the stream offers several
                    Text(
                        stringResource(R.string.quality_single, now.ifBlank { "—" }), fontSize = 13.sp, color = MaterialTheme.colorScheme.onSurfaceVariant,
                        modifier = Modifier.padding(vertical = 8.dp),
                    )
                }
                if (alts.isNotEmpty()) {
                    item { TrackHeader(stringResource(R.string.quality_versions)) }
                    items(alts.size) { i -> val (label, go) = alts[i]; TrackRow(label, false) { go(); onDismiss() } }
                }
                if (t.video.size > 1) {
                    item { TrackHeader(stringResource(R.string.quality_stream)) }
                    items(t.video.size) { i -> val o = t.video[i]; TrackRow(o.label, o.selected && !t.videoIsAuto) { o.apply(); onDismiss() } }
                }
            }
        },
        confirmButton = { TextButton(onClick = onDismiss) { Text(stringResource(R.string.action_close)) } },
    )
}

@Composable
private fun TrackHeader(t: String) {
    Text(t, fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.primary, modifier = Modifier.padding(top = 12.dp, bottom = 4.dp))
}

@Composable
private fun TrackRow(label: String, selected: Boolean, onClick: () -> Unit) {
    FocusCard(onClick = onClick, modifier = Modifier.fillMaxWidth().padding(vertical = 2.dp), color = Color.Transparent, zoom = 1f) {
        Row(Modifier.padding(horizontal = 8.dp, vertical = 8.dp), verticalAlignment = Alignment.CenterVertically) {
            RadioButton(selected = selected, onClick = null)
            Spacer(Modifier.width(8.dp))
            Text(label)
        }
    }
}


/**
 * Movies and series, like YouTube: title on top of the bar, progress with percent, only the main buttons
 * (close · previous · play/pause · next · more); everything else sits in "more".
 */
@Composable
private fun VodControls(
    req: PlayRequest, isPlaying: Boolean, pos: Long, dur: Long, tech: String, poke: () -> Unit,
    onPlayPause: () -> Unit, onSeek: (Long) -> Unit, onPrev: () -> Unit, hasPrev: Boolean, onNext: () -> Unit, hasNext: Boolean,
    onBack: () -> Unit, more: List<Triple<ImageVector, String, () -> Unit>>,
) {
    val playFocus = remember { FocusRequester() }
    LaunchedEffect(Unit) { runCatching { playFocus.requestFocus() } }
    var showMore by remember { mutableStateOf(false) }
    Column(
        Modifier.fillMaxWidth().background(androidx.compose.ui.graphics.Brush.verticalGradient(listOf(Color.Transparent, Color(0xE6000000))))
            .padding(horizontal = 28.dp, vertical = 8.dp),
    ) {
        // series: name + season and episode number; film: its title. Aligned by the language of the text
        val se = Regex("""S(\d+)\s*E(\d+)""").find(req.subtitle)
        val title = if (req.kind == Kind.SERIES && se != null) "${req.title}  ·  S${se.groupValues[1]} · E${se.groupValues[2]}" else req.title
        com.mohdev.faiptv.ui.MarqueeText(title, true, color = Color.White, fontSize = 17.sp, fontWeight = FontWeight.Bold, fill = true)
        if (dur > 0) {
            SeekBar(pos, dur, poke, onSeek)
            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                Text(fmtDur(pos) + " / " + fmtDur(dur), color = Color.White, fontSize = 13.sp, style = com.mohdev.faiptv.ui.tabular, modifier = Modifier.width(150.dp))
                Box(Modifier.weight(1f), contentAlignment = Alignment.Center) {
                    Text(tech, color = Color(0xFFCBD5E1), fontSize = 12.sp, maxLines = 1, style = com.mohdev.faiptv.ui.tabular)
                }
                Text(
                    "-" + fmtDur(dur - pos), color = Color.White, fontSize = 13.sp, style = com.mohdev.faiptv.ui.tabular,
                    textAlign = androidx.compose.ui.text.style.TextAlign.End, modifier = Modifier.width(150.dp),
                )
            }
        }
        Row(Modifier.fillMaxWidth().padding(top = 2.dp), horizontalArrangement = Arrangement.spacedBy(4.dp, Alignment.CenterHorizontally), verticalAlignment = Alignment.CenterVertically) {
            CtlButton(Icons.Default.Close, stringResource(R.string.action_close), poke, onBack, label = true)
            if (req.kind == Kind.SERIES) CtlButton(Icons.Default.SkipPrevious, stringResource(R.string.player_prev_ep), poke, { if (hasPrev) onPrev() }, label = true, tint = if (hasPrev) Color.White else Color(0x66FFFFFF))
            CtlButton(if (isPlaying) Icons.Default.Pause else Icons.Default.PlayArrow, stringResource(if (isPlaying) R.string.player_pause else R.string.player_play), poke, onPlayPause, big = true, focus = playFocus, label = true)
            if (req.kind == Kind.SERIES) CtlButton(Icons.Default.SkipNext, stringResource(R.string.player_next_ep), poke, { if (hasNext) onNext() }, label = true, tint = if (hasNext) Color.White else Color(0x66FFFFFF))
            CtlButton(Icons.Default.MoreHoriz, stringResource(R.string.player_more), poke, { showMore = true }, label = true)
        }
    }
    if (showMore) MoreSheet(more, poke) { showMore = false }
}

/** The other player functions as a light, see-through list at the side (from "more"). */
@Composable
private fun MoreSheet(items: List<Triple<ImageVector, String, () -> Unit>>, poke: () -> Unit, onDismiss: () -> Unit) {
    val first = remember { FocusRequester() }
    LaunchedEffect(Unit) { repeat(5) { kotlinx.coroutines.delay(60); if (runCatching { first.requestFocus() }.isSuccess) return@LaunchedEffect } }
    androidx.compose.ui.window.Dialog(onDismissRequest = onDismiss, properties = androidx.compose.ui.window.DialogProperties(usePlatformDefaultWidth = false)) {
        // no dark veil over the picture
        (androidx.compose.ui.platform.LocalView.current.parent as? androidx.compose.ui.window.DialogWindowProvider)?.window?.setDimAmount(0f)
        androidx.compose.runtime.CompositionLocalProvider(androidx.compose.ui.platform.LocalLayoutDirection provides androidx.compose.ui.unit.LayoutDirection.Ltr) {
            Box(Modifier.fillMaxSize().padding(end = 28.dp, bottom = 120.dp), contentAlignment = Alignment.BottomEnd) {
                LazyColumn(
                    Modifier.width(260.dp).heightIn(max = 420.dp).clip(RoundedCornerShape(14.dp)).background(Color(0x8C0B1220))
                        .border(1.dp, Color(0x26FFFFFF), RoundedCornerShape(14.dp)).padding(6.dp),
                    verticalArrangement = Arrangement.spacedBy(2.dp),
                ) {
                    items(items.size) { i ->
                        val (icon, label, action) = items[i]
                        FocusCard(
                            onClick = { poke(); onDismiss(); action() }, color = Color.Transparent, zoom = 1f,
                            shape = RoundedCornerShape(10.dp), focusRequester = if (i == 0) first else null,
                            modifier = Modifier.fillMaxWidth(),
                        ) { f ->
                            Row(
                                Modifier.fillMaxWidth().background(if (f) Brand.Cyan else Color.Transparent).padding(horizontal = 12.dp, vertical = 9.dp),
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                Icon(icon, null, tint = if (f) Color.Black else Color.White, modifier = Modifier.size(20.dp))
                                Spacer(Modifier.width(12.dp))
                                com.mohdev.faiptv.ui.MarqueeText(label, f, color = if (f) Color.Black else Color.White, fontSize = 14.sp, fontWeight = FontWeight.Medium, fill = true)
                            }
                        }
                    }
                }
            }
        }
    }
}

/**
 * Progress like YouTube: the percent runs inside the filled part, the time sits above the knob.
 * ◀ ▶ preview the new position (held = faster), it is taken after a short pause or with OK; touch: tap or drag.
 */
@Composable
private fun SeekBar(pos: Long, dur: Long, poke: () -> Unit, onSeek: (Long) -> Unit) {
    var target by remember { mutableStateOf<Long?>(null) }
    var focused by remember { mutableStateOf(false) }
    var held by remember { mutableIntStateOf(0) }
    val shown = (target ?: pos).coerceIn(0, dur)
    val f = (shown.toFloat() / dur.coerceAtLeast(1)).coerceIn(0f, 1f)
    val pct = (f * 100).toInt()
    LaunchedEffect(target) { val t = target ?: return@LaunchedEffect; delay(800); onSeek(t); target = null }
    androidx.compose.foundation.layout.BoxWithConstraints(
        Modifier.fillMaxWidth().height(40.dp).padding(top = 2.dp)
            .onFocusChanged { focused = it.isFocused }
            .onPreviewKeyEvent { e ->
                val dir = when (e.key) { Key.DirectionLeft -> -1; Key.DirectionRight -> 1; else -> 0 }
                if (dir != 0) {
                    if (e.type == KeyEventType.KeyDown) {
                        held++
                        val step = when { held > 25 -> 120_000L; held > 8 -> 30_000L; else -> 10_000L }
                        target = (shown + dir * step).coerceIn(0, dur); poke()
                    } else held = 0
                    return@onPreviewKeyEvent true
                }
                if ((e.key == Key.DirectionCenter || e.key == Key.Enter) && e.type == KeyEventType.KeyUp && target != null) { onSeek(target!!); target = null; return@onPreviewKeyEvent true }
                false
            }
            .focusable()
            .pointerInput(dur) {
                detectTapGestures { o -> onSeek((dur * (o.x / size.width)).toLong()); poke() }
            },
    ) {
        val w = maxWidth
        val trackH = if (focused) 14.dp else 10.dp
        // time above the knob
        val bubbleW = 66.dp
        Box(
            Modifier.offset(x = (w * f - bubbleW / 2).coerceIn(0.dp, w - bubbleW)).width(bubbleW)
                .clip(RoundedCornerShape(6.dp)).background(if (focused || target != null) Brand.Cyan else Color(0xCC000000)).padding(vertical = 1.dp),
            contentAlignment = Alignment.Center,
        ) {
            Text(fmtDur(shown), color = if (focused || target != null) Color.Black else Color.White, fontSize = 11.sp, fontWeight = FontWeight.Bold, style = com.mohdev.faiptv.ui.tabular)
        }
        Box(Modifier.align(Alignment.BottomStart).padding(bottom = 6.dp).fillMaxWidth().height(trackH).clip(RoundedCornerShape(trackH / 2)).background(Color(0x55FFFFFF))) {
            Box(Modifier.fillMaxHeight().fillMaxWidth(f).background(Brand.Cyan), contentAlignment = Alignment.CenterEnd) {
                if (f > 0.07f) Text("$pct%", color = Color.Black, fontSize = 9.sp, fontWeight = FontWeight.Bold, style = com.mohdev.faiptv.ui.tabular, modifier = Modifier.padding(end = 8.dp))
            }
            if (f <= 0.07f) Text("$pct%", color = Color.White, fontSize = 9.sp, fontWeight = FontWeight.Bold, style = com.mohdev.faiptv.ui.tabular,
                modifier = Modifier.align(Alignment.CenterStart).padding(start = w * f + 6.dp))
        }
        val knob = if (focused) 18.dp else 13.dp
        Box(
            Modifier.align(Alignment.BottomStart).padding(bottom = 6.dp + trackH / 2 - knob / 2)
                .offset(x = (w * f - knob / 2).coerceIn(0.dp, w - knob)).size(knob).clip(CircleShape).background(Color.White)
                .border(3.dp, Brand.Cyan, CircleShape),
        )
    }
}

/** Muted small player for the corner window. */
@Composable
private fun CornerPlayer(acc: com.mohdev.faiptv.data.Account, ch: Live) {
    val ctx = LocalContext.current
    val engine = remember {
        ExoEngine(ctx, object : EngineListener {
            override fun onState(playing: Boolean, buffering: Boolean) {}
            override fun onReady() {}
            override fun onEnded() {}
            override fun onError(code: String, unsupported: Boolean) {}
        })
    }
    DisposableEffect(Unit) { onDispose { engine.release() } }
    LaunchedEffect(ch.id) { engine.setVolume(0f); engine.load(Repo.playLive(acc, ch)) }
    engine.Surface(Modifier.fillMaxSize())
}

/** Pick the channel for the corner window. */
@Composable
private fun CornerPickDialog(vis: Vis?, queue: List<Live>, current: String?, onDismiss: () -> Unit, onPick: (String?) -> Unit) {
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text(stringResource(R.string.corner_title)) },
        text = {
            LazyColumn(Modifier.height(420.dp)) {
                item { TrackRow(stringResource(R.string.corner_off), false) { onPick(null) } }
                items(queue.filter { it.id != current }.size) { i ->
                    val ch = queue.filter { it.id != current }[i]
                    TrackRow((if (ch.num > 0) "${ch.num}  " else "") + (vis?.liveName(ch) ?: ch.name), false) { onPick(ch.id) }
                }
            }
        },
        confirmButton = { TextButton(onClick = onDismiss) { Text(stringResource(R.string.action_close)) } },
    )
}

/** Subtitles from the internet (OpenSubtitles) for the film / episode playing now. */
@Composable
private fun SubtitleSearchDialog(req: PlayRequest, onDismiss: () -> Unit, onPick: (java.io.File, String) -> Unit) {
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    var hits by remember { mutableStateOf<List<com.mohdev.faiptv.data.SubHit>?>(null) }
    var err by remember { mutableStateOf<String?>(null) }
    var busy by remember { mutableStateOf(false) }
    val se = Regex("""S(\d+)\s*E(\d+)""").find(req.subtitle)
    LaunchedEffect(Unit) {
        if (!com.mohdev.faiptv.data.Subtitles.ready) { err = ctx.getString(R.string.subs_need_key); return@LaunchedEffect }
        runCatching { com.mohdev.faiptv.data.Subtitles.search(req.title, se?.groupValues?.get(1)?.toIntOrNull(), se?.groupValues?.get(2)?.toIntOrNull()) }
            .onSuccess { hits = it }.onFailure { err = it.message }
    }
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text(stringResource(R.string.subs_online)) },
        text = {
            Column {
                Text(req.title + (se?.let { "  ·  " + it.value } ?: ""), fontSize = 13.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                err?.let { Text(it, color = MaterialTheme.colorScheme.error, fontSize = 13.sp) }
                if (hits == null && err == null || busy) CircularProgressIndicator(Modifier.padding(16.dp).size(28.dp))
                hits?.let { list ->
                    if (list.isEmpty()) Text(stringResource(R.string.subs_none))
                    LazyColumn(Modifier.height(360.dp)) {
                        items(list.size) { i ->
                            val h = list[i]
                            TrackRow("${h.lang.uppercase(Locale.US)}  ·  ${h.release.take(60)}  ·  ⇩${h.downloads}" + if (h.hearing) "  ·  HI" else "", false) {
                                if (busy) return@TrackRow
                                busy = true
                                scope.launch {
                                    runCatching { com.mohdev.faiptv.data.Subtitles.download(ctx, h) }
                                        .onSuccess { f -> onPick(f, h.lang) }.onFailure { err = it.message }
                                    busy = false
                                }
                            }
                        }
                    }
                }
            }
        },
        confirmButton = { TextButton(onClick = onDismiss) { Text(stringResource(R.string.action_close)) } },
    )
}

/**
 * Which request the engine plays and whether its saved point was reached. [check] seeks again (up to 3 times)
 * when the start seek did not land; a stream that cannot seek counts from where it really is.
 */
internal class ResumeGuard {
    var key: String = ""
    var ok: Boolean = true
    var savedPausedAt: Long = -1
    private var want = 0L
    private var tries = 0
    private var since = 0L

    fun arm(r: PlayRequest, now: Long = System.currentTimeMillis()) {
        key = r.key
        want = if (r.kind != Kind.LIVE && r.startAtMs > 5_000) r.startAtMs else 0L
        ok = want == 0L
        tries = 0
        since = now
        savedPausedAt = -1
    }

    /** Returns a position to seek to, or null. */
    fun check(pos: Long, playing: Boolean, now: Long): Long? {
        if (ok) return null
        if (pos >= want - 20_000) { ok = true; return null }
        if (!playing || now - since < 2_500) return null
        if (tries >= 3) { ok = true; return null }
        tries++
        since = now
        return want
    }
}
