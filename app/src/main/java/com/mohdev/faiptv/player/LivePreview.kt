package com.mohdev.faiptv.player

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import com.mohdev.faiptv.core.Prefs
import com.mohdev.faiptv.data.Account
import com.mohdev.faiptv.data.Live
import com.mohdev.faiptv.data.Repo
import com.mohdev.faiptv.ui.FocusCard
import com.mohdev.faiptv.ui.NetImage
import kotlinx.coroutines.delay

/**
 * Small live picture of the focused channel in the channel page. Starts after the cursor rests ~0.8 s on a channel
 * (zapping through the list does not load every stream); OK on it opens the full player.
 */
@Composable
fun LivePreview(acc: Account, ch: Live, onOpen: () -> Unit) {
    val ctx = LocalContext.current
    var ready by remember { mutableStateOf(false) }
    var failed by remember { mutableStateOf(false) }
    val listener = remember {
        object : EngineListener {
            override fun onState(playing: Boolean, buffering: Boolean) { if (playing && !buffering) ready = true }
            override fun onReady() { ready = true }
            override fun onEnded() {}
            override fun onError(code: String, unsupported: Boolean) { failed = true }
        }
    }
    val engine = remember { ExoEngine(ctx, listener) }
    val owner = LocalLifecycleOwner.current
    DisposableEffect(owner) {
        val obs = LifecycleEventObserver { _, e ->
            when (e) {
                Lifecycle.Event.ON_STOP -> engine.pause()
                Lifecycle.Event.ON_START -> engine.play()
                else -> {}
            }
        }
        owner.lifecycle.addObserver(obs)
        onDispose { owner.lifecycle.removeObserver(obs); engine.release() }
    }
    LaunchedEffect(com.mohdev.faiptv.ui.UiEnv.saver) { if (com.mohdev.faiptv.ui.UiEnv.saver) engine.pause() else if (ready) engine.play() }
    LaunchedEffect(ch.id) {
        ready = false; failed = false
        engine.pause()
        delay(800)
        engine.setVolume(if (Prefs.s.previewSound) 1f else 0f)
        // no licence: no stream is opened (the logo stays, OK opens the player, which explains it)
        if (!com.mohdev.faiptv.core.License.canPlay()) { failed = true; return@LaunchedEffect }
        engine.load(Repo.playLive(acc, ch))
    }
    androidx.compose.runtime.CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Ltr) {
        FocusCard(onClick = onOpen, modifier = Modifier.fillMaxSize(), color = Color.Black, zoom = 1f) {
            engine.Surface(Modifier.fillMaxSize())
            if (!ready) Box(Modifier.fillMaxSize().padding(24.dp), contentAlignment = Alignment.Center) {
                NetImage(ch.logo, Modifier.fillMaxSize(), ContentScale.Fit, fallback = ch.name)
                if (!failed) CircularProgressIndicator(Modifier.size(28.dp).align(Alignment.BottomEnd), color = Color.White, strokeWidth = 2.dp)
            }
        }
    }
}
