ALTER TABLE users ADD COLUMN ultrabullet_rating INTEGER NOT NULL DEFAULT 1000;
ALTER TABLE users ADD COLUMN classical_rating INTEGER NOT NULL DEFAULT 1000;
CREATE INDEX IF NOT EXISTS users_ultrabullet_rating_idx ON users(ultrabullet_rating DESC);
CREATE INDEX IF NOT EXISTS users_classical_rating_idx ON users(classical_rating DESC);
