-- OAuth handshake states: one row per sign-in attempt, so a second attempt
-- never overwrites the first one's proof. Each state carries its own return
-- path and expires within 600s; the callback consumes the row atomically
-- (DELETE ... RETURNING) before exchanging the code.
CREATE TABLE IF NOT EXISTS oauth_states (
  state TEXT PRIMARY KEY,
  next TEXT NOT NULL,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);
