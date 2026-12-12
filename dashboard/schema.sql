-- One row per installed app on one device (random id, no personal data)
CREATE TABLE IF NOT EXISTS devices (
  app TEXT NOT NULL, id TEXT NOT NULL,
  first_seen INTEGER NOT NULL, last_seen INTEGER NOT NULL,
  ver TEXT, build INTEGER, kind TEXT, model TEXT, android TEXT, lang TEXT, country TEXT,
  errors INTEGER DEFAULT 0, starts INTEGER DEFAULT 0, blocked INTEGER DEFAULT 0, note TEXT,
  PRIMARY KEY (app, id)
);
-- Which devices were active on which day (daily / weekly / monthly active users, history)
CREATE TABLE IF NOT EXISTS daily (
  day TEXT NOT NULL, app TEXT NOT NULL, id TEXT NOT NULL,
  PRIMARY KEY (day, app, id)
);
CREATE INDEX IF NOT EXISTS daily_app ON daily (app, day);
-- Remote control per app: message, minimum build, feature switches
CREATE TABLE IF NOT EXISTS config (
  app TEXT PRIMARY KEY, json TEXT NOT NULL, updated INTEGER NOT NULL
);
-- Error reports from the apps, grouped: one row per distinct error (same place + same message) per app.
-- Message and stack are already redacted on the device (no personal data, no credentials).
CREATE TABLE IF NOT EXISTS issues (
  app TEXT NOT NULL, hash TEXT NOT NULL,
  first_seen INTEGER NOT NULL, last_seen INTEGER NOT NULL, count INTEGER NOT NULL DEFAULT 1,
  level TEXT, tag TEXT, msg TEXT, stack TEXT, ctx TEXT, at TEXT,
  ver TEXT, build INTEGER, kind TEXT, model TEXT, android TEXT, device TEXT,
  resolved INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (app, hash)
);
CREATE INDEX IF NOT EXISTS issues_last ON issues (app, last_seen);
-- Per app and day: pings, new devices, error reports (trend charts, spike alerts)
CREATE TABLE IF NOT EXISTS app_daily (
  day TEXT NOT NULL, app TEXT NOT NULL,
  pings INTEGER NOT NULL DEFAULT 0, new_dev INTEGER NOT NULL DEFAULT 0, reports INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, app)
);
-- Which devices had at least one error on which day (error-free device rate)
CREATE TABLE IF NOT EXISTS err_daily (
  day TEXT NOT NULL, app TEXT NOT NULL, id TEXT NOT NULL,
  PRIMARY KEY (day, app, id)
);
-- What the admin changed and when (config, block, issues, logins). No IP addresses.
CREATE TABLE IF NOT EXISTS audit (
  t INTEGER NOT NULL, action TEXT NOT NULL, app TEXT, detail TEXT
);
CREATE INDEX IF NOT EXISTS audit_t ON audit (t);
-- Small key/value store: GitHub cache, last hourly check, session generation, sent notifications
CREATE TABLE IF NOT EXISTS meta (
  k TEXT PRIMARY KEY, v TEXT, t INTEGER NOT NULL
);
-- Failed tries per hashed address and 15-minute window for /m and licences (the address itself is never stored)
CREATE TABLE IF NOT EXISTS throttle (
  k TEXT PRIMARY KEY, n INTEGER NOT NULL, until INTEGER NOT NULL
);
-- Admin sessions (see auth.js): id = SHA-256 of the random cookie token (the token itself is never stored).
-- country / ua = what the panel shows in "signed-in devices" (no IP address).
CREATE TABLE IF NOT EXISTS sess (
  id TEXT PRIMARY KEY, created INTEGER NOT NULL, seen INTEGER NOT NULL, country TEXT, ua TEXT, mfa INTEGER NOT NULL DEFAULT 0
);
-- Failed admin logins per keyed hash of the address (k = "ip:…") with growing lock times (lv),
-- plus one row per hour for all addresses together (k = "all:<hour>", alert on many failures)
CREATE TABLE IF NOT EXISTS login_guard (
  k TEXT PRIMARY KEY, n INTEGER NOT NULL, lv INTEGER NOT NULL DEFAULT 0, until INTEGER NOT NULL, last INTEGER NOT NULL
);
-- FA IPTV cloud sync: one encrypted document per sync code (the id is derived from the code on the device,
-- the server never sees the code or the content). rev = optimistic concurrency.
CREATE TABLE IF NOT EXISTS vault (
  id TEXT PRIMARY KEY, rev INTEGER NOT NULL, data TEXT NOT NULL, created INTEGER NOT NULL, updated INTEGER NOT NULL
);
-- The last state of every day for 60 days ("earlier saved states", nothing is ever lost)
CREATE TABLE IF NOT EXISTS vault_hist (
  id TEXT NOT NULL, day TEXT NOT NULL, t INTEGER NOT NULL, data TEXT NOT NULL,
  PRIMARY KEY (id, day)
);
-- Read-once messages for 15 minutes: link a new device, subscription typed on the phone
CREATE TABLE IF NOT EXISTS relay (
  id TEXT PRIMARY KEY, data TEXT NOT NULL, until INTEGER NOT NULL
);
-- FA IPTV online subscription management (page /m, see manage.js). Manager accounts: auth = SHA-256 of a proof the
-- browser derives from the password (PBKDF2 with this salt), data = the manager's device list, encrypted in the browser.
CREATE TABLE IF NOT EXISTS mgr (
  user TEXT PRIMARY KEY, salt TEXT NOT NULL, auth TEXT NOT NULL, rev INTEGER NOT NULL, data TEXT NOT NULL,
  created INTEGER NOT NULL, updated INTEGER NOT NULL
);
-- Personal links of a manager: data = one device's sync code, encrypted with a key from the link key (#fragment,
-- never sent) and the link's password; auth = SHA-256 of the proof from the same derivation.
CREATE TABLE IF NOT EXISTS share (
  id TEXT PRIMARY KEY, owner TEXT NOT NULL, auth TEXT NOT NULL, data TEXT NOT NULL, created INTEGER NOT NULL, used INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS share_owner ON share (owner);
-- Per-device app licences (see license.js). fp = SHA-256 of the device's hardware fingerprint (computed by the app),
-- alt = the fallback fingerprint (moves the row when the main one changes). Public id FA-XXXX-XXXX = first 8 of fp.
CREATE TABLE IF NOT EXISTS lic_device (
  app TEXT NOT NULL, fp TEXT NOT NULL, alt TEXT, platform TEXT, model TEXT, ver TEXT,
  first INTEGER NOT NULL, seen INTEGER NOT NULL, trial_end INTEGER NOT NULL, blocked INTEGER NOT NULL DEFAULT 0, note TEXT,
  PRIMARY KEY (app, fp)
);
CREATE INDEX IF NOT EXISTS lic_device_alt ON lic_device (app, alt);
-- One seat each: always on exactly one device (fp). key = what the owner types to move it to a new device;
-- moves = JSON list of move times (limit per year). source = code | gift | owner | stripe | crypto | manual.
CREATE TABLE IF NOT EXISTS license (
  id TEXT PRIMARY KEY, app TEXT NOT NULL, fp TEXT NOT NULL, plan TEXT NOT NULL, feats TEXT NOT NULL DEFAULT '[]',
  start INTEGER NOT NULL, end INTEGER NOT NULL, source TEXT NOT NULL, ref TEXT, key TEXT NOT NULL, moves TEXT NOT NULL DEFAULT '[]',
  created INTEGER NOT NULL, revoked INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS license_fp ON license (app, fp);
CREATE UNIQUE INDEX IF NOT EXISTS license_key ON license (app, key);
-- Activation codes: only SHA-256 of the code is stored (the panel shows the codes once, when they are made)
CREATE TABLE IF NOT EXISTS voucher (
  hash TEXT PRIMARY KEY, app TEXT NOT NULL, batch TEXT NOT NULL, days INTEGER NOT NULL, plan TEXT NOT NULL,
  created INTEGER NOT NULL, used_at INTEGER, used_fp TEXT, disabled INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS voucher_batch ON voucher (app, batch);
-- Requests from the app: a longer trial, one more licence move this year
CREATE TABLE IF NOT EXISTS lic_request (
  id INTEGER PRIMARY KEY AUTOINCREMENT, app TEXT NOT NULL, fp TEXT NOT NULL, kind TEXT NOT NULL, msg TEXT,
  t INTEGER NOT NULL, state TEXT NOT NULL, days INTEGER, decided INTEGER
);
CREATE INDEX IF NOT EXISTS lic_request_state ON lic_request (app, state);
-- What happened to a device: trial, licence, extend, move, block (for support and abuse checks)
CREATE TABLE IF NOT EXISTS lic_event (
  t INTEGER NOT NULL, app TEXT NOT NULL, fp TEXT NOT NULL, kind TEXT NOT NULL, detail TEXT
);
CREATE INDEX IF NOT EXISTS lic_event_fp ON lic_event (app, fp, t);
-- Payments (see pay.js). One row per order: a purchase on the /buy page (card via Stripe, crypto, manual transfer),
-- each yearly renewal of a subscription (parent = the first order), or a batch of codes sold (rail codes, no device).
-- amount in the currency's smallest unit (cents). state: open | claimed (buyer says he paid) | paid | refunded | failed | canceled
CREATE TABLE IF NOT EXISTS pay_order (
  id TEXT PRIMARY KEY, app TEXT NOT NULL, fp TEXT, plan TEXT, days INTEGER NOT NULL DEFAULT 0, devices INTEGER NOT NULL DEFAULT 1,
  amount INTEGER NOT NULL, cur TEXT NOT NULL, rail TEXT NOT NULL, state TEXT NOT NULL, created INTEGER NOT NULL, paid_at INTEGER,
  ext_id TEXT, pi TEXT, sub_id TEXT, customer TEXT, email TEXT, lic_id TEXT, parent TEXT, consent_at INTEGER, codes TEXT, note TEXT, country TEXT
);
CREATE INDEX IF NOT EXISTS pay_order_state ON pay_order (app, state, created);
CREATE INDEX IF NOT EXISTS pay_order_ext ON pay_order (ext_id);
CREATE INDEX IF NOT EXISTS pay_order_pi ON pay_order (pi);
CREATE INDEX IF NOT EXISTS pay_order_fp ON pay_order (app, fp);
-- Yearly subscriptions (Stripe): renew by themselves until cancelled (state = Stripe status, cancel_at_end = runs out)
CREATE TABLE IF NOT EXISTS pay_sub (
  id TEXT PRIMARY KEY, app TEXT NOT NULL, fp TEXT NOT NULL, customer TEXT, order_id TEXT, state TEXT NOT NULL,
  cancel_at_end INTEGER NOT NULL DEFAULT 0, period_end INTEGER, created INTEGER NOT NULL, updated INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS pay_sub_fp ON pay_sub (app, fp);
-- Webhook events already handled (Stripe and the crypto gateway send some more than once)
CREATE TABLE IF NOT EXISTS pay_event (id TEXT PRIMARY KEY, t INTEGER NOT NULL);
