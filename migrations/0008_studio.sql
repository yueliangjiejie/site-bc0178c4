-- Separate account sites from the operator's support messages and from the R2 demo.
CREATE TABLE IF NOT EXISTS studio_sites (
  id TEXT PRIMARY KEY,
  owner TEXT NOT NULL,
  notify_email TEXT NOT NULL,
  spec TEXT NOT NULL,
  revision TEXT NOT NULL,
  live INTEGER NOT NULL,
  review TEXT NOT NULL CHECK (review IN ('private','pending','approved','rejected')),
  reviewed_at INTEGER,
  updated INTEGER NOT NULL,
  renew INTEGER NOT NULL DEFAULT 0,
  until_ms INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS studio_by_owner ON studio_sites(owner,updated);
CREATE INDEX IF NOT EXISTS studio_by_review ON studio_sites(review,updated);
CREATE TABLE IF NOT EXISTS studio_inquiries (
  site_id TEXT NOT NULL REFERENCES studio_sites(id) ON DELETE CASCADE,
  id TEXT NOT NULL,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  message TEXT NOT NULL,
  created INTEGER NOT NULL,
  source_hash TEXT NOT NULL,
  delivery TEXT NOT NULL DEFAULT 'pending',
  PRIMARY KEY (site_id,id)
);
CREATE INDEX IF NOT EXISTS studio_expiry ON studio_inquiries(created);
CREATE INDEX IF NOT EXISTS studio_receiver ON studio_inquiries(site_id,created);
CREATE INDEX IF NOT EXISTS studio_throttle ON studio_inquiries(source_hash,created);
