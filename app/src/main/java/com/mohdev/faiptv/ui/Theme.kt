package com.mohdev.faiptv.ui

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.ColorScheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.setValue
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import com.mohdev.faiptv.core.Prefs

/** Brand colours follow the selected palette (calm navy + teal by default). */
object Brand {
    val Cyan: Color @Composable get() = MaterialTheme.colorScheme.primary
    val Violet: Color @Composable get() = MaterialTheme.colorScheme.secondary
    val Pink: Color @Composable get() = MaterialTheme.colorScheme.tertiary
    val Navy: Color @Composable get() = MaterialTheme.colorScheme.background
    val Navy2: Color @Composable get() = MaterialTheme.colorScheme.surfaceContainerHigh
    val Amber = Color(0xFFF59E0B)
    val Live = Color(0xFFEF4444)
    val gradient: Brush @Composable get() = Brush.linearGradient(listOf(Cyan, Violet))
}

data class Palette(val id: String, val dark: ColorScheme, val light: ColorScheme)

private fun dark(
    bg: Long, surface: Long, container: Long, high: Long, outline: Long, on: Long, onVar: Long,
    primary: Long, onPrimary: Long, secondary: Long, tertiary: Long,
) = darkColorScheme(
    primary = Color(primary), onPrimary = Color(onPrimary),
    primaryContainer = Color(primary).copy(alpha = 0.22f), onPrimaryContainer = Color(on),
    secondary = Color(secondary), onSecondary = Color(onPrimary), tertiary = Color(tertiary),
    background = Color(bg), onBackground = Color(on),
    surface = Color(surface), onSurface = Color(on),
    surfaceVariant = Color(high), onSurfaceVariant = Color(onVar),
    surfaceContainerLowest = Color(bg), surfaceContainerLow = Color(surface),
    surfaceContainer = Color(container), surfaceContainerHigh = Color(high), surfaceContainerHighest = Color(high),
    outline = Color(outline), outlineVariant = Color(outline),
    error = Color(0xFFF87171),
)

private fun light(
    bg: Long, surface: Long, container: Long, high: Long, outline: Long, on: Long, onVar: Long,
    primary: Long, secondary: Long, tertiary: Long,
) = lightColorScheme(
    primary = Color(primary), onPrimary = Color.White,
    primaryContainer = Color(primary).copy(alpha = 0.14f), onPrimaryContainer = Color(on),
    secondary = Color(secondary), onSecondary = Color.White, tertiary = Color(tertiary),
    background = Color(bg), onBackground = Color(on),
    surface = Color(surface), onSurface = Color(on),
    surfaceVariant = Color(high), onSurfaceVariant = Color(onVar),
    surfaceContainerLowest = Color(surface), surfaceContainerLow = Color(surface),
    surfaceContainer = Color(container), surfaceContainerHigh = Color(high), surfaceContainerHighest = Color(high),
    outline = Color(outline), outlineVariant = Color(outline),
    error = Color(0xFFB91C1C),
)

