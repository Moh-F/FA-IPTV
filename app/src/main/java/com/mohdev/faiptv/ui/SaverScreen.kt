package com.mohdev.faiptv.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.focusable
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.input.key.onPreviewKeyEvent
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.mohdev.faiptv.R
import com.mohdev.faiptv.core.Prefs
import com.mohdev.faiptv.data.Prayers
import com.mohdev.faiptv.data.SaverData
import com.mohdev.faiptv.data.Weather
import kotlinx.coroutines.delay
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale

/**
 * Screen saver after N minutes without a key press (not while a video plays): big clock, date (+ Hijri),
 * weather, the day's prayer times with the next one marked. Everything moves a little every minute (no burn-in).
 * Any key or touch closes it — that first press does nothing else.
 */
@Composable
fun SaverScreen(onClose: () -> Unit) {
    val ctx = LocalContext.current
    val fr = remember { FocusRequester() }
    var now by remember { mutableLongStateOf(System.currentTimeMillis()) }
    var shift by remember { mutableIntStateOf(0) }
    var weather by remember { mutableStateOf<Weather?>(null) }
    var prayers by remember { mutableStateOf<Prayers?>(null) }
    LaunchedEffect(Unit) { delay(80); runCatching { fr.requestFocus() } }
    LaunchedEffect(Unit) { while (true) { delay(1000); now = System.currentTimeMillis(); if (now / 1000 % 60 == 0L) shift++ } }
    LaunchedEffect(Unit) {
        val (lat, lon) = sunPlace()
        val names = listOf(R.string.pr_fajr, R.string.pr_sunrise, R.string.pr_dhuhr, R.string.pr_asr, R.string.pr_maghrib, R.string.pr_isha).map { ctx.getString(it) }
        while (true) {
            if (Prefs.s.saverWeather) weather = SaverData.weather(lat, lon)
            if (Prefs.s.saverPrayer) prayers = SaverData.prayers(lat, lon, names)
            delay(15 * 60_000L)
        }
    }
    val dx = listOf(0, 14, 28, 14, 0, -14, -28, -14)[shift % 8]
    val dy = listOf(0, -10, 0, 10)[shift % 4]
    val num = com.mohdev.faiptv.core.Locales.num()
    Box(
        Modifier.fillMaxSize().background(Brush.verticalGradient(listOf(Color(0xFF02060D), Color(0xFF07152A))))
            .focusRequester(fr).onPreviewKeyEvent { onClose(); true }.focusable()
            .pointerInput(Unit) { detectTapGestures { onClose() } },
    ) {
        Column(Modifier.align(Alignment.Center).offset(dx.dp, dy.dp), horizontalAlignment = Alignment.CenterHorizontally) {
            Text(
                SimpleDateFormat(if (Prefs.s.clock24) "HH:mm" else "h:mm", num).format(Date(now)), color = Color.White,
                fontSize = 110.sp, fontWeight = FontWeight.Light, style = tabular,
            )
            Text(SimpleDateFormat("EEEE, d MMMM yyyy", Locale.getDefault()).format(Date(now)), color = Color(0xFFCBD5E1), fontSize = 22.sp)
            hijri(now)?.let { Text(it, color = Color(0xFF94A3B8), fontSize = 17.sp) }
            Spacer(Modifier.height(26.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(28.dp), verticalAlignment = Alignment.CenterVertically) {
                weather?.let { w ->
                    val cal = Calendar.getInstance()
                    val night = cal.get(Calendar.HOUR_OF_DAY) !in 6..19
                    Column(
                        Modifier.clip(RoundedCornerShape(16.dp)).background(Color(0x22FFFFFF)).padding(horizontal = 22.dp, vertical = 14.dp),
                        horizontalAlignment = Alignment.CenterHorizontally,
                    ) {
                        Text("${SaverData.icon(w.code, night)}  ${w.temp.toInt()}°", color = Color.White, fontSize = 34.sp, style = tabular)
                        Text("↑ ${w.max.toInt()}°   ↓ ${w.min.toInt()}°", color = Color(0xFFCBD5E1), fontSize = 15.sp, style = tabular)
                        Text(ctx.getString(R.string.saver_tomorrow) + "  ${SaverData.icon(w.tCode)}  ${w.tMax.toInt()}° / ${w.tMin.toInt()}°", color = Color(0xFF94A3B8), fontSize = 14.sp, style = tabular)
                    }
                }
                prayers?.let { p ->
                    val hm = SimpleDateFormat("HH:mm", Locale.US).format(Date(now))
                    val next = p.times.filterIndexed { i, _ -> i != 1 }.firstOrNull { it.second.isNotBlank() && it.second > hm }
                    Row(
                        Modifier.clip(RoundedCornerShape(16.dp)).background(Color(0x22FFFFFF)).padding(horizontal = 14.dp, vertical = 12.dp),
                        horizontalArrangement = Arrangement.spacedBy(16.dp),
                    ) {
                        p.times.filter { it.second.isNotBlank() }.forEach { (n, t) ->
                            val isNext = next?.second == t && next.first == n
                            Column(horizontalAlignment = Alignment.CenterHorizontally) {
                                Text(n, color = if (isNext) Brand.Cyan else Color(0xFFCBD5E1), fontSize = 14.sp, fontWeight = if (isNext) FontWeight.Bold else FontWeight.Normal)
                                Text(t, color = if (isNext) Brand.Cyan else Color.White, fontSize = 22.sp, fontWeight = if (isNext) FontWeight.Bold else FontWeight.Normal, style = tabular)
                            }
                        }
                    }
                }
            }
            prayers?.let { p ->
                val c = Calendar.getInstance()
                val mins = c.get(Calendar.HOUR_OF_DAY) * 60 + c.get(Calendar.MINUTE)
                val next = p.times.filterIndexed { i, _ -> i != 1 }.mapNotNull { (n, t) ->
                    t.split(':').takeIf { it.size == 2 }?.let { n to (it[0].toInt() * 60 + it[1].toInt()) }
                }.firstOrNull { it.second > mins }
                if (next != null) {
                    val left = next.second - mins
                    Spacer(Modifier.height(12.dp))
                    Text(ctx.getString(R.string.saver_next_prayer, next.first, String.format(Locale.US, "%d:%02d", left / 60, left % 60)), color = Brand.Cyan, fontSize = 18.sp, style = tabular)
                }
            }
        }
        Text("FA IPTV", color = Color(0x55FFFFFF), fontSize = 12.sp, modifier = Modifier.align(Alignment.BottomCenter).padding(14.dp))
    }
}

/** Hijri date (Android 7+), e.g. "15 جمادى الآخرة 1448". */
private fun hijri(now: Long): String? = runCatching {
    if (android.os.Build.VERSION.SDK_INT < 24) return null
    val cal = android.icu.util.IslamicCalendar(android.icu.util.ULocale("ar@calendar=islamic-umalqura"))
    cal.calculationType = android.icu.util.IslamicCalendar.CalculationType.ISLAMIC_UMALQURA
    cal.timeInMillis = now
    val fmt = android.icu.text.SimpleDateFormat("d MMMM y", android.icu.util.ULocale(Locale.getDefault().language + "@calendar=islamic-umalqura"))
    fmt.calendar = cal
    fmt.format(cal.time)
}.getOrNull()
