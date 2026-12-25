# Privacy (FA IPTV)

- No tracking of what you watch, no advertising, no accounts with us.
- Your IPTV logins, favorites, history and settings are stored only on your device (app-private storage, not included in Android backups). If you make a backup file, they are also in an encrypted file in the Download folder of the device (`MohApps`); only your sync code opens it, and it stays there until you delete it.
- The app connects only to: the IPTV servers you enter, image/EPG addresses from your playlist, GitHub (update check) and, if statistics are on, the developer dashboard.
- The error log is kept on the device. Passwords, usernames in stream links, e-mail and IP addresses are removed before writing.
- Optional anonymous statistics (on by default, Settings → About): a random id, app version, device type/model, Android version, app language, the number of errors and error details (message, technical stack trace and the last log lines before the error, already redacted as above). On Android 11+ this includes a freeze or a sudden end of the previous run. Sent to the developer's dashboard (Cloudflare); the IP address is not stored, only the country. Error details are deleted after 90 days.
- The optional home-network page is off by default, works only from private IP ranges and needs a one-time token.
- FA IPTV does not provide any channels or media; you are responsible for the content of your own subscription.
