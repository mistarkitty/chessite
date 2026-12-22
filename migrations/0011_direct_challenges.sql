CREATE TABLE IF NOT EXISTS direct_challenges (
  id TEXT PRIMARY KEY,
  from_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  to_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  time_control TEXT NOT NULL,
  fen TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  match_id TEXT,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_direct_challenges_inbox ON direct_challenges(to_user_id,status,expires_at);
CREATE INDEX IF NOT EXISTS idx_direct_challenges_outgoing ON direct_challenges(from_user_id,created_at);
