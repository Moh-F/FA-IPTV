# Changelog (Samsung Tizen)

## 1.22.0
- New in the settings: "How to use". Nine topics in short numbered steps, in Arabic, English and German, with the button names exactly as on the screen; it works without internet. A QR code opens the same topic on the phone

## 1.21.0
- New versions can go out step by step: before the TV downloads an update by itself it asks the dashboard whether its turn has come (test devices first, then 10 / 25 / 50 % and everyone). It waits only on a clear "not yet"; without an answer, with the usage statistics off and with "Check now" it updates as before

## 1.20.1
- Errors of the app now reach the developer with their details (message, place in the code, the log lines before it), as on Android, so they can be fixed. Only while "anonymous usage statistics" is on. No server address, user name, password or channel is sent, and network or playback problems stay on the TV

## 1.20.0
- Films and series: new player buttons. Play / pause is in the exact middle (hold OK = stop). On its right the next episode (hold OK = 15 s forward), on its left the previous episode (hold OK = 15 s back); for films these two buttons seek 15 s. "⋯" beside them holds everything else, now also the speed and 30 s forward, and sits on the left in Arabic and on the right in English and German. On the first and the last episode the button without a target is dimmed
- Icons are exactly in the middle of their round buttons, in the whole app

## 1.19.0
- Names in their own direction: a provider tag at the start ("AR:", "|AR|", "[AR]", "AR -") no longer makes an Arabic name read from the left; the letters are counted (same rule as the Android app). Also for the column titles and the preview name when they change

## 1.18.5
- Licence: when the trial or the licence has ended, the app now notices by itself when you extend the trial or add a licence in the dashboard. While the "Licence needed" window is open it asks every minute, otherwise every 15 minutes, and at once when the app comes back to the front (when it was hidden) or the internet comes back. The window then closes and a message says you can watch again. Before, it waited for "Check now" or up to a day. A trial close to its end is also checked every 3 hours instead of once a day

## 1.18.4
- Side bar (Arabic interface): on the first start it could sit shifted towards the screen edge, the logo cut off, the icons moved and the mark of the current page hidden. The hidden item names were wider than the closed bar, so moving the focus scrolled the bar sideways. Each item now clips its own name, so the bar has nothing to scroll

## 1.18.3
- Home and Search: the remote key towards the side bar goes straight to the side bar, on the item of the page you were on. On Home it used to step down a row or two first (when the next row started with a narrower card), on Search from the search field to the filter buttons first. Left and right now stay on the same row

## 1.18.2
- Live TV: the preview picture is finally inside its window. On UHD TVs (e.g. 2017 models) the TV player puts the picture at twice the requested distance from the top-left corner, so it sat lower and further right (black band at the top and left), and with an English or German interface, where the window is on the right, it ran off the screen and showed as noise. The place is now corrected for these TVs, and the log notes it for every new stream

## 1.18.1
- Settings → error log: the log can now be moved with the remote. ▲ ▼ scroll a few lines, CH+ / CH- a whole page; it opens at the newest line and shows all kept lines (up to 300, it was only the last 60 in a box that could not move), with the position in % below it

## 1.18.0
- Servers page: a "Refresh all" button checks every server (reachable, ping, account state, connections in use) and reloads the selected server's list. Every server always shows everything known about it, not only the selected one: address and HTTP/HTTPS, available or not, account state, connections, expiry date with months and days left (or expired), trial, since when, number of channels, films and series and when the list was last updated. The selected server stands out: bold name in the theme colour, a check mark, a "Selected" label and a thick coloured frame. Servers not checked in the last 5 minutes are checked when the page opens

## 1.17.3
- Films and episodes always continue exactly where you stopped, at any point, even one second before the end (there was a rule that anything watched past 95 % started again from the beginning). A point at the very end plays its last second and then goes on to the next episode

## 1.17.2
- Live TV: the picture in the small preview window was shifted down and to the right (a black band at the top and the left, the bottom and right edge cut off). The TV player now gets the window's place the way Samsung asks for it (always in a 1920×1080 screen, and the player element moved with it), and the log notes the place and screen size once

## 1.17.1
- "Upgrade to a secure sync code" moves all devices together: other devices still on the old pass phrase take over the same new code by themselves; upgrading on a second device takes the same code. GitHub sync keeps working right after the upgrade

