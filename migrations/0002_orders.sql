-- The checkout orders the Worker writes when a signed-in buyer is sent to the
-- provider's hosted checkout, and the processed-event ledger that makes the
-- payment webhook idempotent (a replayed event is skipped, not re-applied).
CREATE TABLE IF NOT EXISTS shipsite_orders (
  id TEXT PRIMARY KEY,
  session_id TEXT,
  order_id TEXT,
  user_sub TEXT NOT NULL,
  user_email TEXT,
  tier TEXT NOT NULL,
  product_id TEXT,
  status TEXT NOT NULL,
  amount_usd REAL,
  ref TEXT,
  offer TEXT,
  moment TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_shipsite_orders_sub ON shipsite_orders(user_sub, status);
CREATE INDEX IF NOT EXISTS idx_shipsite_orders_session ON shipsite_orders(session_id);
CREATE INDEX IF NOT EXISTS idx_shipsite_orders_order ON shipsite_orders(order_id);

CREATE TABLE IF NOT EXISTS shipsite_webhook_events (
  id TEXT PRIMARY KEY,
  event_type TEXT,
  received_at TEXT NOT NULL
);