val palettes = listOf(
    // Calm navy + teal (default): soft contrast, readable from the sofa, light mode is not glaring
    Palette(
        "navy",
        dark(0xFF080D18, 0xFF0F1727, 0xFF152036, 0xFF1E2C48, 0xFF3B4F73, 0xFFFFFFFF, 0xFFE2E8F0, 0xFF2EE6CF, 0xFF00211C, 0xFF60C8FF, 0xFFFF7AB8),
        light(0xFFEEF2F6, 0xFFFFFFFF, 0xFFE2E8F0, 0xFFD3DCE7, 0xFF94A3B8, 0xFF050A14, 0xFF1E293B, 0xFF0B7A70, 0xFF0369A1, 0xFFBE185D),
    ),
    Palette(
        "gold",
        dark(0xFF0A0A0C, 0xFF141417, 0xFF1C1C21, 0xFF28282E, 0xFF4A4A52, 0xFFFFFFFF, 0xFFE8E8EC, 0xFFD4AF37, 0xFF241B00, 0xFFE9C46A, 0xFFE76F51),
        light(0xFFF1EEE7, 0xFFFAF8F3, 0xFFE9E4D9, 0xFFDFD8CA, 0xFFC2B8A3, 0xFF15120D, 0xFF3D372D, 0xFF7A5F14, 0xFF9C6644, 0xFFA4161A),
    ),
    // High contrast: pure black, white text, yellow accents — easiest to read
    Palette(
        "contrast",
        dark(0xFF000000, 0xFF0A0A0A, 0xFF141414, 0xFF1F1F1F, 0xFF737373, 0xFFFFFFFF, 0xFFF0F0F0, 0xFFFFD60A, 0xFF000000, 0xFF7DD3FC, 0xFFFF8FAB),
        light(0xFFFFFFFF, 0xFFFFFFFF, 0xFFF0F0F0, 0xFFE0E0E0, 0xFF404040, 0xFF000000, 0xFF1A1A1A, 0xFF0040B0, 0xFF6B21A8, 0xFF9F1239),
    ),
    // Graphite grey with white text and sky-blue accents
    Palette(
        "gray",
        dark(0xFF17191C, 0xFF1F2226, 0xFF282C31, 0xFF33383E, 0xFF5B636D, 0xFFFFFFFF, 0xFFE3E6EA, 0xFF7CC4FF, 0xFF00243F, 0xFFB7E1FF, 0xFFFFB4A8),
        light(0xFFF2F3F5, 0xFFFFFFFF, 0xFFE7E9EC, 0xFFDADDE2, 0xFF8A919A, 0xFF101214, 0xFF2B3036, 0xFF075EA8, 0xFF374151, 0xFFB42318),
    ),
    // Deep ocean blue, white text, bright cyan
    Palette(
        "ocean",
        dark(0xFF001425, 0xFF021D33, 0xFF052842, 0xFF0A3555, 0xFF2F5F85, 0xFFFFFFFF, 0xFFDCEBFA, 0xFF4CC9F0, 0xFF00202E, 0xFF90E0EF, 0xFFFFB703),
        light(0xFFEAF4FB, 0xFFFFFFFF, 0xFFDCEAF5, 0xFFCADDEC, 0xFF7C9CB8, 0xFF04131F, 0xFF1D3A52, 0xFF035E8A, 0xFF1B4965, 0xFFB45309),
    ),
    // Dark green, white text, fresh green
    Palette(
        "green",
        dark(0xFF06120C, 0xFF0B1B13, 0xFF11261B, 0xFF183325, 0xFF3D6650, 0xFFFFFFFF, 0xFFDDF2E5, 0xFF4ADE80, 0xFF002812, 0xFFA7F3D0, 0xFFFCD34D),
        light(0xFFEFF7F2, 0xFFFFFFFF, 0xFFE0EFE6, 0xFFCFE4D7, 0xFF7FA58F, 0xFF07170E, 0xFF1F3A2B, 0xFF15803D, 0xFF0F766E, 0xFFB45309),
    ),
    // Night purple, white text, lavender
    Palette(
        "purple",
        dark(0xFF0C0818, 0xFF140F24, 0xFF1D1633, 0xFF281F44, 0xFF54477E, 0xFFFFFFFF, 0xFFE9E3FF, 0xFFC4B5FD, 0xFF1E0B4B, 0xFFF0ABFC, 0xFFFDE68A),
        light(0xFFF4F1FB, 0xFFFFFFFF, 0xFFEAE4F7, 0xFFDDD4F0, 0xFF9488B5, 0xFF120A24, 0xFF33294D, 0xFF6D28D9, 0xFFA21CAF, 0xFFB45309),
    ),
    Palette(
        "red",
        dark(0xFF0F0F0F, 0xFF181818, 0xFF212121, 0xFF2D2D2D, 0xFF4D4D4D, 0xFFFFFFFF, 0xFFE8E8E8, 0xFFFF6B72, 0xFF000000, 0xFFFF8A8A, 0xFFFFB703),
        light(0xFFEFEFEF, 0xFFF9F9F9, 0xFFE6E6E6, 0xFFDBDBDB, 0xFFBDBDBD, 0xFF0F0F0F, 0xFF333333, 0xFFB20710, 0xFFC1121F, 0xFFB45309),
    ),
)