## 1.17.0
- PIN pad: the delete key showed as an empty box on older TVs; delete and OK are now drawn icons
- All symbols in the app (☁ ★ ✓ ⟳ ⏰ 🔒 arrows, weather icons …) come from a small built-in font, so none shows as a box on TVs whose fonts lack them
- PIN entry shows as many boxes as your PIN has digits and opens as soon as the last digit is typed (a PIN set before is learnt at the next right entry)

## 1.16.0
- Place for sunrise / sunset (Settings → General): automatic from the TV's internet address (city level, found by the app's own server through Cloudflare, nothing is stored), or type a city by name and pick it from the list, or enter coordinates as before. The setting shows the city name. Automatic falls back to the time zone when the internet address gives no place; a chosen city syncs to your other devices

## 1.15.0
- Buy or renew the licence: Settings → Licence and the licence window show a QR code for the phone with this TV's buy page
- "Manage subscription" (cancel the renewal, card, invoices) with an active licence
- Licences stay switched off until turned on in the dashboard

## 1.14.1
- Watch position of films and episodes is saved at once at any point (from the first second to the end): every 3 s while it plays and on every seek, plus on pause, episode switch, Back and leaving the app
- Simpler film / series player: only previous episode, pause, +30 s, next episode, speed and "⋯". The "⋯" button opens a see-through menu at the side with audio, subtitles, subtitles from the internet, picture size, back 30 s and info (each with its current value)

## 1.14.0
- App lock (Settings → Parental control → App lock): the app asks for the PIN (the parental PIN) every time it opens and again after it was in the background (immediately or after 1–30 minutes). Back on the lock hides the app. After 5 wrong tries there is a growing wait. Only on this TV, never synced

## 1.13.0
- Smarter code fields: the shape of the code is shown right away (for example 1234-____), the dash is already in place, only the allowed characters can be typed, letters become capitals. For the temporary code, the sync code, the activation code and the licence key
- The temporary code ("Add this device to My devices" and "Link a new device") is now 8 digits: easier to type with the remote or on the phone

## 1.12.0
- App licences are ready (not switched on yet): Settings → Licence appears once they are switched on. 7-day free trial, then a yearly licence per TV (activation code or later online payment); it survives a reset of the TV and can be moved with its licence key
- This TV's number (FA-XXXX-XXXX) now comes from the TV itself and stays the same after a reset; it changes once with this update

## 1.11.0
- This TV's number (Settings → Sync): a short public number like FA-3B9C-2D7E (the same format as Android), shown in "My devices" on the online page
- "Add this device to My devices": shows an 8-character code for 15 minutes to type on the online page instead of the long sync code
- "Manage subscriptions online" also on TVs that still use an own sync pass phrase
- "Upgrade to a secure sync code" for an own pass phrase from an older version, and "Change the sync code"; nothing is lost

## 1.10.0
- Manage subscriptions online: Settings → Sync → "Manage subscriptions online" shows a QR code for the page /m; there this TV's servers and M3U lists can be added, edited and deleted from anywhere, end-to-end encrypted with the sync code. The TV takes the change at its next sync (about 3 minutes, or when the app comes to the front)
- Protect servers with the PIN (Settings → Parental control, synced with Android and switchable from the online page): adding, editing and deleting servers need the parental PIN

## 1.9.0
- Long text scrolls while focused, so all of it can be read: channel names, the programme now on, programme titles in the guide, group names, settings names, hints and values, and menu items. Arabic moves to the right and Latin to the left, whatever the language of the menus; unfocused it ends in "…"
- Each text lines up with the menus (right in Arabic, left in English / German) and keeps its own reading direction; the channel name above the guide and menu titles now line up the same way
- Lower rows: channels 96 → 76 px, groups 84 → 64 px, settings 88 → 72 px, settings topics and menus a little lower, so more fits on the screen
- The channel number is a small badge on the logo's corner instead of its own column
- Wider third column (live picture + programme guide): 36% → 42% of the screen, with a bigger picture and a longer guide

## 1.8.3
- Fix: "Previous episode" started from the beginning instead of the saved position. Both ways (previous / next, also CH± and ⏮ ⏭) now continue where that episode was left
- The position is saved every 10 s, on pause, on every episode switch, on Back / Stop and when the TV app goes to the background, and never overwritten while the player is still on its way to the saved point (the TV player seeks again when the start seek did not land)

