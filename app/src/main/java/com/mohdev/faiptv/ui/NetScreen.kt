package com.mohdev.faiptv.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.mohdev.faiptv.R
import com.mohdev.faiptv.core.NetCheck
import com.mohdev.faiptv.core.NetMath
import com.mohdev.faiptv.core.Prefs
import com.mohdev.faiptv.data.AccountType
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

private val cOk = Color(0xFF22C55E)
private val cSlow = Color(0xFFF59E0B)
private val cBad = Color(0xFFEF4444)
private val cIdle = Color(0xFF94A3B8)

private fun levelColor(l: String) = when (l) { "ok" -> cOk; "slow" -> cSlow; "bad", "down" -> cBad; else -> cIdle }

@Composable
private fun levelText(l: String) = stringResource(
    when (l) { "ok" -> R.string.net_state_ok; "slow" -> R.string.net_state_slow; "bad" -> R.string.net_state_bad; "down" -> R.string.net_state_down; else -> R.string.net_state_wait }
)

@Composable
private fun verdictText(mbps: Double) = stringResource(
    when (NetMath.verdict(mbps)) { "4k" -> R.string.net_speed_v_4k; "fhd" -> R.string.net_speed_v_fhd; "hd" -> R.string.net_speed_v_hd; "sd" -> R.string.net_speed_v_sd; else -> R.string.net_speed_v_low }
)

@Composable
private fun pingText(s: NetMath.Stats?) =
    if (s == null || s.ok == 0) "—" else stringResource(R.string.net_ping_val, s.avgMs.toString(), s.jitterMs.toString(), s.lossPct.toString())

/** Ping and state of the device network, the internet and every server, plus speed tests. */
@Composable
fun NetScreen() {
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    val accounts = Prefs.data.accounts
    fun recheck() { scope.launch { NetCheck.checkAll(accounts) } }
    LaunchedEffect(Unit) { recheck() }
    val link = NetCheck.link

    LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(2.dp)) {
        item {
            Row(verticalAlignment = Alignment.CenterVertically) {
                IconButton(onClick = { Nav.pop() }, tip = stringResource(R.string.action_close)) { Icon(Icons.AutoMirrored.Filled.ArrowBack, stringResource(R.string.action_close)) }
                Text(stringResource(R.string.net_title), fontSize = 22.sp, fontWeight = FontWeight.Bold)
            }
        }
        // ---------------------------------------------------------------- device + internet
        item { NSection(stringResource(R.string.net_device)) }
        item {
            NCard(onClick = { recheck() }) {
                val type = stringResource(
                    if (!link.connected) R.string.net_type_none else when (link.type) {
                        "wifi" -> R.string.net_type_wifi; "ethernet" -> R.string.net_type_ethernet; "cellular" -> R.string.net_type_cellular; else -> R.string.net_type_other
                    }
                )
                NTitle(stringResource(R.string.net_link), if (link.connected) "ok" else "down", type)
                if (link.ip.isNotBlank()) NLine(stringResource(R.string.net_ip), link.ip)
            }
        }
        item {
            NCard(onClick = { recheck() }) {
                val lvl = if (!link.connected) "down" else if (NetCheck.checking && NetCheck.internet.isEmpty()) "" else NetCheck.internet
                NTitle(stringResource(R.string.net_internet), lvl, levelText(lvl))
                NLine(stringResource(R.string.net_ping), pingText(NetCheck.internetStats))
                if (NetCheck.internetConnectMs > 0) NLine(stringResource(R.string.net_connect), "${NetCheck.internetConnectMs} ms")
                SpeedLine(NetCheck.speeds["internet"])
            }
        }
        item { NButton(stringResource(R.string.net_speed_internet), busy = NetCheck.speeds["internet"]?.running == true) { NetCheck.speedInternet() } }

        // ---------------------------------------------------------------- servers
        item { NSection(stringResource(R.string.net_servers)) }
        accounts.forEach { a ->
            item(key = "srv" + a.id) {
                val sv = NetCheck.servers[a.id]
                NCard(onClick = { scope.launch { runCatching { NetCheck.checkServer(a) } } }) {
                    if (sv?.level == "file") {
                        NTitle(a.name, "", "")
                        NLine(stringResource(R.string.net_state), stringResource(R.string.net_local_file))
                        return@NCard
                    }
                    val lvl = when { sv == null -> ""; sv.level == "ok" && sv.login.isNotEmpty() -> "bad"; else -> sv.level }
                    NTitle(a.name, lvl, levelText(lvl))
                    NLine(stringResource(R.string.net_ping), pingText(sv?.stats))
                    if ((sv?.connectMs ?: 0) > 0) NLine(stringResource(R.string.net_connect), "${sv!!.connectMs} ms")
                    if (a.type == AccountType.XTREAM && sv != null) {
                        NLine(
                            stringResource(R.string.net_api),
                            when { sv.login.isNotEmpty() -> "✗ " + sv.login.removePrefix("status:"); sv.apiMs > 0 -> "✓ ${sv.apiMs} ms"; else -> "✗" },
                        )
                        if (sv.active >= 0) NLine(stringResource(R.string.net_conns), if (sv.max > 0) "${sv.active} / ${sv.max}" else sv.active.toString())
                    }
                    if (sv != null && sv.at > 0) NLine("", stringResource(R.string.net_checked, fmtTime(sv.at)))
                    SpeedLine(NetCheck.speeds[a.id])
                }
            }
            if (NetCheck.servers[a.id]?.level != "file") item(key = "spd" + a.id) {
                NButton(stringResource(R.string.net_speed_server, a.name), hint = stringResource(R.string.net_speed_server_hint), busy = NetCheck.speeds[a.id]?.running == true) {
                    NetCheck.speedServer(ctx, a)
                }
            }
        }
        item {
            Spacer(Modifier.size(10.dp))
            NButton(stringResource(R.string.net_check_again), busy = NetCheck.checking) { recheck() }
        }
    }
}

