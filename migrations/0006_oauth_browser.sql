-- Bind each OAuth handshake state to its own browser proof: the row stores
-- the random per-browser token that issued it, and the callback requires the
-- same token's cookie before it accepts the state, so a callback link played
-- back from another browser signs nobody in.
ALTER TABLE oauth_states ADD COLUMN browser TEXT NOT NULL DEFAULT '';
