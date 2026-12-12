package com.mohdev.faiptv.ui

import android.content.Context
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.material3.Button
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.mohdev.faiptv.R
import com.mohdev.faiptv.core.LicError
import com.mohdev.faiptv.core.License
import kotlinx.coroutines.launch

/** The state of this device's licence as one line (settings row, dialog). */
fun licLabel(ctx: Context): String {
    License.canPlay()
    val s = License.state
    return when {
        !License.enabled || s.st == "off" -> ctx.getString(R.string.lic_st_free)
        s.st == "unknown" || s.st == "needcheck" -> ctx.getString(R.string.lic_st_needcheck)
        s.st == "trial" -> ctx.getString(R.string.lic_st_trial, s.days.toString())
        s.st == "active" -> ctx.getString(R.string.lic_st_active, fmtDay(License.payload?.exp ?: 0))
        s.st == "grace" -> ctx.getString(R.string.lic_st_grace, s.days.toString())
        s.st == "blocked" -> ctx.getString(R.string.lic_st_blocked)
        else -> ctx.getString(R.string.lic_st_expired)
    }
}

fun licError(ctx: Context, e: Throwable): String {
    val err = (e as? LicError)?.error ?: "net"
    return when (err) {
        "code" -> ctx.getString(R.string.lic_err_code)
        "used" -> ctx.getString(R.string.lic_err_used)
        "key" -> ctx.getString(R.string.lic_err_key)
        "wait" -> ctx.getString(R.string.lic_err_wait)
        "sign" -> ctx.getString(R.string.lic_err_sign)
        "limit" -> ctx.getString(R.string.lic_err_limit, (e as LicError).limit.toString())
        else -> ctx.getString(R.string.lic_err_net)
    }
}

/** Buy / renew (or manage the subscription with the key): phone → browser, TV or no browser → QR code dialog. */
fun licBuy(ctx: Context, manage: Boolean = false) {
    val url = License.buyUrl(ctx.resources.configuration.locales[0].language, manage)
    val opened = !UiEnv.isTv && runCatching {
        ctx.startActivity(android.content.Intent(android.content.Intent.ACTION_VIEW, android.net.Uri.parse(url)).addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK))
    }.isSuccess
    if (!opened) { Nav.licUrl = url; Nav.lic = 4 }
}

/** Ask for a longer trial / one more move; the answer comes as a toast. */
fun licRequest(ctx: Context, scope: kotlinx.coroutines.CoroutineScope, kind: String) {
    scope.launch {
        Nav.toast = runCatching { License.request(ctx, kind) }.fold({ ctx.getString(R.string.lic_request_sent) }, { licError(ctx, it) })
    }
}

/** Licence dialogs, shown over every screen (Nav.lic): why playback stopped + what to do, code and key input. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun LicenseDialogs() {
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    when (Nav.lic) {
        1 -> {
            val allowed = License.canPlay()
            val st = License.state.st
            val key = License.payload?.key?.takeIf { st != "off" }
            val msg = if (allowed) licLabel(ctx) + "\n\n" + stringResource(R.string.lic_device) + ": " + License.pubId +
                (key?.let { "\n" + stringResource(R.string.lic_key) + ": " + License.fmtKey(it) } ?: "")
            else stringResource(R.string.lic_blocked_msg, licLabel(ctx), License.pubId)
            FitDialog(
                onDismiss = { Nav.lic = 0 },
                title = stringResource(if (allowed) R.string.set_license else R.string.lic_blocked_title),
                maxWidth = 720.dp,
                buttons = {
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        if (st != "off" && st != "blocked") Button(onClick = { licBuy(ctx) }) { Text(stringResource(R.string.lic_buy)) }
                        if (allowed) OutlinedButton(onClick = { Nav.lic = 2 }) { Text(stringResource(R.string.lic_redeem)) } else Button(onClick = { Nav.lic = 2 }) { Text(stringResource(R.string.lic_redeem)) }
                        if (st == "trial" || st == "expired") OutlinedButton(onClick = { licRequest(ctx, scope, "trial") }) { Text(stringResource(R.string.lic_request)) }
                        if (st == "needcheck" || st == "unknown") OutlinedButton(onClick = {
                            scope.launch { Nav.toast = runCatching { License.check(ctx) }.fold({ licLabel(ctx) }, { licError(ctx, it) }) }
                        }) { Text(stringResource(R.string.lic_check_now)) }
                        OutlinedButton(onClick = { Nav.lic = 3 }) { Text(stringResource(R.string.lic_transfer)) }
                        OutlinedButton(onClick = { Nav.lic = 0 }) { Text(stringResource(R.string.action_close)) }
                    }
                },
            ) {
                Text(msg, fontSize = 16.sp, lineHeight = 23.sp, color = MaterialTheme.colorScheme.onSurface)
            }
        }
        4 -> FitDialog(onDismiss = { Nav.lic = 0 }, title = stringResource(R.string.lic_buy), maxWidth = 720.dp, buttons = {
            OutlinedButton(onClick = { Nav.lic = 0 }) { Text(stringResource(R.string.action_close)) }
        }) {
            androidx.compose.foundation.layout.Row(verticalAlignment = androidx.compose.ui.Alignment.CenterVertically) {
                QrCode(Nav.licUrl, androidx.compose.ui.Modifier.size(200.dp))
                androidx.compose.foundation.layout.Spacer(androidx.compose.ui.Modifier.width(18.dp))
                androidx.compose.foundation.layout.Column(androidx.compose.ui.Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text(License.pubId, fontSize = 20.sp, fontWeight = androidx.compose.ui.text.font.FontWeight.Bold, color = MaterialTheme.colorScheme.primary)
                    Text(stringResource(R.string.lic_buy_hint), fontSize = 15.sp, lineHeight = 21.sp, color = MaterialTheme.colorScheme.onSurface)
                }
            }
        }
        2, 3 -> {
            val code = Nav.lic == 2
            TextInputDialog(stringResource(if (code) R.string.lic_redeem else R.string.lic_transfer), "", onDismiss = { if (Nav.lic == 2 || Nav.lic == 3) Nav.lic = 0 },
                mask = if (code) com.mohdev.faiptv.core.CodeMask.VOUCHER else com.mohdev.faiptv.core.CodeMask.LICKEY) { v ->
                scope.launch {
                    runCatching { if (code) License.redeem(ctx, v) else License.transfer(ctx, v) }
                        .onSuccess { Nav.toast = ctx.getString(R.string.lic_ok) }
                        .onFailure { e -> Nav.toast = licError(ctx, e) }
                }
            }
        }
    }
}
