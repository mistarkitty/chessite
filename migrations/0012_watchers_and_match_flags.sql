ALTER TABLE matches ADD COLUMN rated INTEGER NOT NULL DEFAULT 1;
CREATE TABLE IF NOT EXISTS match_spectators (
  match_id TEXT NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
  viewer_id TEXT NOT NULL,
  last_seen INTEGER NOT NULL,
  PRIMARY KEY(match_id,viewer_id)
);
CREATE INDEX IF NOT EXISTS idx_match_spectators_last_seen ON match_spectators(match_id,last_seen);
