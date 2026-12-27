-- Short-lived PKCE state for Telegram OpenID Connect.
-- Rows are deleted on callback and expire after five minutes.
CREATE TABLE IF NOT EXISTS auth_transactions (
  state_hash TEXT PRIMARY KEY,
  nonce TEXT NOT NULL,
  code_verifier TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_auth_transactions_expiry ON auth_transactions(expires_at);
