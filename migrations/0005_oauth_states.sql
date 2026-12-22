-- One row per outstanding Google sign-in attempt. `state` is the random
-- one-time value ("attemptId.token") that Google echoes back; `browser` is
-- the value of that attempt's own short-lived HttpOnly browser cookie, so a
-- state is only ever exchanged with the browser it was minted for; `next` is
-- the validated return path, which travels in its own cookie. authCallback
-- deletes the row atomically before the code exchange, so each state is
-- consumed exactly once, and rows past expires_at (the ten-minute handshake
-- window) are refused and swept.
CREATE TABLE IF NOT EXISTS oauth_states (
  state TEXT PRIMARY KEY,
  next TEXT NOT NULL,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  browser TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_oauth_states_expires ON oauth_states(expires_at);