@Composable
fun isDark(): Boolean = when (Prefs.s.theme) {
    "dark" -> true
    "light" -> false
    "sun" -> {
        // light from sunrise to sunset, dark after sunset; checked every minute
        var now by androidx.compose.runtime.remember { androidx.compose.runtime.mutableLongStateOf(System.currentTimeMillis()) }
        androidx.compose.runtime.LaunchedEffect(Unit) { while (true) { kotlinx.coroutines.delay(60_000); now = System.currentTimeMillis() } }
        val (lat, lon) = sunPlace()
        com.mohdev.faiptv.core.Sun.isNight(now, lat, lon)
    }
    else -> isSystemInDarkTheme() || UiEnv.isTv
}

fun sunPlace(): Pair<Double, Double> =
    if (Prefs.s.sunLat in -90.0..90.0 && Prefs.s.sunLon in -180.0..180.0) Prefs.s.sunLat to Prefs.s.sunLon
    else com.mohdev.faiptv.core.Sun.guess()

@Composable
fun FaTheme(content: @Composable () -> Unit) {
    val p = palettes.firstOrNull { it.id == Prefs.s.palette } ?: palettes[0]
    // Text size (TV sofa distance): scales all sp sizes of the app
    val d = androidx.compose.ui.platform.LocalDensity.current
    val factor = when (Prefs.s.textSize) { "l" -> 1.15f; "xl" -> 1.3f; else -> 1f }
    androidx.compose.runtime.CompositionLocalProvider(
        androidx.compose.ui.platform.LocalDensity provides androidx.compose.ui.unit.Density(d.density, d.fontScale * factor),
    ) {
        val dark = isDark()
        val scheme = if (dark) p.dark else p.light
        MaterialTheme(colorScheme = scheme, typography = typography(Prefs.s.fontWeight, Prefs.s.fontWidth, dark)) {
            // The app draws on plain backgrounds (no Material Surface), so text and icons without an explicit colour
            // would fall back to Compose's default content colour: black — unreadable on the dark palettes.
            // Every screen therefore gets the palette's own text colour.
            androidx.compose.runtime.CompositionLocalProvider(
                androidx.compose.material3.LocalContentColor provides scheme.onBackground,
                content = content,
            )
        }
    }
}

/** Font thickness (light … bold) and width (condensed / normal / wide) for the whole app. */
fun typography(weight: String, width: String, dark: Boolean = false): androidx.compose.material3.Typography {
    val base = androidx.compose.material3.Typography()
    val fam = when (width) {
        "condensed" -> androidx.compose.ui.text.font.FontFamily(android.graphics.Typeface.create("sans-serif-condensed", android.graphics.Typeface.NORMAL))
        else -> androidx.compose.ui.text.font.FontFamily.Default
    }
    val spacing = when (width) { "wide" -> 0.06f; "condensed" -> -0.01f; else -> null }
    // Light text on a dark background looks thinner (and blooms on TV panels): one step heavier in dark mode,
    // and never thinner than regular there.
    val plus = when (weight) { "light" -> -100; "medium" -> 100; "bold" -> 200; else -> 0 } + if (dark) 100 else 0
    fun f(t: androidx.compose.ui.text.TextStyle): androidx.compose.ui.text.TextStyle {
        val w = ((t.fontWeight?.weight ?: 400) + plus).coerceIn(if (dark) 400 else 300, 900)
        return t.copy(
            fontFamily = fam,
            fontWeight = androidx.compose.ui.text.font.FontWeight(w),
            letterSpacing = spacing?.let { androidx.compose.ui.unit.TextUnit(it, androidx.compose.ui.unit.TextUnitType.Em) } ?: t.letterSpacing,
        )
    }
    return base.copy(
        displayLarge = f(base.displayLarge), displayMedium = f(base.displayMedium), displaySmall = f(base.displaySmall),
        headlineLarge = f(base.headlineLarge), headlineMedium = f(base.headlineMedium), headlineSmall = f(base.headlineSmall),
        titleLarge = f(base.titleLarge), titleMedium = f(base.titleMedium), titleSmall = f(base.titleSmall),
        bodyLarge = f(base.bodyLarge), bodyMedium = f(base.bodyMedium), bodySmall = f(base.bodySmall),
        labelLarge = f(base.labelLarge), labelMedium = f(base.labelMedium), labelSmall = f(base.labelSmall),
    )
}
