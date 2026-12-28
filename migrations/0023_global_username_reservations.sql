CREATE TABLE IF NOT EXISTS username_reservations (
  username TEXT PRIMARY KEY COLLATE NOCASE,
  reservation_token TEXT NOT NULL UNIQUE,
  expires_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS username_reservations_expiry_idx
  ON username_reservations(expires_at);
