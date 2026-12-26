ALTER TABLE users ADD COLUMN puzzle_rating INTEGER NOT NULL DEFAULT 1000;
CREATE INDEX IF NOT EXISTS users_puzzle_rating_idx ON users(puzzle_rating DESC);
