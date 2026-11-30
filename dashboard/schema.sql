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
