CREATE TABLE IF NOT EXISTS public_games (
  id TEXT PRIMARY KEY,
  owner_token_hash TEXT NOT NULL,
  game_json TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS public_games_updated_at_idx ON public_games(updated_at DESC);
