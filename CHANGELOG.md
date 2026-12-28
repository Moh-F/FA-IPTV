# Changelog

## 1.28.0
- The video is visible to somebody who watches the screen through Device Agent (0.22.0 or newer) on the same device. TV sticks can put a video on a hardware layer of its own, which is black in a captured screen. While the screen is watched the video is drawn into the app's window (TextureView, both engines, also preview, corner window and multi view); the stream opens again once at the same place when somebody begins to watch. With the next channel or film after that it goes back to the normal, cheaper way. Tunnelled playback is off during that time
- Setting "Video in screen sharing" (Settings, Player; this device only): automatic, always (for other screen sharing tools) or never

## 1.27.2
- Much less memory while the channel, film and series lists are refreshed (Xtream): every entry is read on its own while it arrives, instead of holding the complete answer as text and as a tree. With large subscriptions Android could close the app on TV sticks a few seconds after the start

## 1.27.1
- A crash at every start now reaches the dashboard: after a crash within 30 seconds of the start the waiting reports are sent at once at the next start, and from the second one in a row the start waits for that (at most 3.5 seconds). A single crash changes nothing (only with the anonymous statistics on)
- Every error report carries the version it happened in, also when it is sent after an update
- The build keeps a small names file in the private repository, so the dashboard shows real class and method names in the reports of this version and later ones

## 1.27.0
- Pauses for the adhan: when Mawaqit Home on the same device calls the adhan, the player, the preview, the corner window and the multi view pause, and go on when it is over (films and episodes at the same place, live TV at the picture of now). What you had paused yourself stays paused, and pressing play during the adhan goes on at once. No server: this app asks Mawaqit Home directly and accepts only the real one (package and signing certificate). If Mawaqit Home stops without saying that the adhan is over, playback goes on by itself. Switch: Settings, Player, "Pause for the adhan", shown when a Mawaqit Home version with this link is installed
- Playback can be controlled from outside the app on Android, with both engines (ExoPlayer and VLC): media keys of a headset, Bluetooth devices and remotes, and on phones the lock screen and a notification. It offers only what works: play and pause always, the next and previous channel for live TV, seeking for films, episodes and catch-up, the next and previous episode for series
- Locking the phone pauses as before; play on the lock screen or the headset then continues with sound only, and the next episode or channel also loads with the screen off. Paused for 10 minutes in the background, the entry disappears
- While another app is in front, a media key does not start sound in the background: playback starts when you return
- VLC now also pauses for calls and other players and when the headphones are unplugged (ExoPlayer already did)
- VLC no longer shows a black picture after the lock screen or after returning from another app
- A pause stays a pause: a reconnect or a reload no longer starts the stream again behind it. Live TV that was away for longer than its buffer returns to the current picture
- While a locked group is open with the PIN, the lock screen shows the app name instead of the title
- Encrypted backup file in Download/MohApps that survives uninstalling (App-Template docs/BACKUP-SYSTEM.md)
- Freezes, native crashes and system kills are reported at the next start (Android 11+)
- Updates like in Moh's other apps: by default the app updates itself after you leave it and then says in a small notice that it was updated, with "What's new" as short points. Where Android does not allow that (Fire TV, Android 11 and older) the same small notice offers the update; it never takes the remote's focus, never appears over a playing picture and goes away after 20 seconds. The window opens on request and shows the version, the size and what changed since the installed version. Setting "Update mode": silently, or only the notice ("Download automatically, then install" is gone and counts as the notice)
- Test devices chosen in the dashboard are offered trial builds (`/v1/trial`)

## 1.26.0
- New in the settings: "How to use". Nine topics (adding a subscription, watching, favourites, programme guide, films, kids and locks, other devices, problems) in short numbered steps, in Arabic, English and German. Only the steps for this kind of device (TV or phone) are shown, button names are the app's own texts, and it works without internet. On a TV a QR code opens the same topic on the phone

