ALTER TABLE users ADD COLUMN playfab_title_id TEXT;
UPDATE users SET playfab_title_id = '13E744' WHERE playfab_id IS NOT NULL AND (playfab_title_id IS NULL OR playfab_title_id = '');
