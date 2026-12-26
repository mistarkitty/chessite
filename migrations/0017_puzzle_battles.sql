ALTER TABLE users ADD COLUMN puzzle_battle_rating INTEGER NOT NULL DEFAULT 1000;
ALTER TABLE users ADD COLUMN puzzle_battle_wins INTEGER NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN puzzle_battle_losses INTEGER NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN puzzle_battle_draws INTEGER NOT NULL DEFAULT 0;
CREATE INDEX IF NOT EXISTS users_puzzle_battle_rating_idx ON users(puzzle_battle_rating DESC);