## 1.23.0
- New versions can go out step by step: before the app updates by itself it asks the dashboard whether this device's turn has come (test devices first, then 10 / 25 / 50 % and everyone). It waits only on a clear "not yet"; without an answer, with the usage statistics off, for a forced update and with "Check now" it updates as before

## 1.22.1
- Without internet (for example a TV stick in standby at night) the app no longer asks the three encrypted DNS services for the server's name again and again: it sees that the device has no network, or pauses 15 seconds after all three failed, and writes one line with the real reason instead of six identical "DoH failed" lines. A list download that fails only because there is no network stays in the local log and is no longer sent to the dashboard as an error; the saved lists stay, and the download starts again as soon as the network is back (before, it waited up to 10 minutes)

## 1.22.0
- Live TV redesigned like the TV app: groups 24 %, channels 34 %, picture and programme 42 %, with the TV row heights (groups 64 px, channels 76 px at 1920 px = 32 / 38 dp on a TV, a little taller on phones and tablets) and a title over the groups and over the channels (group name and count). The preview is a 16:9 window with an even margin and the programme guide gets the rest
- The channel number is a small badge on the logo's bottom corner at the reading start (no own column any more), so the name gets the width
- Each name in its own direction: a new rule (same on the TV) ignores a provider tag at the start ("AR:", "|AR|", "[AR]", "AR -") and counts the letters, so "AR: الجزيرة" starts on the right and "beIN SPORTS" on the left. The rows follow the interface direction (logo on the right in Arabic)
- Clear lines between the channels and between the groups; the open group has a coloured bar and bold name, focus is a tinted row with a ring (no zoom, the text stays sharp), the current programme shows how far it has run, and the channel watched last has a dot

## 1.21.1
- Licence: when the trial or the licence has ended, the app now notices by itself when you extend the trial or add a licence in the dashboard. While the "Licence needed" window is open it asks every minute, otherwise every 15 minutes, and at once when the app comes back to the front or the internet comes back. The window then closes and a message says you can watch again. Before, it waited for "Check now" or up to a day. A trial close to its end is also checked every 3 hours instead of once a day

## 1.21.0
- Servers page: a "Refresh all" button checks every server (reachable, ping, account state, connections in use) and reloads the selected server's list. Every server always shows everything known about it, not only the selected one: address and HTTP/HTTPS, available or not, account state, connections, expiry date with months and days left (or expired), trial, since when, number of channels, films and series and when the list was last updated. The selected server stands out: bold name in the theme colour, a check mark, a "Selected" label and a thick coloured frame. Servers not checked in the last 5 minutes are checked when the page opens
- Online page (manage subscriptions): expiry with months and days left, account state, and a refresh button that reads the device's servers again

## 1.20.2
- Films and episodes always continue exactly where you stopped, at any point, even one second before the end (there was a rule that anything watched past 95 % started again from the beginning). A point at the very end plays its last second and then goes on to the next episode

## 1.20.1
- "Upgrade to a secure sync code" now moves all devices together: the first device that upgrades leaves a pointer in the old (encrypted) place, and every other device still on the old pass phrase takes over the same new code by itself at its next sync. Upgrading on a second device takes the same code instead of making a different one. GitHub sync (Advanced) keeps working right after the upgrade

## 1.20.0
- PIN entry shows as many boxes as your PIN has digits (4 for a 4-digit PIN, 6 for 6 …) and opens as soon as the last digit is typed. A PIN set before this version is learnt the next time it is entered correctly; the length is synced with the PIN

