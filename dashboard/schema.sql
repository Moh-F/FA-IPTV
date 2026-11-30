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
-- Failed logins per hashed address and 15-minute window (the address itself is never stored)
CREATE TABLE IF NOT EXISTS throttle (
  k TEXT PRIMARY KEY, n INTEGER NOT NULL, until INTEGER NOT NULL
);
