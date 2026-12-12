-- 0003: cloud expand metering (plan/backend-contract.md).
-- usage_counters counts the metered cloud documents: 免登录按天（period = anon:YYYY-MM-DD），
-- 登录账户按月（period = YYYY-MM）。documents stores each generated document so its
-- owner can fetch it again at GET /api/expand/:id (owner-only).
CREATE TABLE IF NOT EXISTS usage_counters (
  visitor_id TEXT NOT NULL DEFAULT '',
  account_id TEXT NOT NULL DEFAULT '',
  period TEXT NOT NULL,
  used INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (visitor_id, account_id, period)
);
CREATE INDEX IF NOT EXISTS idx_usage_counters_period ON usage_counters (period);

CREATE TABLE IF NOT EXISTS documents (
  id TEXT PRIMARY KEY,
  account_id TEXT,
  visitor_id TEXT,
  text TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_documents_account ON documents (account_id, created_at);