## 1.19.0
- Place for sunrise / sunset (Settings → General, with the "by sun" theme): automatic from the internet address (city level, found by the app's own server through Cloudflare, nothing is stored), or type a city by name and pick it from the list, or enter coordinates as before. The setting shows the city name. Automatic falls back to the time zone when the internet address gives no place; it is renewed once a day and stays on each device, a chosen city syncs to all your devices

## 1.18.0
- Buy or renew the licence from the app (Settings → Licence, and in the licence window): opens this device's buy page in the browser (TV: QR code for the phone). Card, Apple Pay, Google Pay, crypto or bank transfer, as offered there; activation codes work there too
- "Manage subscription" with an active licence: cancel the automatic yearly renewal, change the card, invoices
- Licences are still switched off until they are turned on in the dashboard; nothing changes for users before that

## 1.17.1
- Watch position of films and episodes is saved at once at any point (from the first second to the end): every 3 s while it plays, plus on pause, episode switch, Back and leaving the app

## 1.17.0
- App lock (Settings → Parental control → App lock): the app asks for a PIN (the parental PIN), a password or a pattern every time it opens, and again after leaving it (immediately or after 1–30 minutes). Fingerprint / face unlock can be added on top. Forgot it? Unlock with the phone's own screen lock. After 5 wrong tries there is a growing wait. Only on this device, never synced

## 1.16.0
- Smarter code fields: the shape of the code is shown right away (for example 1234-____), the dash is already in place, only the allowed characters can be typed (digits only where it is digits), letters become capitals by themselves. For the temporary code, the sync code, the activation code and the licence key
- The temporary code ("Add this device to My devices" and "Link a new device") is now 8 digits: much easier to type on a phone or with a remote. It still lasts 15 minutes and the server blocks guessing

## 1.15.0
- App licences are ready (not switched on yet): Settings → Licence appears once they are switched on. Every device gets a free 7-day trial, then a yearly licence per device (activation code or later online payment). A licence survives a reset or reinstall of the same device and can be moved to a new device with its licence key
- This device's number (FA-XXXX-XXXX) now comes from the device itself, so it stays the same after a reset or reinstall; it changes once with this update

## 1.14.0
- This device's number (Settings → Sync): a short public number like FA-3B9C-2D7E, shaped like a MAC address. Tap to copy; it is shown in "My devices" on the online page and is for support (and later the licence). It opens nothing by itself
- "Add this device to My devices": shows an 8-character code for 15 minutes; type it on the online page (My devices → Add device) instead of the long sync code
- "Manage subscriptions online" opens the page right away in the phone's browser (TV: QR code), also on devices that still use an own sync pass phrase
- The sync code can be copied (Copy in the sync code window)
- "Upgrade to a secure sync code" for devices with an own pass phrase from an older version, and "Change the sync code" (for example after revoking a personal link); nothing is lost

## 1.13.0
- Manage subscriptions online: Settings → Sync → "Manage subscriptions online" shows a QR code for the page /m of the app's server. There the servers and M3U lists of this device can be added, edited and deleted from anywhere (a phone or PC); the device takes the change at its next sync (about 3 minutes, or right away when the app opens). Everything is encrypted in that page with the sync code before it is sent: the server sees no name, password or link
- "My devices" on the same page: a manager account (name + password) keeps a list of devices (family, friends, customers in other countries) and can give each person their own link with its own password, which opens that one device only. Links can be revoked; the manager sees when a link was last used
- Protect servers with the PIN (Settings → Parental control, also switchable from the online page): adding, editing and deleting servers and adding them from the phone or home network need the parental PIN

## 1.12.2
- Fix: the watch position of films and episodes is kept reliably. "Previous episode" no longer starts from the beginning and "next episode" no longer drops where you were: both continue where that episode was left (a finished one starts again)
- The position is saved every 10 s, on pause, on every episode switch, on Back and when the app goes to the background, and it is never overwritten with "a few seconds in" while the player is still on its way to the saved point (it seeks again when the start seek did not land)

## 1.12.1
- Settings that can never sync (language, layout, display / audio output, external player …) now show a device with a lock instead of the grey struck cloud, so they are no longer mistaken for settings you switched off by hand. The legend above the settings explains all three marks

## 1.12.0
- Connection check (Settings → Connection check): state of this device's network (Wi-Fi / cable / mobile, local IP), ping to the internet (average, jitter, loss, first connection) and to every server, with the Xtream login state and the connections in use (for example 1 / 2)
- Speed tests: internet speed, and speed from your own server (a film of the subscription, or a live channel when there is none), with what the speed is enough for (SD / HD / Full HD / 4K)
- Immediate notice at the top when the device loses its network, the internet does not answer, or the active server does not answer / refuses the login; "Connection restored" when it is back. Tap the notice to open the connection check
- When a channel or film does not play, the player now says the likely cause (no network, no internet, server down, slow internet …)

## 1.11.1
- Choose what syncs: the cloud now sits right after each setting's name (left of it in Arabic). Blue = the same on all your devices; tap it (or press → on the remote, ← in Arabic, then OK) and it turns grey and struck through: that setting stays on this device only and keeps its own value, while the other devices keep theirs. Tap again to share it again (this device's value then goes to the others)
- Settings that always stay on the device (language, layout, display / audio output, external player …) show the grey struck cloud

