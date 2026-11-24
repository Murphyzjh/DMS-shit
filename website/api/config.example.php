<?php
/**
 * Local-only database credentials for the application account.
 *
 * Copy this file to config.local.php and fill in the password of the
 * limited-privilege MySQL account. config.local.php is ignored by Git.
 *
 * The app account should only have SELECT, INSERT, UPDATE and DELETE on the
 * project schema; schema changes and the first import must use an admin
 * account.
 */
return [
    'user' => 'huishi_app',
    'pass' => 'CHANGE_ME',
];
