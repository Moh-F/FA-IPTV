package com.mohdev.faiptv.ui

import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.QrCode2
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.focus.FocusDirection
import androidx.compose.ui.input.key.Key
import androidx.compose.ui.input.key.KeyEventType
import androidx.compose.ui.input.key.key
import androidx.compose.ui.input.key.onPreviewKeyEvent
import androidx.compose.ui.input.key.type
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.text.input.ImeAction
import com.mohdev.faiptv.R
import com.mohdev.faiptv.core.RemoteInput

/**
 * Text field with a QR button next to it: scan with the phone, type there, the text lands here.
 * Same parameters as OutlinedTextField (the ones the app uses).
 */
@Composable
fun QrTextField(
    value: String,
    onValueChange: (String) -> Unit,
    modifier: Modifier = Modifier,
    label: (@Composable () -> Unit)? = null,
    placeholder: (@Composable () -> Unit)? = null,
    leadingIcon: (@Composable () -> Unit)? = null,
    trailingIcon: (@Composable () -> Unit)? = null,
    isError: Boolean = false,
    visualTransformation: VisualTransformation = VisualTransformation.None,
    keyboardOptions: KeyboardOptions = KeyboardOptions.Default,
    keyboardActions: KeyboardActions = KeyboardActions.Default,
    singleLine: Boolean = false,
    title: String = "",
    textStyle: androidx.compose.ui.text.TextStyle? = null,
) {
    var qr by remember { mutableStateOf(false) }
    val change by rememberUpdatedState(onValueChange)
    val fm = LocalFocusManager.current
    // TV remote: up/down leave the field (to Save / Cancel); "Done" on the keyboard goes to the next control
    val dpad = Modifier.onPreviewKeyEvent { e ->
        if (e.type != KeyEventType.KeyDown) return@onPreviewKeyEvent false
        when (e.key) {
            Key.DirectionDown -> fm.moveFocus(FocusDirection.Down)
            Key.DirectionUp -> fm.moveFocus(FocusDirection.Up)
            else -> false
        }
    }
    val actions = if (keyboardActions == KeyboardActions.Default)
        KeyboardActions(onDone = { if (!fm.moveFocus(FocusDirection.Down)) fm.moveFocus(FocusDirection.Next) }, onNext = { fm.moveFocus(FocusDirection.Down) })
    else keyboardActions
    val kb = if (singleLine && keyboardOptions.imeAction == ImeAction.Default) keyboardOptions.copy(imeAction = ImeAction.Done) else keyboardOptions
    Row(modifier, verticalAlignment = Alignment.CenterVertically) {
        OutlinedTextField(
            value, onValueChange, Modifier.weight(1f).then(if (singleLine) dpad else Modifier),
            label = label, placeholder = placeholder, leadingIcon = leadingIcon, trailingIcon = trailingIcon, isError = isError,
            visualTransformation = visualTransformation, keyboardOptions = kb, keyboardActions = actions, singleLine = singleLine,
            colors = fieldColors(), textStyle = textStyle ?: androidx.compose.material3.LocalTextStyle.current,
        )
        FocusCard(onClick = { qr = true }, modifier = Modifier.padding(start = 6.dp), shape = RoundedCornerShape(10.dp), zoom = 1.08f, tip = stringResource(R.string.qr_input)) {
            Icon(Icons.Default.QrCode2, stringResource(R.string.qr_input), Modifier.padding(10.dp).size(28.dp), tint = MaterialTheme.colorScheme.primary)
        }
    }
    if (qr) QrInputDialog(
        title.ifBlank { stringResource(R.string.qr_input) }, value,
        secret = visualTransformation is PasswordVisualTransformation, multi = !singleLine,
        onDismiss = { qr = false },
    ) { change(it); qr = false }
}

@Composable
fun QrInputDialog(label: String, value: String, secret: Boolean = false, multi: Boolean = false, onDismiss: () -> Unit, onValue: (String) -> Unit) {
    val ctx = LocalContext.current
    val got by rememberUpdatedState(onValue)
    val session = remember { RemoteInput.start(ctx, label, value, secret, multi) { got(it) } }
    DisposableEffect(Unit) { onDispose { session?.let { RemoteInput.stop(it.first) } } }
    // fits every screen: QR on one side, the explanation, the address and the field name on the other (scrolls if needed)
    FitDialog(
        onDismiss = onDismiss, title = stringResource(R.string.qr_input), maxWidth = 760.dp,
        buttons = { TextButton(onClick = onDismiss) { Text(stringResource(R.string.action_close)) } },
    ) {
        if (session == null) Text(stringResource(R.string.qr_no_network), color = MaterialTheme.colorScheme.error)
        else Row(verticalAlignment = Alignment.CenterVertically) {
            QrCode(session.second, Modifier.size(200.dp))
            Spacer(Modifier.width(18.dp))
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                if (label.isNotBlank()) Text(label, fontSize = 17.sp, fontWeight = androidx.compose.ui.text.font.FontWeight.Bold, color = MaterialTheme.colorScheme.primary)
                Text(stringResource(R.string.qr_input_hint), fontSize = 14.sp, lineHeight = 20.sp)
                Text(session.second, fontSize = 13.sp, color = MaterialTheme.colorScheme.onSurfaceVariant, style = tabular)
            }
        }
    }
}

/**
 * Code field look (core/CodeMask): the value holds only the code's characters; this adds the dashes and shows the
 * rest of the shape faintly ("1234-____"), so it is clear how much is missing and the dash is already there.
 */
class CodeMaskTransformation(private val f: com.mohdev.faiptv.core.CodeMask.Fmt, private val ghost: Color) : VisualTransformation {
    override fun filter(text: androidx.compose.ui.text.AnnotatedString): androidx.compose.ui.text.input.TransformedText {
        val raw = text.text
        val shown = com.mohdev.faiptv.core.CodeMask.group(f, raw)
        val out = androidx.compose.ui.text.buildAnnotatedString {
            append(shown)
            pushStyle(androidx.compose.ui.text.SpanStyle(color = ghost)); append(com.mohdev.faiptv.core.CodeMask.rest(f, shown)); pop()
        }
        val map = object : androidx.compose.ui.text.input.OffsetMapping {
            override fun originalToTransformed(offset: Int) = com.mohdev.faiptv.core.CodeMask.caret(f, offset.coerceIn(0, raw.length))
            override fun transformedToOriginal(offset: Int) = shown.substring(0, offset.coerceIn(0, shown.length)).count { it != '-' }
        }
        return androidx.compose.ui.text.input.TransformedText(out, map)
    }
    override fun equals(other: Any?) = other is CodeMaskTransformation && other.f === f && other.ghost == ghost
    override fun hashCode() = f.hashCode() * 31 + ghost.hashCode()
}