## 1.11.0
- Silent update in the background: new versions are downloaded in the background (checksum checked) and installed without any question while nobody uses the app: at night or a few seconds after you leave the app, never while something plays or records. Next time you open it, it is already the new version ("Updated to version …")
- Android 12 and newer (phones, Google TV, Android TV 12+): fully silent after allowing "Install unknown apps" for FA IPTV once (Settings → Updates shows a button when it is missing). Android 11 and older / Fire OS: Android always asks; the update is downloaded in advance, so "Update now" installs at once
- Settings → Updates → Update mode: "Silently in the background" (new default), "Download automatically, then install" or "Ask before downloading"
- After an app update the night tasks and reminders are set up again at once

## 1.10.0
- Your account on all devices, like YouTube but without e-mail or password: every installation gets a sync code (Settings → Sync between devices). Servers, profiles, favourites lists, order / names / hidden, watch history, resume points, locks and the settings marked ☁ are kept the same on every device with that code, automatically (a few seconds after a change, every 3 minutes, and when the app comes back to the front)
- End-to-end encrypted (AES-256-GCM, key from the code with PBKDF2): the app's server only stores ciphertext and cannot read anything. No extra account, nothing to set up
- Nothing is lost: changes of different devices are merged item by item, a device that writes at the same time merges again, and the cloud keeps one saved state per day for 60 days (Settings → Sync → Earlier saved states)
- New TV or phone: "I already use FA IPTV on another device" on the welcome screen shows a short code; on the old device Settings → Sync → Link a new device, type it in, and everything comes over. The sync code can also be typed in directly
- Set up from the phone: the welcome screen shows a QR code; scan it, type the Xtream / M3U subscription (or the sync code) on the phone, and the TV signs in by itself. Works over any internet connection, not only the same Wi-Fi, and is encrypted on the phone
- Settings show ☁ in front of every setting that is the same on all your devices and ▢ in front of those that stay on this device (language, layout, display / audio output, external player …); the server editor says that the server is synced
- Home-network sync and the own GitHub repository keep working as before (Settings → Sync → Advanced)

## 1.9.4
- Faster channel zapping: the first picture of a live channel appears up to a few seconds sooner (recovery-point I-frames of TV streams are accepted as start points; follows the "Fast channel start" setting), the last picture stays on screen until the next channel shows (no black flash), and the pause before a new channel opens is 250 ms instead of 400 ms (also changed once for everyone still on the old default)
- Faster start: no fixed wait on the start screen any more, the small data files are read in parallel, timers and statistics start off the main thread, the network stack warms up in the background
- App code is compiled ahead of time when the app is installed or updated (baseline profile): quicker start, scrolling and player opening, especially on TV sticks

## 1.9.3
- Dark / night mode, real fix: text and icons without their own colour were drawn in Compose's default content colour (black) on the dark backgrounds. The whole app now gets the palette's text colour from the theme, so every screen, list, card and field is white-on-dark with full contrast
- Dark mode text one weight heavier (light text on dark looks thinner and blooms on TV panels), never thinner than regular
- "Red" palette: focus colour lighter with black text (was white on red, contrast 3.5:1, now 7.6:1)
- Clock date no longer faded; the smallest labels (9–10 sp) raised to 11 sp

