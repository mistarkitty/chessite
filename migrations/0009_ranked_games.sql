CREATE TABLE IF NOT EXISTS ranked_games (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  match_id TEXT NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
  game_json TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  UNIQUE(user_id, match_id)
);
CREATE INDEX IF NOT EXISTS ranked_games_user_created_idx ON ranked_games(user_id, created_at DESC);