@Composable
private fun SpeedLine(sp: NetCheck.Speed?) {
    sp ?: return
    when {
        sp.running -> NLine(stringResource(R.string.net_speed), stringResource(R.string.net_speed_running, NetMath.fmt(sp.mbps)))
        sp.error.isNotEmpty() -> NLine(stringResource(R.string.net_speed), stringResource(R.string.net_speed_fail, sp.error), cBad)
        else -> {
            NLine(stringResource(R.string.net_speed), stringResource(R.string.net_speed_val, NetMath.fmt(sp.mbps)) + " · " + verdictText(sp.mbps), levelColor(if (NetMath.verdict(sp.mbps) == "low") "bad" else if (NetMath.verdict(sp.mbps) == "sd") "slow" else "ok"))
            if (sp.live) Text(stringResource(R.string.net_speed_live), fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
    }
}

@Composable
private fun NSection(t: String) = Text(t, color = MaterialTheme.colorScheme.primary, fontWeight = FontWeight.Bold, modifier = Modifier.padding(start = 4.dp, top = 18.dp, bottom = 6.dp))

/** Focusable so the remote can go through the page; OK checks that part again. */
@Composable
private fun NCard(onClick: () -> Unit, content: @Composable () -> Unit) {
    FocusCard(onClick = onClick, modifier = Modifier.widthIn(max = 760.dp).fillMaxWidth().padding(vertical = 3.dp), zoom = 1f) {
        Column(Modifier.padding(14.dp)) { content() }
    }
}

@Composable
private fun NTitle(title: String, level: String, state: String) {
    Row(Modifier.fillMaxWidth().padding(bottom = 4.dp), verticalAlignment = Alignment.CenterVertically) {
        Box(Modifier.size(12.dp).clip(CircleShape).background(levelColor(level)))
        Spacer(Modifier.width(10.dp))
        Text(title, Modifier.weight(1f), fontWeight = FontWeight.Bold, fontSize = 17.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
        if (state.isNotEmpty()) Text(state, color = levelColor(level), fontWeight = FontWeight.Bold, fontSize = 15.sp)
    }
}

@Composable
private fun NLine(label: String, value: String, color: Color = Color.Unspecified) {
    Row(Modifier.fillMaxWidth().padding(vertical = 2.dp)) {
        Text(label, Modifier.weight(1f), fontSize = 14.sp, color = MaterialTheme.colorScheme.onSurfaceVariant, maxLines = 1, overflow = TextOverflow.Ellipsis)
        Box(Modifier.widthIn(max = 460.dp)) {
            Text(value, fontSize = 14.sp, style = tabular, maxLines = 2, color = if (color == Color.Unspecified) MaterialTheme.colorScheme.onSurface else color)
        }
    }
}

@Composable
private fun NButton(label: String, hint: String? = null, busy: Boolean = false, onClick: () -> Unit) {
    FocusCard(onClick = { if (!busy) onClick() }, modifier = Modifier.widthIn(max = 760.dp).fillMaxWidth().padding(vertical = 3.dp)) {
        Column(Modifier.padding(horizontal = 16.dp, vertical = 12.dp)) {
            Text((if (busy) "… " else "▶ ") + label, color = MaterialTheme.colorScheme.primary, fontWeight = FontWeight.Bold)
            if (hint != null) Text(hint, fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
    }
}

/**
 * Immediate notice at the top when the device loses its network, the internet does not answer, or the active
 * server does not answer / refuses the login (not over a playing video, the player shows its own cause).
 * A tap opens the connection check. Never takes the focus of the remote.
 */
@Composable
fun NetBanner() {
    val ctx = LocalContext.current
    var showBack by remember { mutableStateOf(false) }
    val restored = NetCheck.restoredAt
    LaunchedEffect(restored) { if (restored > 0) { showBack = true; delay(4_000); showBack = false } }
    val a = Prefs.active
    val sv = a?.let { NetCheck.servers[it.id] }
    val cause = NetMath.cause(NetCheck.link.connected, NetCheck.internet, sv?.level.orEmpty(), sv?.login.orEmpty())
    val inPlayer = Nav.top is Route.Player || Nav.top is Route.Multi
    val serious = cause == "offline" || cause == "no_internet" || (!inPlayer && (cause == "server_down" || cause == "server_login"))
    val text = when {
        serious -> "⚠  " + NetCheck.causeText(ctx, cause)
        showBack && cause.isEmpty() -> "✓  " + stringResource(R.string.net_back)
        else -> return
    }
    Box(Modifier.fillMaxSize().statusBarsPadding()) {
        Text(
            text, color = Color.White, fontSize = 15.sp, fontWeight = FontWeight.Bold, maxLines = 2,
            modifier = Modifier.align(Alignment.TopCenter).padding(top = 10.dp).widthIn(max = 720.dp)
                .clip(RoundedCornerShape(22.dp)).background(if (serious) Color(0xF0B91C1C) else Color(0xF015803D))
                .pointerInput(serious) { detectTapGestures { if (serious && Nav.top !is Route.NetTest) Nav.push(Route.NetTest) } }
                .padding(horizontal = 20.dp, vertical = 10.dp),
        )
    }
}
