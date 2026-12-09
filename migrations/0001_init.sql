-- The site's own D1 schema: sessions, entitlements, cloud proposals, saved
-- plans, the Studio contact inbox and the site's event log.
CREATE TABLE IF NOT EXISTS shipsite_sessions (
  id TEXT PRIMARY KEY,
  token_hash TEXT NOT NULL UNIQUE,
  user_sub TEXT NOT NULL,
  user_email TEXT,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_shipsite_sessions_expires ON shipsite_sessions(expires_at);

CREATE TABLE IF NOT EXISTS shipsite_entitlements (
  id TEXT PRIMARY KEY,
  user_sub TEXT NOT NULL,
  plan TEXT NOT NULL,
  status TEXT NOT NULL,
  current_period_end TEXT,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_shipsite_entitlements_user ON shipsite_entitlements(user_sub, updated_at);

CREATE TABLE IF NOT EXISTS cloud_proposals (
  id TEXT PRIMARY KEY,
  user_sub TEXT NOT NULL,
  brief TEXT NOT NULL,
  answer TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_cloud_proposals_user ON cloud_proposals(user_sub, created_at);

CREATE TABLE IF NOT EXISTS saved_plans (
  id TEXT PRIMARY KEY,
  user_sub TEXT NOT NULL,
  name TEXT,
  title TEXT,
  payload TEXT,
  data TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_saved_plans_user ON saved_plans(user_sub, created_at);

CREATE TABLE IF NOT EXISTS shipsite_contact_messages (
  id TEXT PRIMARY KEY,
  path TEXT,
  payload TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS shipsite_events (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  path TEXT,
  props TEXT,
  occurred_at TEXT NOT NULL,
  sid TEXT
);
CREATE INDEX IF NOT EXISTS idx_shipsite_events_name ON shipsite_events(name, occurred_at);