## 1.9.2
- Dashboard: refresh button and automatic refresh every 5 minutes with a countdown (data only, no page reload: typing and unsaved control settings are never lost; waits while typing; can be switched off)
- Dashboard: app errors with details (message, stack trace, the last log lines before the error, version, device, first/last time, count), grouped per distinct error, "copy for analysis" button, mark as solved / delete
- App sends error details (redacted: no passwords, logins, e-mail or IP addresses) about a minute after an error, or at the next start after a crash — only when anonymous statistics are on
- Dashboard becomes a control center: overview per app (active users, errors, latest release and downloads, share on the latest version, CI, open PRs), alerts with phone push, daily trend charts, device details, system health and an audit log, stronger login protection

## 1.9.1
- Dark / night mode: every dialog has a solid background in the palette's colours with full-contrast title, text and input fields (was pale with white text, hard to read); thin outline so dialogs stand out on the TV; system "force dark" switched off for the app windows
- Button names under focused icon buttons (e.g. the QR button in text dialogs) are no longer cut off: placed below the button, or above / kept on screen when there is no room

## 1.9.0
- Shared developer dashboard for all apps (Cloudflare Worker + D1, folder dashboard/): active users per day / week / month, versions, devices, countries, languages, errors; message to users, forced update, feature switches, block a device
- App side: anonymous statistics (random id, version, device type/model, Android version, app language, error count) — can be switched off in Settings → About; messages, forced update and block from the dashboard

## 1.8.1
- QR text input window fits every screen: QR beside the explanation, nothing cut off (scrolls if needed)
- Update window with long notes: notes scroll (also with ▲ ▼), the buttons always stay visible, Install has the focus
- Movie / series player smaller (title, progress bar, buttons); "more" is now a light see-through list at the side without darkening the picture
- Releases are published automatically after every merge that raises the version

## 1.8.0
- Live page: soft lines also between the groups; lower rows in both lists
- Movie / series player: title = series + season · episode (aligned by its language), progress bar with the percent running inside and the time above the knob (◀ ▶ preview, held = faster), smaller buttons, "more" as small half-transparent tiles with clear icons
- Series: "skip intro" in the first 2 minutes (learns where the intro ends from your own seeking), "next episode in N s" with OK = now / Back = stay, audio and subtitle language kept per series
- Subtitles from OpenSubtitles (search for the film / episode, AR / DE first), size, distance and background adjustable
- Channels that do not work: checked every night (favourites and recent), struck through and skipped while zapping, or replaced by another version; cleared as soon as they play again
- Channel in the corner (muted, swap with one button)
- Screen saver after N idle minutes: clock, date + Hijri, weather (Open-Meteo), prayer times from the mosque's Mawaqit page or calculated (Aladhan / Diyanet), slight movement against burn-in
- Home row "for this time of day" per profile
- Earlier saved states: every change on GitHub is a dated backup; go back to any day
- Subscription warning N days before the end; servers compared in the statistics (success rate, start time, broken channels)
- Pictures cached in app storage (400 MB) so they appear at once after restarts

## 1.7.0
- Back from the full-screen player the cursor returns to the channel watched last (also after zapping) — repeated until it really has the focus; same for movies / series posters
- Soft lines between the channels (rows)
- Movie / series player like YouTube: title + episode on top, progress with percent and remaining time, only close · previous · play/pause · next · more; the other functions as tiles under "more"; technical info kept
- Fast start: only the saved lists are read at start; downloading, programme data and update check run in the background (update window appears by itself)
- Exit confirmation
- Quality dialog: explains when a stream has only one picture size and offers the channel's other versions (FHD / HD / SD) — the real way to change quality on IPTV

## 1.6.2
- Live page columns follow the reading direction (Arabic: side bar right, then groups, channels, picture + programme); rows inside stay left-to-right
- Back from the full-screen player: same group, same scroll position, cursor on the channel it was on (also movies / series)
- Long press on OK (0.5 s) works on every remote and never opens the item; the menu that opens does not receive that press
- Player info bar: logo far left with the channel number centred below, clock and date centred
- Programme and channel menus centred, each text in its own direction

