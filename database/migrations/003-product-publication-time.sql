-- Record publication times so listings can be sorted by date.
ALTER TABLE product ADD COLUMN created_at DATETIME NULL DEFAULT NULL;
ALTER TABLE product ALTER COLUMN created_at SET DEFAULT CURRENT_TIMESTAMP;
