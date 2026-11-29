package com.mohdev.faiptv.ui

import android.os.Build
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.mohdev.faiptv.BuildConfig
import com.mohdev.faiptv.R
import com.mohdev.faiptv.core.Prefs
import com.mohdev.faiptv.data.Kind
import com.mohdev.faiptv.data.Quality
import com.mohdev.faiptv.data.Usage
import kotlinx.coroutines.delay
import java.io.File
import java.util.Locale

private fun hours(ms: Long): String {
    val m = ms / 60_000
    return if (m < 60) "$m min" else String.format(Locale.US, "%d h %02d min", m / 60, m % 60)
}

private fun dirSize(f: File): Long = if (f.isDirectory) (f.listFiles() ?: emptyArray()).sumOf { dirSize(it) } else f.length()

/** Everything the app can count: library, watch hours (per channel, profile, server), data volume, logins, subscription. */
@OptIn(androidx.compose.foundation.layout.ExperimentalLayoutApi::class)
@Composable
fun StatsScreen() {
    val ctx = LocalContext.current
    var tick by remember { mutableIntStateOf(0) }
    LaunchedEffect(Unit) { while (true) { Usage.sample(Prefs.active?.id); delay(5_000); tick++ } }
    val u = remember(tick) { Usage.d }
    var confirmReset by remember { mutableStateOf(false) }
    val storage = remember(tick / 12) { dirSize(ctx.filesDir) + dirSize(ctx.cacheDir) }
    val names = Prefs.profiles.associate { it.id to it.name.ifBlank { ctx.getString(R.string.profile_me) } }
    val totalMs = u.watch.sumOf { it.ms }
    fun pct(ms: Long) = if (totalMs > 0) " · ${ms * 100 / totalMs}%" else ""

    LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(2.dp)) {
        item {
            Row(verticalAlignment = Alignment.CenterVertically) {
                IconButton(onClick = { Nav.pop() }, tip = stringResource(R.string.action_close)) { Icon(Icons.AutoMirrored.Filled.ArrowBack, stringResource(R.string.action_close)) }
                Text(stringResource(R.string.stats_title), fontSize = 22.sp, fontWeight = FontWeight.Bold)
                Spacer(Modifier.weight(1f))
                Text(stringResource(R.string.stats_since, fmtDay(u.since)), fontSize = 13.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
        }
        // ---------------------------------------------------------------- overview tiles
        item {
            androidx.compose.foundation.layout.FlowRow(
                Modifier.padding(vertical = 8.dp), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                Tile(stringResource(R.string.stats_watch_total), hours(totalMs))
                Tile("▼ " + stringResource(R.string.stats_received), fmtSize(u.rx))
                Tile("▲ " + stringResource(R.string.stats_sent), fmtSize(u.tx))
                Tile("Σ " + stringResource(R.string.stats_total), fmtSize(u.rx + u.tx))
                Tile(stringResource(R.string.stats_logins), u.accounts.values.sumOf { it.logins }.toString())
                Tile(stringResource(R.string.stats_app_starts), u.appStarts.toString())
                Tile(stringResource(R.string.stats_plays), u.watch.sumOf { it.plays }.toString())
                Tile(stringResource(R.string.nav_accounts), Prefs.data.accounts.size.toString())
                Tile(stringResource(R.string.stats_profiles), Prefs.profiles.size.toString())
                Tile(stringResource(R.string.stats_storage), fmtSize(storage))
            }
        }
        // ---------------------------------------------------------------- per server / subscription
        item { Section(stringResource(R.string.stats_servers)) }
        Prefs.data.accounts.forEach { a ->
            val au = u.accounts[a.id]
            val w = u.watch.filter { it.account == a.id }
            item(key = "acc" + a.id) {
                Card {
                    Text(a.name, fontWeight = FontWeight.Bold, fontSize = 17.sp)
                    val owner = if (a.owner.isBlank()) stringResource(R.string.acc_shared_on) else names[a.owner] ?: "?"
                    Line(stringResource(R.string.stats_type), "${a.type} · $owner")
                    if (a.status.isNotBlank()) Line(stringResource(R.string.stats_status), a.status)
                    if (a.expires > 0) {
                        val days = ((a.expires - System.currentTimeMillis()) / 86_400_000L).toInt()
                        Line(stringResource(R.string.stats_expires), fmtDay(a.expires) + "  (" + stringResource(R.string.stats_days_left, days) + ")")
                    }
                    if (a.maxConnections > 0) Line(stringResource(R.string.stats_connections), a.maxConnections.toString())
                    if (au != null) {
                        Line(stringResource(R.string.nav_live), "${au.live}  (${au.liveCats} " + stringResource(R.string.stats_groups) + ")")
                        Line(stringResource(R.string.nav_movies), "${au.movies}  (${au.movieCats} " + stringResource(R.string.stats_groups) + ")")
                        Line(stringResource(R.string.nav_series), "${au.series}  (${au.seriesCats} " + stringResource(R.string.stats_groups) + ")")
                        Line(stringResource(R.string.stats_logins), "${au.logins}" + (if (au.loginErrors > 0) "  ·  ✗ ${au.loginErrors}" else "") + (if (au.lastLogin > 0) "  ·  " + fmtDay(au.lastLogin) + " " + fmtTime(au.lastLogin) else ""))
                        Line(stringResource(R.string.stats_refreshes), au.refreshes.toString())
                        Line(stringResource(R.string.stats_data), "▼ ${fmtSize(au.rx)}  ▲ ${fmtSize(au.tx)}  Σ ${fmtSize(au.rx + au.tx)}")
                        // for comparing servers: how reliably and how fast they start
                        val tries = au.starts + au.failures
                        if (tries > 0) {
                            Line(stringResource(R.string.stats_success), "${au.starts * 100 / tries} %  (${au.starts} / $tries)")
                            if (au.starts > 0) Line(stringResource(R.string.stats_start_avg), String.format(Locale.US, "%.1f s", au.startMsSum / au.starts / 1000f))
                        }
                        val broken = com.mohdev.faiptv.data.Broken.count(a.id)
                        if (broken > 0) Line(stringResource(R.string.stats_broken), broken.toString())
                    }
                    val ms = w.sumOf { it.ms }
                    Line(stringResource(R.string.stats_watch_total), hours(ms) + pct(ms))
                    Kind.entries.forEach { k ->
                        val km = w.filter { it.kind == k }.sumOf { it.ms }
                        if (km > 0) Line("   " + kindName(k), hours(km))
                    }
                }
            }
        }
        // ---------------------------------------------------------------- per profile
        item { Section(stringResource(R.string.stats_profiles)) }
        Prefs.profiles.forEach { p ->
            val w = u.watch.filter { it.profile == p.id }
            item(key = "prof" + p.id) {
                Card {
                    Text(names[p.id].orEmpty() + if (p.kids) "  · " + stringResource(R.string.profile_kids) else "", fontWeight = FontWeight.Bold, fontSize = 17.sp)
                    val ms = w.sumOf { it.ms }
                    Line(stringResource(R.string.stats_watch_total), hours(ms) + pct(ms))
                    Line(stringResource(R.string.stats_items), w.size.toString())
                    val pd = Prefs.data.pdata[p.id]
                    if (pd != null) {
                        Line(stringResource(R.string.stats_favs), pd.favLists.sumOf { it.items.size }.toString() + "  (" + pd.favLists.size + " " + stringResource(R.string.stats_lists) + ")")
                        Line(stringResource(R.string.stats_resume), pd.resume.size.toString())
                    }
                    w.sortedByDescending { it.ms }.take(3).forEach { Line("   ★ " + it.name, hours(it.ms)) }
                }
            }
        }
        // ---------------------------------------------------------------- top lists
        Kind.entries.forEach { k ->
            val top = u.watch.filter { it.kind == k }.groupBy { it.account + "|" + it.key }
                .map { (_, l) -> Triple(l.first().name, l.sumOf { it.ms }, l.sumOf { it.plays }) }
                .sortedByDescending { it.second }.take(25)
            if (top.isNotEmpty()) {
                item { Section(stringResource(R.string.stats_top, kindName(k))) }
                item(key = "top$k") {
                    Card {
                        top.forEachIndexed { i, (n, ms, plays) ->
                            Row(Modifier.fillMaxWidth().padding(vertical = 3.dp), verticalAlignment = Alignment.CenterVertically) {
                                Text("${i + 1}.", Modifier.width(34.dp), color = MaterialTheme.colorScheme.primary, style = tabular)
                                Text(n, Modifier.weight(1f), maxLines = 1, overflow = TextOverflow.Ellipsis)
                                Text("${plays}×", Modifier.width(56.dp), color = MaterialTheme.colorScheme.onSurfaceVariant, style = tabular)
                                Text(hours(ms), Modifier.width(110.dp), style = tabular)
                            }
                        }
                    }
                }
            }
        }
        // ---------------------------------------------------------------- device
        item { Section(stringResource(R.string.stats_device)) }
        item {
            Card {
                Line("App", "v${BuildConfig.VERSION_NAME} (${BuildConfig.VERSION_CODE})")
                Line("Android", "${Build.VERSION.RELEASE} (API ${Build.VERSION.SDK_INT})")
                Line(stringResource(R.string.stats_model), "${Build.MANUFACTURER} ${Build.MODEL}")
                val dm = ctx.resources.displayMetrics
                Line(stringResource(R.string.stats_screen), "${dm.widthPixels}×${dm.heightPixels} · ${dm.densityDpi} dpi")
                Line(stringResource(R.string.stats_engine), Prefs.s.engine)
                Line(stringResource(R.string.stats_storage), fmtSize(storage))
                Line(stringResource(R.string.stats_quality_known), Quality.count().toString())
            }
        }
        item {
            Spacer(Modifier.height(10.dp))
            FocusCard(onClick = { confirmReset = true }, modifier = Modifier.widthIn(max = 760.dp).fillMaxWidth()) {
                Text(stringResource(R.string.stats_reset), Modifier.padding(16.dp), color = MaterialTheme.colorScheme.error)
            }
        }
    }
    if (confirmReset) ConfirmDialog(stringResource(R.string.stats_reset) + "?", onDismiss = { confirmReset = false }) { Usage.reset(); tick++ }
}

@Composable
private fun kindName(k: Kind) = stringResource(when (k) { Kind.LIVE -> R.string.nav_live; Kind.MOVIE -> R.string.nav_movies; Kind.SERIES -> R.string.nav_series })

@Composable
private fun Section(t: String) = Text(t, color = MaterialTheme.colorScheme.primary, fontWeight = FontWeight.Bold, modifier = Modifier.padding(start = 4.dp, top = 18.dp, bottom = 6.dp))

@Composable
private fun Tile(label: String, value: String) {
    Column(Modifier.width(170.dp).clip(RoundedCornerShape(12.dp)).background(MaterialTheme.colorScheme.surfaceContainer).padding(12.dp)) {
        Text(value, fontSize = 20.sp, fontWeight = FontWeight.Bold, style = tabular, maxLines = 1)
        Text(label, fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant, maxLines = 2)
    }
}

/** Focusable so the remote can scroll through the whole page. */
@Composable
private fun Card(content: @Composable () -> Unit) {
    FocusCard(onClick = {}, modifier = Modifier.widthIn(max = 760.dp).fillMaxWidth().padding(vertical = 3.dp), zoom = 1f) {
        Column(Modifier.padding(14.dp)) { content() }
    }
}

@Composable
private fun Line(label: String, value: String) {
    Row(Modifier.fillMaxWidth().padding(vertical = 2.dp)) {
        Text(label, Modifier.weight(1f), fontSize = 14.sp, color = MaterialTheme.colorScheme.onSurfaceVariant, maxLines = 1, overflow = TextOverflow.Ellipsis)
        Box(Modifier.widthIn(max = 420.dp)) { Text(value, fontSize = 14.sp, style = tabular, maxLines = 2) }
    }
}