## 1.8.2
- App icon wide (16:9, 490×276): the 2017 TV stretches the one app icon to a wide tile in the home bar, so the logo now looks right there (in the apps list it looks a little narrow). Appears after installing 1.8.2 once with install-tv.ps1

## 1.8.1
- Fix: in Settings the remote got stuck on a row with a blue cloud: up / down did nothing there. Up / down now always move to the next setting, also while the cloud is selected
- Settings that can never sync (language …) show a device with a lock instead of the grey struck cloud, so they are not mistaken for settings you switched off by hand

## 1.8.0
- Connection check (Settings → About → Connection check): the TV's network (Wi-Fi / cable, local IP), ping to the internet and to every server with the Xtream login state and the connections in use, internet speed test and server speed test, with what the speed is enough for (SD / HD / Full HD / 4K). The same check as in the Android app 1.12.0
- Immediate notice at the top when the TV loses its network, the internet does not answer, or the active server does not answer / refuses the login; "Connection restored" when it is back
- When a channel or film does not play, a message says the likely cause (no network, no internet, server down, slow internet …)

## 1.7.2
- App icon no longer stretched: the TV launcher shows the icon in a square tile, so the icon is now square (512×512) instead of 512×423, with the logo inset so a rounded tile never cuts it, and without the old version sash (it still said v1.0.0 and was unreadable at tile size). The new icon appears after installing 1.7.2 once with install-tv.ps1 (a silent update changes the app, not the icon)

## 1.7.1
- Choose what syncs: the cloud sits right after each setting's name (left of it in Arabic). Blue = shared with your other devices; press → (← in Arabic) to reach it and OK: it turns grey and struck through and that setting stays on this TV only. OK again shares it again

## 1.7.0
- Silent update in the background: every 12 hours the TV looks for a newer version, downloads it in the background and uses it the next time the app opens, without reinstalling anything (all settings and data stay). When the TV sits on the screen saver for a while the app switches to the new version by itself
- Safe: an update that fails to start three times is set aside and the installed version opens again; a version that needs a new package (new permissions) is not taken
- Settings → About: "Silent updates" on/off and "Check now"
- Version 1.7.0 has to be installed once more the usual way (install-tv.ps1); from then on updates arrive by themselves

## 1.6.0
- Faster start: the saved lists open at once; the app no longer downloads the lists while it opens. They are renewed in the background every 12 hours (Settings → Data, refresh interval), the first check 3 minutes after the start; only a server without saved lists is loaded at the start
- A background refresh no longer redraws the home page while it runs (no flicker)
- Channel, film and series pictures stay still when focused: no zoom any more (corners were square for a moment, then round); a ring and the caption colour show the focus. Logos already seen appear at once instead of fading in again
- Buttons no longer grow when focused (sharper text)
- Version ribbon hidden while a channel, film or episode plays full screen
- Channel player: name in the middle, same width left (logo) and right (clock), fixed line heights, so the clock stays in one place and nothing jumps when a channel has no programme
- Channel zapping: the next channel's logo and name are shown at once instead of a black picture; when flipping through several channels quickly only the bar follows and the stream opens when you stop; live start buffer 1 s; programme loaded after the stream
- Series / films: Back while paused leaves the player (did nothing)
- Movies / series: the sort button sits next to the title, clear of the clock and the profile, and ▲ from the first poster row reaches it
- Navigation like the Android app: Back on a page goes straight to Home, Back on Home asks to leave; side bar order Home, Search, Live, Movies, Series, Servers, Settings

## 1.4.0
- Your account on all devices: the TV gets a sync code by itself and keeps servers, profiles, favourites, watch history, resume points and the settings marked ☁ the same as the Android app and other TVs with that code, automatically, end-to-end encrypted through the app's server (no GitHub needed any more)
- Nothing is lost: item-by-item merge, retry when two devices write at once, one saved state per day for 60 days (Earlier saved states)
- Welcome screen: QR code "Set up from your phone": type the Xtream / M3U subscription (or the sync code) on the phone, the TV signs in by itself (any internet connection, encrypted on the phone)
- Welcome screen: "I already use FA IPTV on another device" shows a short code; enter it on the other device (Settings → Sync → Link a new device) and everything comes over
- Settings: ☁ before every setting that is shared with your other devices, ▢ before those of this TV only
- Settings → Sync: show the sync code (with QR), link a new device, join another code (both are merged), cloud sync on/off; GitHub stays as an advanced option

