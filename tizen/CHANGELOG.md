# Changelog (Samsung Tizen)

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
