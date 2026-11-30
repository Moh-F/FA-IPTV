package com.mohdev.faiptv.ui

import androidx.compose.foundation.border
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.TextFieldColors
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.DialogProperties

private val DialogShape = RoundedCornerShape(24.dp)

/**
 * The app's dialog: same use as material3 AlertDialog, but every colour is set explicitly from the
 * current palette (solid background, full-contrast title and text, outline so it stands out on a TV).
 * Without this, dark mode could show a pale dialog with white text that is hard to read.
 */
@Composable
fun AlertDialog(
    onDismissRequest: () -> Unit,
    confirmButton: @Composable () -> Unit,
    modifier: Modifier = Modifier,
    dismissButton: (@Composable () -> Unit)? = null,
    icon: (@Composable () -> Unit)? = null,
    title: (@Composable () -> Unit)? = null,
    text: (@Composable () -> Unit)? = null,
    properties: DialogProperties = DialogProperties(),
) {
    val c = MaterialTheme.colorScheme
    androidx.compose.material3.AlertDialog(
        onDismissRequest = onDismissRequest,
        confirmButton = confirmButton,
        modifier = modifier.border(1.dp, c.outline, DialogShape),
        dismissButton = dismissButton,
        icon = icon,
        title = title,
        text = text,
        shape = DialogShape,
        containerColor = dialogBackground(),
        iconContentColor = c.primary,
        titleContentColor = c.onSurface,
        textContentColor = c.onSurface,
        tonalElevation = 0.dp,
        properties = properties,
    )
}

/** Solid (never see-through) dialog background of the current palette. */
@Composable
fun dialogBackground() = MaterialTheme.colorScheme.surfaceContainerHigh.copy(alpha = 1f)

/** Text field colours with full contrast on the dialog background (text, label, cursor, border). */
@Composable
fun fieldColors(): TextFieldColors {
    val c = MaterialTheme.colorScheme
    return OutlinedTextFieldDefaults.colors(
        focusedTextColor = c.onSurface, unfocusedTextColor = c.onSurface,
        focusedContainerColor = c.surfaceContainerLowest, unfocusedContainerColor = c.surfaceContainerLowest,
        cursorColor = c.primary,
        focusedBorderColor = c.primary, unfocusedBorderColor = c.outline,
        focusedLabelColor = c.primary, unfocusedLabelColor = c.onSurfaceVariant,
        focusedPlaceholderColor = c.onSurfaceVariant, unfocusedPlaceholderColor = c.onSurfaceVariant,
    )
}
