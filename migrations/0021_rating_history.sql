CREATE TABLE IF NOT EXISTS rating_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT NOT NULL,
  category TEXT NOT NULL CHECK(category IN ('rapid','blitz','bullet','ultrabullet','classical')),
  rating INTEGER NOT NULL,
  recorded_at INTEGER NOT NULL,
  source TEXT NOT NULL DEFAULT 'ranked_game',
  FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS rating_history_user_category_time_idx
  ON rating_history(user_id, category, recorded_at);
INSERT INTO rating_history(user_id,category,rating,recorded_at,source)
SELECT id,'rapid',rapid_rating,CAST(strftime('%s','now') AS INTEGER)*1000,'baseline' FROM users
UNION ALL
SELECT id,'blitz',blitz_rating,CAST(strftime('%s','now') AS INTEGER)*1000,'baseline' FROM users
UNION ALL
SELECT id,'bullet',bullet_rating,CAST(strftime('%s','now') AS INTEGER)*1000,'baseline' FROM users
UNION ALL
SELECT id,'ultrabullet',ultrabullet_rating,CAST(strftime('%s','now') AS INTEGER)*1000,'baseline' FROM users
UNION ALL
SELECT id,'classical',classical_rating,CAST(strftime('%s','now') AS INTEGER)*1000,'baseline' FROM users;
