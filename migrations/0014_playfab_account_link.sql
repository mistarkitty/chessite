ALTER TABLE users ADD COLUMN playfab_id TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS users_playfab_id_idx ON users(playfab_id) WHERE playfab_id IS NOT NULL;
