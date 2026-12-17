package com.mohdev.faiptv.ui

import android.net.Uri
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.ui.graphics.Color
import com.mohdev.faiptv.core.NetCheck
import com.mohdev.faiptv.core.NetMath
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.PaddingValues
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
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.CloudDownload
import androidx.compose.material.icons.filled.Devices
import androidx.compose.material.icons.filled.PhoneAndroid
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.Lock
import androidx.compose.material.icons.filled.Visibility
import androidx.compose.material.icons.filled.VisibilityOff
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.mohdev.faiptv.R
import com.mohdev.faiptv.core.AppLog
import com.mohdev.faiptv.core.Cloud
import com.mohdev.faiptv.core.Sync
import com.mohdev.faiptv.core.LanServer
import com.mohdev.faiptv.core.Prefs
import com.mohdev.faiptv.data.Account
import com.mohdev.faiptv.data.AccountType
import com.mohdev.faiptv.data.Net
import com.mohdev.faiptv.data.Repo
import com.mohdev.faiptv.data.Xtream
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.io.File
import java.util.UUID

@Composable
fun WelcomeScreen() {
    var restore by remember { mutableStateOf(false) }
    var link by remember { mutableStateOf(false) }
    androidx.compose.foundation.layout.BoxWithConstraints(
        Modifier.fillMaxSize().background(Brush.linearGradient(listOf(Brand.Navy, Brand.Navy2))),
        contentAlignment = Alignment.Center,
    ) {
        val wide = maxWidth >= 840.dp
        val main: @Composable () -> Unit = {
            Column(Modifier.widthIn(max = 520.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                Image(painterResource(R.drawable.app_logo), null, Modifier.size(if (wide) 104.dp else 120.dp).clip(RoundedCornerShape(26.dp)))
                Spacer(Modifier.height(18.dp))
                Text(stringResource(R.string.acc_welcome), fontSize = 26.sp, fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.onBackground, textAlign = TextAlign.Center)
                Spacer(Modifier.height(8.dp))
                Text(stringResource(R.string.acc_welcome_sub), color = MaterialTheme.colorScheme.onSurfaceVariant, textAlign = TextAlign.Center)
                Spacer(Modifier.height(24.dp))
                AddButtons()
                Spacer(Modifier.height(10.dp))
                if (Cloud.available) OutlinedButton(onClick = { link = true }, Modifier.widthIn(max = 380.dp).fillMaxWidth().height(52.dp)) {
                    Icon(Icons.Default.Devices, null); Spacer(Modifier.width(8.dp)); Text(stringResource(R.string.link_title), maxLines = 2, textAlign = TextAlign.Center)
                }
                TextButton(onClick = { restore = true }) {
                    Icon(Icons.Default.CloudDownload, null); Spacer(Modifier.width(8.dp)); Text(stringResource(R.string.restore_title) + " (GitHub)")
                }
                if (Prefs.profiles.size > 1) TextButton(onClick = { Nav.pickProfile = true }) { Text(stringResource(R.string.profile_switch)) }
                Text(stringResource(R.string.acc_privacy_note), fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant, textAlign = TextAlign.Center, modifier = Modifier.padding(top = 8.dp))
            }
        }
        if (wide) {
            Row(
                Modifier.systemBarsPadding().verticalScroll(rememberScrollState()).padding(horizontal = 40.dp, vertical = 24.dp),
                verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(48.dp),
            ) {
                main()
                PhoneSetupCard(Modifier.widthIn(max = 380.dp))
            }
        } else {
            Column(
                Modifier.widthIn(max = 520.dp).systemBarsPadding().verticalScroll(rememberScrollState()).padding(24.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
            ) {
                main()
                Spacer(Modifier.height(24.dp))
                PhoneSetupCard(Modifier.fillMaxWidth())
            }
        }
    }
    if (restore) RestoreDialog { restore = false }
    if (link) LinkDeviceDialog { link = false }
}

/**
 * "Set up from your phone": QR → the phone page → typed there, encrypted there, arrives here through the app's
 * server (any internet, not only the same Wi-Fi). Without the server the home-network page is offered instead.
 */
@Composable
fun PhoneSetupCard(modifier: Modifier = Modifier) {
    if (!Cloud.available) { PhoneInputHint(); return }
    val scope = rememberCoroutineScope()
    val lang = com.mohdev.faiptv.core.Locales.current().ifBlank { java.util.Locale.getDefault().language }
    var ses by remember { mutableStateOf(Cloud.phoneSession(lang)) }
    var got by remember { mutableStateOf(false) }
    val gotText = stringResource(R.string.setup_phone_got)
    LaunchedEffect(ses) {
        val o = Cloud.wait(ses.id, ses.key, System.currentTimeMillis() + 15 * 60_000L)
        if (o != null) { got = true; Nav.toast = "✓ $gotText"; fromPhone(o, scope) }
        ses = Cloud.phoneSession(lang)   // ready for the next one (also when the time is up)
    }
    Column(
        modifier.clip(RoundedCornerShape(18.dp)).background(MaterialTheme.colorScheme.surfaceContainer).padding(20.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Icon(Icons.Default.PhoneAndroid, null, tint = MaterialTheme.colorScheme.primary)
            Spacer(Modifier.width(8.dp))
            Text(stringResource(R.string.setup_phone_title), fontWeight = FontWeight.Bold, fontSize = 18.sp, color = MaterialTheme.colorScheme.onSurface)
        }
        QrCode(ses.url, Modifier.padding(top = 14.dp).size(230.dp))
        Text(stringResource(R.string.setup_phone_hint), fontSize = 13.sp, lineHeight = 18.sp, textAlign = TextAlign.Center, color = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.padding(top = 12.dp))
        if (got) Text("✓ $gotText", color = MaterialTheme.colorScheme.primary, fontWeight = FontWeight.Bold, modifier = Modifier.padding(top = 8.dp))
    }
}

/** What the phone page sent: {t: "xtream" | "m3u" | "sync", …} */
private fun fromPhone(o: org.json.JSONObject, scope: kotlinx.coroutines.CoroutineScope) {
    fun f(k: String) = o.optString(k).trim()
    when (o.optString("t")) {
        "xtream" -> Nav.guarded(Prefs.serversLocked) { Nav.push(Route.AccountEdit(null, AccountType.XTREAM, Account(UUID.randomUUID().toString(), f("name"), AccountType.XTREAM, server = f("server"), username = f("user"), password = o.optString("pass")))) }
        "m3u" -> Nav.guarded(Prefs.serversLocked) { Nav.push(Route.AccountEdit(null, AccountType.M3U, Account(UUID.randomUUID().toString(), f("name"), AccountType.M3U, m3uUrl = f("url"), epgUrl = f("epg")))) }
        "sync" -> scope.launch { linkWith(f("code")) }
    }
}

/** Takes a sync code; everything of the other devices comes over (the welcome screen moves on by itself). */
private suspend fun linkWith(code: String) {
    Nav.toast = "…"
    val e = Sync.link(code)
    Nav.toast = if (e == null) "✓ ${Prefs.accounts.size} · ${Prefs.profiles.size}" else e
}

/** New device: shows a short code that the other device enters (Settings → Sync → Link a new device). */
@Composable
fun LinkDeviceDialog(onDismiss: () -> Unit) {
    val scope = rememberCoroutineScope()
    var code by remember { mutableStateOf(Cloud.newLinkCode()) }
    var expired by remember { mutableStateOf(false) }
    var typing by remember { mutableStateOf(false) }
    var busy by remember { mutableStateOf(false) }
    var err by remember { mutableStateOf<String?>(null) }
    val ctx = LocalContext.current
    fun take(c: String) {
        busy = true; err = null
        scope.launch {
            val e = Sync.link(c)
            busy = false
            if (e == null) { Nav.toast = ctx.getString(R.string.link_done, Prefs.accounts.size, Prefs.profiles.size); onDismiss() } else err = e
        }
    }
    LaunchedEffect(code, typing) {
        if (typing) return@LaunchedEffect
        val ids = Cloud.linkIds(code)
        val o = Cloud.wait(ids.id, ids.key, System.currentTimeMillis() + 15 * 60_000L, everyMs = 2000)
        if (o == null) { expired = true; code = Cloud.newLinkCode(); return@LaunchedEffect }
        o.optString("code").takeIf { it.isNotBlank() }?.let { take(it) }
    }
    if (typing) {
        TextInputDialog(stringResource(R.string.sync_code), "", onDismiss = { typing = false }, mask = com.mohdev.faiptv.core.CodeMask.SYNC) { v -> if (v.isNotBlank()) take(v) }
        return
    }
    FitDialog(
        onDismiss = { if (!busy) onDismiss() }, title = stringResource(R.string.link_title), maxWidth = 640.dp,
        buttons = {
            TextButton(onClick = { typing = true }, enabled = !busy) { Text(stringResource(R.string.link_enter_code)) }
            TextButton(onClick = onDismiss, enabled = !busy) { Text(stringResource(R.string.action_cancel)) }
        },
    ) {
        Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(12.dp), modifier = Modifier.fillMaxWidth()) {
            Text(stringResource(R.string.link_show_hint), fontSize = 14.sp, lineHeight = 20.sp, color = MaterialTheme.colorScheme.onSurface)
            Text(code, fontSize = 44.sp, fontWeight = FontWeight.Bold, letterSpacing = 4.sp, color = MaterialTheme.colorScheme.primary, style = tabular)
            if (busy) CircularProgressIndicator(Modifier.size(28.dp))
            else Text(stringResource(if (expired) R.string.link_expired else R.string.link_waiting), fontSize = 13.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
            err?.let { Text(it, color = MaterialTheme.colorScheme.error, fontSize = 13.sp) }
        }
    }
}

@Composable
private fun AddButtons() {
    Column(verticalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.widthIn(max = 380.dp).fillMaxWidth()) {
        Button(onClick = { Nav.guarded(Prefs.serversLocked) { Nav.push(Route.AccountEdit(null, AccountType.XTREAM)) } }, Modifier.fillMaxWidth().height(52.dp)) {
            Icon(Icons.Default.Add, null); Spacer(Modifier.width(8.dp)); Text(stringResource(R.string.acc_add_xtream))
        }
        OutlinedButton(onClick = { Nav.guarded(Prefs.serversLocked) { Nav.push(Route.AccountEdit(null, AccountType.M3U)) } }, Modifier.fillMaxWidth().height(52.dp)) {
            Icon(Icons.Default.Add, null); Spacer(Modifier.width(8.dp)); Text(stringResource(R.string.acc_add_m3u))
        }
    }
}

@Composable
private fun PhoneInputHint() {
    Column(
        Modifier.clip(RoundedCornerShape(14.dp)).background(MaterialTheme.colorScheme.surfaceContainer).padding(16.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Text(stringResource(R.string.acc_from_phone), fontWeight = FontWeight.Bold)
        if (Prefs.s.lanServer && LanServer.url.isNotBlank()) {
            Text(stringResource(R.string.acc_from_phone_sub), fontSize = 13.sp, textAlign = TextAlign.Center)
            QrCode(LanServer.url, Modifier.padding(top = 10.dp).size(170.dp))
            Text(LanServer.url, color = MaterialTheme.colorScheme.primary, fontWeight = FontWeight.Bold, textAlign = TextAlign.Center, fontSize = 12.sp, modifier = Modifier.padding(top = 6.dp))
        } else {
            TextButton(onClick = { Prefs.update { it.copy(lanServer = true) } }) { Text(stringResource(R.string.acc_from_phone_enable)) }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun AccountsScreen() {
    val scope = rememberCoroutineScope()
    var confirmDelete by remember { mutableStateOf<Account?>(null) }
    LaunchedEffect(Unit) {
        val now = System.currentTimeMillis()
        val stale = Prefs.accounts.filter { now - (NetCheck.servers[it.id]?.at ?: 0) > 5 * 60_000L }
        if (stale.isNotEmpty() && !NetCheck.checking) launch(Dispatchers.IO) { stale.forEach { a -> launch { runCatching { NetCheck.checkServer(a, 3) } } } }
    }
    LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        item { Text(stringResource(R.string.nav_accounts), fontSize = 22.sp, fontWeight = FontWeight.Bold) }
        item {
            // refresh: every server's state (reachable, account, connections, expiry) and the selected server's list
            OutlinedButton(
                onClick = { scope.launch { refreshAll() } },
                enabled = !NetCheck.checking && !Repo.loading,
                modifier = Modifier.fillMaxWidth(),
            ) {
                if (NetCheck.checking || Repo.loading) CircularProgressIndicator(Modifier.size(18.dp), strokeWidth = 2.dp)
                else Icon(Icons.Default.Refresh, null)
                Spacer(Modifier.width(8.dp))
                Text(stringResource(R.string.srv_refresh))
            }
        }
        items(Prefs.accounts, key = { it.id }) { a ->
            ServerCard(a, Prefs.active?.id == a.id, scope, onDelete = { confirmDelete = a })
        }
        if (Prefs.serversLocked) item {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Icon(Icons.Default.Lock, null, tint = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.size(18.dp))
                Spacer(Modifier.width(8.dp))
                Text(stringResource(R.string.srv_locked), fontSize = 13.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
        }
        item { Spacer(Modifier.height(8.dp)); AddButtons() }
        item { PhoneInputHint() }
    }
    confirmDelete?.let { a ->
        ConfirmDialog(stringResource(R.string.acc_delete_confirm, a.name), onDismiss = { confirmDelete = null }) {
            Prefs.deleteAccount(a.id)
            File(Repo.playlistDir(), "${a.id}.m3u").delete()
            if (Repo.lib?.raw?.accountId == a.id) Repo.clear()
        }
    }
}

/** Every server's state, then the selected server's list again. */
private suspend fun refreshAll() {
    runCatching { NetCheck.checkAll(Prefs.accounts) }
    Prefs.active?.let { a -> runCatching { Repo.refresh(a) } }
}

/** Short text for months and days left until [exp] ("" when no expiry). Western digits always. */
@Composable
private fun leftText(exp: Long): String {
    if (exp <= 0) return stringResource(R.string.acc_unlimited)
    val l = NetMath.left(System.currentTimeMillis(), exp) ?: return stringResource(R.string.srv_expired_on, fmtDay(exp))
    val left = when {
        l[0] > 0 -> stringResource(R.string.srv_left_md, l[0].toString(), l[1].toString())
        l[1] > 0 -> stringResource(R.string.srv_left_d, l[1].toString())
        else -> stringResource(R.string.srv_left_today)
    }
    return stringResource(R.string.acc_expires, fmtDay(exp)) + "  •  " + left
}

private val cOnline = Color(0xFF22C55E)
private val cSlow = Color(0xFFF59E0B)
private val cOffline = Color(0xFFEF4444)
private val cIdle = Color(0xFF94A3B8)

/**
 * One server, always with everything known about it: reachable and ping, account state, connections, expiry
 * (date, months and days left), list sizes and their last update. The selected one: bold, coloured and framed.
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun ServerCard(a: Account, active: Boolean, scope: kotlinx.coroutines.CoroutineScope, onDelete: () -> Unit) {
    val cs = MaterialTheme.colorScheme
    val shape = RoundedCornerShape(14.dp)
    val sv = NetCheck.servers[a.id]
    val xtream = a.type == AccountType.XTREAM
    val muted = cs.onSurfaceVariant
    // Plain container: the buttons inside must be reachable with the remote and by touch.
    Column(
        Modifier.fillMaxWidth().clip(shape)
            .background(if (active) cs.primaryContainer else cs.surfaceContainer)
            .then(if (active) Modifier.border(3.dp, cs.primary, shape) else Modifier),
    ) {
        Column(Modifier.padding(16.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                if (active) { Icon(Icons.Default.CheckCircle, null, tint = cs.primary); Spacer(Modifier.width(8.dp)) }
                Text(
                    a.name, fontWeight = if (active) FontWeight.ExtraBold else FontWeight.Bold, fontSize = if (active) 19.sp else 17.sp,
                    color = if (active) cs.primary else cs.onSurface, modifier = Modifier.weight(1f),
                )
                if (active) Text(
                    stringResource(R.string.srv_selected), color = cs.onPrimary, fontWeight = FontWeight.Bold, fontSize = 12.sp,
                    modifier = Modifier.clip(RoundedCornerShape(8.dp)).background(cs.primary).padding(horizontal = 8.dp, vertical = 3.dp),
                )
                Spacer(Modifier.width(8.dp))
                Text(if (xtream) "Xtream" else "M3U", color = muted, fontSize = 12.sp)
            }
            // address and the kind of connection
            val addr = when {
                xtream -> a.server.substringAfter("://").trimEnd('/') + "  •  " + (if (a.server.startsWith("https", true)) "HTTPS" else "HTTP")
                a.m3uUrl.startsWith("file:") -> stringResource(R.string.acc_add_file)
                else -> a.m3uUrl.substringAfter("://").substringBefore("?").take(60)
            }
            Text(addr, fontSize = 13.sp, color = muted, modifier = Modifier.padding(top = 4.dp))

            // reachable + ping, account state, connections
            val (dot, state) = when {
                sv == null -> cIdle to stringResource(if (NetCheck.checking) R.string.srv_checking else R.string.srv_unchecked)
                sv.level == "file" -> cIdle to stringResource(R.string.net_local_file)
                sv.level == "down" -> cOffline to stringResource(R.string.srv_offline)
                else -> (if (sv.level == "ok") cOnline else cSlow) to (stringResource(R.string.srv_online) + (sv.stats?.let { if (it.ok > 0) " · ${it.avgMs} ms" else "" } ?: ""))
            }
            val parts = buildList {
                add(state)
                if (xtream && sv != null && sv.level != "file") {
                    when {
                        sv.login.isEmpty() && sv.apiMs > 0 -> add(stringResource(R.string.srv_ok))
                        sv.login == "auth" -> add(stringResource(R.string.acc_err_auth))
                        sv.login.equals("status:Expired", true) -> add(stringResource(R.string.srv_st_expired))
                        sv.login.startsWith("status:") -> add(stringResource(R.string.srv_st_blocked, sv.login.removePrefix("status:")))
                        sv.login.isNotEmpty() -> add(stringResource(R.string.srv_st_error, sv.login))
                    }
                    val max = if (sv.max > 0) sv.max else a.maxConnections
                    if (sv.active >= 0 && max > 0) add(stringResource(R.string.srv_conns, sv.active.toString(), max.toString()))
                    else if (max > 0) add(stringResource(R.string.acc_connections, max))
                } else if (xtream && a.maxConnections > 0) add(stringResource(R.string.acc_connections, a.maxConnections))
            }
            Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.padding(top = 6.dp)) {
                Box(Modifier.size(10.dp).clip(RoundedCornerShape(5.dp)).background(dot))
                Spacer(Modifier.width(8.dp))
                Text(parts.joinToString("  •  "), fontSize = 13.sp, color = cs.onSurface)
            }

            // expiry: date, months and days left; trial and since when
            val exp = sv?.expires?.takeIf { it > 0 } ?: a.expires
            // "no expiry" only when the server said so (a login that worked), not when it never answered
            if (xtream && (exp > 0 || (sv != null && sv.login.isEmpty() && sv.apiMs > 0))) {
                val extra = buildList {
                    if (sv?.trial == true) add(stringResource(R.string.srv_trial))
                    sv?.created?.takeIf { it > 0 }?.let { add(stringResource(R.string.srv_since, fmtDay(it))) }
                }
                val over = exp > 0 && exp <= System.currentTimeMillis()
                Text(
                    (listOf(leftText(exp)) + extra).joinToString("  •  "), fontSize = 13.sp,
                    color = if (over) cOffline else cs.onSurface, fontWeight = if (over) FontWeight.Bold else FontWeight.Normal,
                    modifier = Modifier.padding(top = 4.dp),
                )
            }

            // list sizes and their last update (this device)
            val u = com.mohdev.faiptv.data.Usage.d.accounts[a.id]
            val lib = Repo.lib?.raw?.takeIf { it.accountId == a.id }
            val counts = when {
                lib != null -> stringResource(R.string.acc_counts, fmtCount(lib.live.size), fmtCount(lib.movies.size), fmtCount(lib.series.size)) +
                    "  •  " + stringResource(R.string.srv_updated, fmtDay(lib.loadedAt) + " " + fmtTime(lib.loadedAt))
                u != null && u.countedAt > 0 -> stringResource(R.string.acc_counts, fmtCount(u.live), fmtCount(u.movies), fmtCount(u.series)) +
                    "  •  " + stringResource(R.string.srv_updated, fmtDay(u.countedAt) + " " + fmtTime(u.countedAt))
                else -> stringResource(R.string.srv_not_loaded)
            }
            Text(counts, fontSize = 12.sp, color = muted, modifier = Modifier.padding(top = 4.dp))

            FlowRow(Modifier.padding(top = 10.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                if (!active) OutlinedButton(onClick = { Prefs.update { it.copy(activeAccount = a.id) } }) { Text(stringResource(R.string.acc_use)) }
                else OutlinedButton(onClick = { scope.launch { runCatching { NetCheck.checkServer(a) }; Repo.refresh(a) } }, enabled = !Repo.loading) {
                    if (Repo.loading) CircularProgressIndicator(Modifier.size(16.dp), strokeWidth = 2.dp) else Text(stringResource(R.string.refresh))
                }
                OutlinedButton(onClick = { Nav.guarded(Prefs.serversLocked) { Nav.push(Route.AccountEdit(a, a.type)) } }) { Text(stringResource(R.string.action_edit)) }
                OutlinedButton(onClick = { Nav.guarded(Prefs.serversLocked) { onDelete() } }) { Text(stringResource(R.string.action_delete)) }
            }
        }
    }
}

/** 12345 → "12,345" with Western digits. */
private fun fmtCount(n: Int): String = String.format(java.util.Locale.US, "%,d", n)

@Composable
fun AccountEditScreen(existing: Account?, type0: AccountType, prefill: Account? = null) {
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    val src = existing ?: prefill
    var type by rememberSaveable { mutableStateOf(type0) }
    var name by rememberSaveable { mutableStateOf(src?.name ?: "") }
    var server by rememberSaveable { mutableStateOf(src?.server ?: "") }
    var user by rememberSaveable { mutableStateOf(src?.username ?: "") }
    var pass by rememberSaveable { mutableStateOf(src?.password ?: "") }
    var url by rememberSaveable { mutableStateOf(src?.m3uUrl?.takeUnless { it.startsWith("file:") } ?: "") }
    var file by rememberSaveable { mutableStateOf(src?.m3uUrl?.takeIf { it.startsWith("file:") } ?: "") }
    var epg by rememberSaveable { mutableStateOf(src?.epgUrl ?: "") }
    var ua by rememberSaveable { mutableStateOf(src?.userAgent ?: "") }
    var showPass by remember { mutableStateOf(false) }
    var shared by rememberSaveable { mutableStateOf(existing != null && existing.owner.isBlank()) }
    var busy by remember { mutableStateOf(false) }
    var testing by remember { mutableStateOf(false) }
    var testResult by remember { mutableStateOf<List<Triple<String, String, Boolean>>>(emptyList()) }
    var error by remember { mutableStateOf<String?>(null) }
    val id = remember { existing?.id ?: UUID.randomUUID().toString() }

    val picker = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { uri: Uri? ->
        if (uri == null) return@rememberLauncherForActivityResult
        scope.launch {
            busy = true
            runCatching {
                withContext(Dispatchers.IO) {
                    ctx.contentResolver.openInputStream(uri)!!.use { ins -> File(Repo.playlistDir(), "$id.m3u").outputStream().use { ins.copyTo(it) } }
                }
                file = "file:$id.m3u"
                if (name.isBlank()) name = uri.lastPathSegment?.substringAfterLast('/')?.substringBeforeLast('.') ?: "M3U"
            }.onFailure { error = it.message; AppLog.e("acc", "file import failed", it) }
            busy = false
        }
    }

    val errAuth = stringResource(R.string.acc_err_auth)
    val errNet = stringResource(R.string.acc_err_net)
    val errFormat = stringResource(R.string.acc_err_format)
    val errEmpty = stringResource(R.string.acc_err_empty)
    val errStatus = stringResource(R.string.acc_err_status, "%s")
    val detected = stringResource(R.string.acc_detected)
    val errDns = stringResource(R.string.acc_err_dns)

    fun save() {
        error = null
        // An M3U link that is really an Xtream "get.php" link becomes an Xtream account (EPG, catch-up, VOD info).
        if (type == AccountType.M3U && file.isBlank()) {
            Xtream.fromM3uLink(url)?.let { c ->
                type = AccountType.XTREAM; server = c.server; user = c.user; pass = c.pass
                Nav.toast = detected
            }
        }
        val acc = Account(
            id = id,
            name = name.ifBlank { if (type == AccountType.XTREAM) server.substringAfter("://").substringBefore(":").substringBefore("/") else "M3U" },
            type = type,
            server = if (type == AccountType.XTREAM) Xtream.normalizeServer(server) else "",
            username = user.trim(), password = pass.trim(),
            m3uUrl = if (type == AccountType.M3U) file.ifBlank { url.trim() } else "",
            epgUrl = epg.trim(), userAgent = ua.trim(),
            owner = if (shared) "" else existing?.owner?.ifBlank { null } ?: Prefs.profileId,
        )
        if (type == AccountType.XTREAM && (acc.server.isBlank() || acc.username.isBlank())) return
        if (type == AccountType.M3U && acc.m3uUrl.isBlank()) return
        busy = true
        scope.launch {
            try {
                val final = if (type == AccountType.XTREAM) Xtream.login(acc) else acc
                Prefs.saveAccount(final)
                Prefs.update { it.copy(activeAccount = final.id) }
                Repo.clear()
                val r = Repo.refresh(final)
                if (r.isFailure) throw r.exceptionOrNull()!!
                val l = Repo.lib?.raw
                if (l == null || (l.live.isEmpty() && l.movies.isEmpty() && l.series.isEmpty())) { error = errEmpty; return@launch }
                Nav.go(Tab.HOME)
            } catch (e: Xtream.LoginError) {
                error = when {
                    e.reason == "auth" -> errAuth
                    e.reason.startsWith("status:") -> errStatus.replace("%s", e.reason.removePrefix("status:"))
                    e.reason == "format" -> errFormat
                    else -> "$errNet (${e.reason})"
                }
            } catch (e: Net.HttpError) {
                error = "$errNet (HTTP ${e.code})"
            } catch (e: java.net.UnknownHostException) {
                AppLog.e("acc", "host not found", e)
                error = errDns
            } catch (e: Exception) {
                AppLog.e("acc", "save failed", e)
                error = "$errNet (${e.javaClass.simpleName})"
            } finally {
                busy = false
            }
        }
    }

    // typed on the phone: sign in right away (once)
    var auto by rememberSaveable { mutableStateOf(prefill != null) }
    LaunchedEffect(Unit) { if (auto) { auto = false; save() } }

    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            IconButton(onClick = { Nav.pop() }, tip = stringResource(R.string.action_back)) { Icon(Icons.AutoMirrored.Filled.ArrowBack, stringResource(R.string.action_back)) }
            Text(
                stringResource(if (type == AccountType.XTREAM) R.string.acc_add_xtream else R.string.acc_add_m3u),
                fontSize = 22.sp, fontWeight = FontWeight.Bold,
            )
        }
        Column(Modifier.widthIn(max = 640.dp).fillMaxWidth().padding(top = 12.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Chip("Xtream Codes", type == AccountType.XTREAM, { type = AccountType.XTREAM })
                Chip("M3U / M3U8", type == AccountType.M3U, { type = AccountType.M3U })
            }
            Field(name, { name = it }, stringResource(R.string.acc_name))
            if (type == AccountType.XTREAM) {
                Field(server, { server = it }, stringResource(R.string.acc_server), "http://example.com:8080", KeyboardType.Uri)
                Field(user, { user = it }, stringResource(R.string.acc_user))
                QrTextField(
                    value = pass, onValueChange = { pass = it }, label = { Text(stringResource(R.string.acc_pass)) }, singleLine = true,
                    visualTransformation = if (showPass) VisualTransformation.None else PasswordVisualTransformation(),
                    trailingIcon = { IconButton(onClick = { showPass = !showPass }, tip = stringResource(R.string.action_show_pass)) { Icon(if (showPass) Icons.Default.VisibilityOff else Icons.Default.Visibility, null) } },
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password),
                    modifier = Modifier.fillMaxWidth(),
                )
            } else {
                if (file.isBlank()) Field(url, { url = it }, stringResource(R.string.acc_m3u_url), "http://…/get.php?username=…", KeyboardType.Uri)
                Row(verticalAlignment = Alignment.CenterVertically) {
                    OutlinedButton(onClick = { picker.launch(arrayOf("*/*")) }) { Text(stringResource(R.string.acc_add_file)) }
                    if (file.isNotBlank()) {
                        Spacer(Modifier.width(10.dp))
                        Text("✓ " + file.removePrefix("file:"), color = MaterialTheme.colorScheme.primary, modifier = Modifier.weight(1f))
                        TextButton(onClick = { file = "" }) { Text(stringResource(R.string.action_delete)) }
                    }
                }
                Field(epg, { epg = it }, stringResource(R.string.acc_epg_url), "http://…/epg.xml.gz", KeyboardType.Uri)
            }
            Field(ua, { ua = it }, stringResource(R.string.acc_ua), Net.defaultUserAgent)
            if (Prefs.profiles.size > 1) FocusCard(onClick = { shared = !shared }, modifier = Modifier.fillMaxWidth(), zoom = 1f) {
                Row(Modifier.padding(12.dp), verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) {
                        Text(stringResource(R.string.acc_shared))
                        Text(stringResource(if (shared) R.string.acc_shared_on else R.string.acc_shared_off, Prefs.profile.name.ifBlank { "1" }), fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                    androidx.compose.material3.Switch(shared, null)
                }
            }
            error?.let { Text(it, color = MaterialTheme.colorScheme.error) }
            Button(onClick = ::save, enabled = !busy, modifier = Modifier.fillMaxWidth().height(52.dp)) {
                if (busy) CircularProgressIndicator(Modifier.size(22.dp), strokeWidth = 2.dp, color = MaterialTheme.colorScheme.onPrimary)
                else Text(stringResource(R.string.acc_login))
            }
            OutlinedButton(onClick = {
                val target = if (type == AccountType.XTREAM) Xtream.normalizeServer(server) else url.trim()
                if (target.isBlank()) return@OutlinedButton
                testing = true; testResult = emptyList()
                scope.launch {
                    testResult = withContext(Dispatchers.IO) { connectionTest(target, user.trim(), pass.trim(), type, ua.trim()) }
                    testing = false
                }
            }, enabled = !testing, modifier = Modifier.fillMaxWidth()) {
                if (testing) CircularProgressIndicator(Modifier.size(18.dp), strokeWidth = 2.dp) else Text(stringResource(R.string.acc_test))
            }
            testResult.forEach { (label, value, ok) ->
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text(if (ok) "✓" else "✗", color = if (ok) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.error, modifier = Modifier.width(22.dp))
                    Text("$label: ", fontWeight = FontWeight.Bold, fontSize = 13.sp)
                    Text(value, fontSize = 13.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
            }
            Text(stringResource(R.string.acc_privacy_note), fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
            if (Sync.cloudOn) Text(stringResource(R.string.acc_synced_note), fontSize = 13.sp, fontWeight = FontWeight.SemiBold, color = MaterialTheme.colorScheme.primary)
            PhoneInputHint()
        }
    }
}

@Composable
private fun Field(value: String, onChange: (String) -> Unit, label: String, placeholder: String = "", kb: KeyboardType = KeyboardType.Text) {
    QrTextField(
        value = value, onValueChange = onChange, label = { Text(label) }, singleLine = true,
        placeholder = if (placeholder.isNotBlank()) ({ Text(placeholder, maxLines = 1) }) else null,
        keyboardOptions = KeyboardOptions(keyboardType = kb),
        modifier = Modifier.fillMaxWidth(),
    )
}


/** Step by step: which DNS knows the server, and does the server answer (HTTP + Xtream login). */
private fun connectionTest(target: String, user: String, pass: String, type: AccountType, ua: String): List<Triple<String, String, Boolean>> {
    val out = ArrayList<Triple<String, String, Boolean>>()
    val host = runCatching { java.net.URI(if (target.contains("://")) target else "http://$target").host }.getOrNull()
    if (host.isNullOrBlank()) return listOf(Triple("URL", target, false))
    com.mohdev.faiptv.data.SmartDns.probe(host).forEach { out += Triple(it.name, it.result, it.ok) }
    val url = if (type == AccountType.XTREAM)
        "$target/player_api.php?username=${java.net.URLEncoder.encode(user, "UTF-8")}&password=${java.net.URLEncoder.encode(pass, "UTF-8")}"
    else target
    out += try {
        val t0 = System.currentTimeMillis()
        Net.open(url, ua).use { r ->
            val body = r.body!!.source().let { src -> src.request(2048); src.buffer.snapshot().utf8().take(120) }
            val ms = System.currentTimeMillis() - t0
            val auth = if (type == AccountType.XTREAM) (if (body.contains("\"auth\":1") || body.contains("\"auth\":\"1\"")) " · login OK" else " · login ?") else ""
            Triple("HTTP", "${r.code} · $ms ms$auth", true)
        }
    } catch (e: Net.HttpError) {
        Triple("HTTP", "HTTP ${e.code}", false)
    } catch (e: Exception) {
        Triple("HTTP", e.javaClass.simpleName + (e.message?.let { ": " + it.take(80) } ?: ""), false)
    }
    return out
}
