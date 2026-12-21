CREATE TABLE IF NOT EXISTS public_game_reactions (
  game_id TEXT NOT NULL REFERENCES public_games(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  liked INTEGER NOT NULL DEFAULT 0 CHECK(liked IN (0,1)),
  favorited INTEGER NOT NULL DEFAULT 0 CHECK(favorited IN (0,1)),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (game_id, user_id),
  CHECK (liked=1 OR favorited=1)
);
CREATE INDEX IF NOT EXISTS public_game_reactions_game_idx
  ON public_game_reactions(game_id, liked);