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
SELECT rg.user_id,
  CASE
    WHEN json_extract(rg.game_json,'$.timeControl') IN ('30m+1','30m+0','1h+0','inf') THEN 'classical'
    WHEN json_extract(rg.game_json,'$.timeControl') IN ('10s+1','10s+0','30+1','30+0','15+2','15+0','30s+1s','30s+0s','15s+2s','15s+0s') THEN 'ultrabullet'
    WHEN json_extract(rg.game_json,'$.timeControl') IN ('1+0','1+1','2+0','2+1') THEN 'bullet'
    WHEN json_extract(rg.game_json,'$.timeControl') IN ('3+0','3+2','5+0','5+3') THEN 'blitz'
    WHEN json_extract(rg.game_json,'$.timeControl') IN ('10+0','10+5','15+10') THEN 'rapid'
  END,
  CAST(CASE
    WHEN json_extract(rg.game_json,'$.white')=u.username THEN json_extract(rg.game_json,'$.whiteElo')
    ELSE json_extract(rg.game_json,'$.blackElo')
  END AS INTEGER),
  rg.created_at,
  'ranked_game_backfill'
FROM ranked_games rg
JOIN users u ON u.id=rg.user_id
WHERE json_extract(rg.game_json,'$.timeControl') IN (
  '30m+1','30m+0','1h+0','inf',
  '10s+1','10s+0','30+1','30+0','15+2','15+0','30s+1s','30s+0s','15s+2s','15s+0s',
  '1+0','1+1','2+0','2+1','3+0','3+2','5+0','5+3','10+0','10+5','15+10'
)
AND json_extract(rg.game_json,'$.whiteElo') IS NOT NULL
AND json_extract(rg.game_json,'$.blackElo') IS NOT NULL;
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
