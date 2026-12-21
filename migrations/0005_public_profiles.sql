ALTER TABLE users ADD COLUMN profile_description TEXT NOT NULL DEFAULT '';
ALTER TABLE users ADD COLUMN country_code TEXT;
ALTER TABLE public_games ADD COLUMN user_id TEXT REFERENCES users(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS public_games_user_created_idx ON public_games(user_id, created_at DESC);