## 1.6.1
- Fix: crash while moving through the settings (focusRestorer on a list whose content changes) — own cursor memory instead
- Settings remember the cursor per topic; first time on the top row. Back to the side bar lands on "Settings" (the open page), not the nearest entry
- Everywhere: lists start on their first item and later return to the last used one (groups, channels, movies, series, settings)
- Scrolling names follow their language: English runs to the left, Arabic to the right; Arabic names right-aligned, others left
- Live page: always left-to-right (number · logo · name; group name left, count right), columns 30 / 30 / 40 %, live picture takes the upper half of the third column
- Player info bar: texts and technical chips centred

## 1.6.0
- Live page in three columns: groups 30 % · channels 40 % · live picture of the focused channel + programme 30 % (picture starts after 0.8 s rest, sound optional)
- Long names scroll (marquee) while focused: groups, channels, now-playing, movies, series, episodes, rail, in-player lists, info bar
- Cursor memory: entering the channel list goes to its top (new group) or back to where it was in that group; coming back to the groups lands on the current group
- Settings rebuilt: main topics with icon and hint on the left, their settings on the right (phone: topics first, then the page)
- Font thickness (light … bold) and width (narrow / normal / wide)
- Every button shows its name while focused (can be turned off)
- Players always left-to-right (also with Arabic UI)

## 1.5.0
- Settings lists open with the cursor on the current choice
- New palettes: high contrast, graphite grey, ocean, forest green, night purple; brighter secondary text in all palettes
- Theme "by sun": light from sunrise to sunset, dark after (NOAA calculation, place from time zone or own coordinates)
- Numbers in settings chosen freely (−/+, ◀ ▶ held = fast, slider, quick values, typed in) instead of fixed lists
- Text fields on TV: up/down and "Done" leave the field (Save / Cancel reachable with the remote)
- Sync: repository also from a pasted link; clear reason for HTTP 404/403 (repository missing / token without access / read-only)
- Statistics page: watch time per channel / title / profile / server, data received / sent / total, logins, list updates, subscription end and connections, library counts, top lists, device info
- Guide: focused programme shown in full at the top (scrolling title and description), titles scroll in the grid, OK opens a dialog with all details and actions (details were empty before)
- Player info bar keeps its size while zapping

## 1.4.0
- Fix: with Arabic the app hung on Android 7–12 (1.3 changed the activity configuration → endless recreate). Configuration is no longer touched; numbers in texts are inserted as %s (Latin digits)
- Every text field has a QR button: scan with the phone, type there, text lands on the TV (one-time code, home network only)
- Servers belong to a profile (or to all profiles); each profile sees its own servers, lists and favourites
- Restore from the cloud (GitHub, encrypted): after reinstalling, enter the restore key (or repo/token/pass phrase) → servers, profiles, lists, favourites, progress and settings come back; fresh installs take the cloud copy as it is
- Shared settings are synced too (device-only ones like layout, AFR, passthrough stay local)
- DNS: a name unknown everywhere (NXDOMAIN) is logged once and not looked up again for a minute

## 1.3.0
- Arabic UI works again: the app locale was stored as "ar-u-nu-latn", which Android 13+ rejects; now plain "ar" with Latin digits applied separately (old value is repaired at start)
- Higher-contrast colours (dark and light), text size option (normal / large / extra large)
- Language / country filter per account (multi-select with group counts, keep-unknown option); filtered in memory, lists and search get lighter
- Player: fixed-width info chips and buttons with tabular digits — nothing jitters any more
- Last channel (button or key 0), live pause / time shift (1–5 min memory) with "back to live"
- Multi-view 2 / 4 channels (sound on focused picture, OK = full screen)
- Automatic alternative source after repeated failure (same channel FHD → HD → SD, best quality score first)
- Audio: night mode and volume levelling (DynamicsProcessing, Android 9+), Dolby/DTS passthrough (VLC)
- Per-channel quality report (score, start time, stalls, errors, bitrate) in the channel menu