## 1.3.2
- Faster channel zapping: live channels start after 2 s of picture instead of 4 (1 s with the small buffer, 5 s with the large one; films unchanged), and the pause before a new channel opens is 250 ms instead of 400 ms (also changed once for everyone still on the old default)
- Faster start: all scripts are packed into one file in the .wgt (one read and parse instead of ~35), and the start screen no longer waits a fixed time; about a third quicker to the home page in tests

## 1.3.1
- Dark / night mode readability: secondary text (channel numbers, programme now, hints, times, counts, statistics) was faded with opacity on top of an already softer colour; it now uses its own full-strength colour (WCAG AAA, at least 7:1 on every background of every palette) and takes the focus colour inside a focused row
- Text in dark mode a little heavier, sharper font smoothing; light font thickness is regular in dark mode
- Placeholder text in input fields in the palette's secondary colour (was dark grey on dark)
- Smallest text sizes raised (18 → 21 px, 20 → 22 px)
- "Red" palette: focus colour lighter with black text (contrast 7.6:1)
- Test: every palette must reach the contrast targets

## 1.3.0
- Sync with the Android app through your private GitHub repository: servers, profiles, favourites lists, order / names / hidden, history, resume points, locks and the shared settings. Same file, same encryption (AES-256-GCM, PBKDF2) and same merge as the phone, so both see the same data (Settings → Sync between devices)
- Restore from the cloud on the welcome screen or in the settings: the restore key of the phone, or repository + token + pass phrase
- Earlier saved states: go back to the servers, profiles, lists and settings of a day (every upload is a commit)
- Font thickness and font width (Settings → General)
- Background refresh indicator: on / off, corner, size, colour, opacity (Settings → Data)

## 1.2.0
- Subtitles from the internet (OpenSubtitles.com, your free API key): search for the film or episode, preferred languages first, shown over the video
- Subtitle size, distance from the bottom and dark background (Settings → More player options)
- Channels that do not answer: checked once a day while the app sits on a menu (stops when you start watching), struck through and skipped while zapping, or replaced by another version; check now / clear in Settings → Data
- Another source of the same channel (FHD / HD / SD / backup) when a live channel fails three times
- Statistics screen (Settings → About): watch time per server, profile and channel, logins, list sizes, success rate and start time per server
- Home row "for this time of day": what this profile usually watches around now

## 1.1.0
- Programme guide as a grid (channels × time) like the Android app: groups, earlier / now / later, ◀▶ through programmes, ▲▼ through channels, ⏪⏩ two hours; Guide or green key on the live page
- Programme actions: watch, catch-up, remind N minutes before, open the channel at the start; reminders list in Settings → Data
- Screen saver after N idle minutes: clock, date + Hijri date, weather, prayer times (mosque page on mawaqit.net or calculated) with the next prayer
- Theme "by sun" (light by day, dark after sunset) and the place for it (from the time zone or lat, lon)
- Info bar options: size, top or bottom, technical chips, stream speed, clock with seconds, date format, progress line for films

## 1.0.1
- Fixed: black screen at start on Tizen 3.0 TVs (2017 models); the error log stopped the start-up there
- Install script: sends the install permission (device profile) first and opens the app with the command Tizen 3.0 understands

## 1.0.0
- First version for Samsung Smart TVs (Tizen 3.0 and later), rebuilt as a native Tizen web app with Samsung AVPlay
- Xtream Codes and M3U accounts (get.php links become Xtream), several accounts, User-Agent per account
- Live TV in three columns with live preview that turns into full screen without reloading; info bar, zapping, numbers, see-through channel list, last channel, auto reconnect
- EPG from Xtream and XMLTV (.gz too), catch-up (Xtream and the known M3U types)
- Movies and series: resume, next episode countdown, skip intro, audio / subtitle language per series, speed, aspect
- Several favourites lists, move / rename / hide / lock, profiles with PIN, kids profile, parental PIN, adult groups locked
- Arabic-aware search, language filter, ar / en / de with RTL, dark / light with 8 colour styles, 3 text sizes
- Splash with real progress, version ribbon, redacted error log, optional anonymous statistics and messages from the dashboard
