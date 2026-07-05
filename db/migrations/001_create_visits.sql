CREATE TABLE IF NOT EXISTS visits (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ip TEXT DEFAULT '',
  ip_hash TEXT NOT NULL,
  country TEXT DEFAULT '',
  city TEXT DEFAULT '',
  path TEXT NOT NULL DEFAULT '/',
  referer TEXT DEFAULT '',
  user_agent TEXT DEFAULT '',
  language TEXT DEFAULT '',
  screen_size TEXT DEFAULT '',
  is_bot INTEGER DEFAULT 0,
  duration INTEGER DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_visits_path ON visits(path);
CREATE INDEX IF NOT EXISTS idx_visits_country ON visits(country);
CREATE INDEX IF NOT EXISTS idx_visits_created_at ON visits(created_at);
CREATE INDEX IF NOT EXISTS idx_visits_ip_hash ON visits(ip_hash);
