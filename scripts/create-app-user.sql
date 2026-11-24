-- Create the limited-privilege application account used by PHP.
--
-- Run this once as a MySQL administrator, after importing Project_database.sql.
-- Replace CHANGE_ME with the same password placed in website/api/config.local.php.
--
-- The account intentionally has no CREATE, DROP, ALTER, INDEX, GRANT or
-- FILE privileges. Schema changes and the first import use the admin account.

CREATE USER IF NOT EXISTS 'huishi_app'@'localhost' IDENTIFIED BY 'CHANGE_ME';
CREATE USER IF NOT EXISTS 'huishi_app'@'127.0.0.1' IDENTIFIED BY 'CHANGE_ME';

GRANT SELECT, INSERT, UPDATE, DELETE ON `huishi_en_integrated`.* TO 'huishi_app'@'localhost';
GRANT SELECT, INSERT, UPDATE, DELETE ON `huishi_en_integrated`.* TO 'huishi_app'@'127.0.0.1';

FLUSH PRIVILEGES;