## 1.2.2
- GitHub sync ran network calls on the UI thread (NetworkOnMainThreadException, shown as "null"): now on IO, clearer errors (401/403/404)
- Account form: connection test (system DNS, Cloudflare, Google, Quad9, HTTP + Xtream login); DoH failures are logged

## 1.2.1
- Removed USE_FULL_SCREEN_INTENT (Play Protect heuristics); reminders use a normal high-priority notification
- USE_EXACT_ALARM (reserved for alarm/calendar apps) replaced by SCHEDULE_EXACT_ALARM with inexact fallback

## 1.2.0
- Background library refresh every 1/3/6/12/24 h with a corner progress badge (position, size, colour, opacity, hide)
- SmartDns: system DNS with automatic DNS-over-HTTPS fallback (Cloudflare, Google, Quad9) or a fixed choice; fixes UnknownHostException for servers blocked by provider DNS; VLC gets the resolved IP
- Grid EPG (channels × time, shift by hour, groups), programme actions: watch, replay, remind, open at start, record
- Reminders and automatic channel start (exact alarms, re-armed after reboot, in-app dialog or notification)
- Player: German date/time (24/12 h, seconds, formats), tabular digits, real receive/send speed (TrafficStats), clock in channel list
- Automatic display refresh rate (50/60 Hz) with fallback for live TV
- Move to top/bottom for groups, channels, films and series; order inside film/series categories
- VOD: read-ahead up to 4 min, back buffer, thin progress line, time/resolution/speeds in the control bar

## 1.1.0
- Profiles (YouTube-like picker at start), optional profile PIN, kids profile with a parents' whitelist (categories and single channels)
- Several named favourites lists per profile and account; move/sort lists and channels; rename and hide channels and categories; reset order
- Encrypted sync (AES-256-GCM, PBKDF2) of accounts, profiles, lists, order, names and history: home network (mDNS + direct exchange) and a private GitHub repository
- Player rebuilt: engine abstraction with ExoPlayer and libVLC (LGPL), automatic fallback to VLC per channel, de-interlacing, quality presets (auto/max/1080/720/480/360) and stream variants
- Zapping with debounce (saves connections), number entry, transparent in-player channel list (categories + channels), configurable info bar with resolution, fps, codecs, real stream rate, network estimate and data used
- Up/Down switch channels even while the control bar is visible; touch: swipe to zap, double-tap to seek
- Remote: focus enters lists at the first visible item; game-pad A/Y keys
- New colour palettes (calm navy + teal default, charcoal + gold, graphite + red), softer light theme, clearer dark theme; teal logo
- Arabic UI always with Western digits
- QR code for the phone page; account card buttons work with remote and touch
- Speed: binary library cache, background search index, per-ABI APKs (updater picks the right one), profile installer

## 1.0.0
- IPTV player for phones, tablets, Android TV, Google TV and Fire TV (Android 7.0+ / Fire OS 6+)
- Xtream Codes login (account info, expiry, connections) and M3U/M3U8 playlists (link or file); get.php links are detected as Xtream
- Live TV with categories, favorites, recently watched, channel zapping, programme guide (Xtream EPG or XMLTV)
- Catch-up / replay (Xtream timeshift and the common M3U catch-up types)
- Movies and series with posters, details, seasons, continue watching, next episode
- Media3 ExoPlayer: audio/subtitle/quality tracks, picture size, speed, picture-in-picture, external player (VLC, MX…)
- Recording of live channels (now or scheduled from the guide)
- Multiple accounts, parental PIN with locked categories (adult categories locked automatically)
- Search across channels, movies and series (Arabic-aware)
- In-app updates via GitHub Releases (same signature, installs over the old version, data kept)
- Splash with progress, version sash on the icon, Arabic (RTL) / English / German, light and dark
- Add accounts from the phone over the home network; live error log in the browser
