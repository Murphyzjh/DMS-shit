<?php
/**
 * Shared database defaults for the web pages and APIs.
 *
 * The application account is intentionally NOT the MySQL administrator.
 * It only receives SELECT / INSERT / UPDATE / DELETE on the project schema.
 * Local credentials belong in config.local.php (ignored by Git).
 *
 * HUISHI_DB_DSN, HUISHI_DB_USER and HUISHI_DB_PASSWORD override these values.
 */
$config = [
    'host'    => '127.0.0.1',
    'port'    => 3306,
    'name'    => 'huishi_en_normalized',
    'user'    => 'huishi_app',
    'pass'    => '',
    'charset' => 'utf8mb4',
];

$local = __DIR__ . '/config.local.php';
if (is_file($local)) {
    $override = require $local;
    if (is_array($override)) {
        $config = array_merge($config, $override);
    }
}

return $config;
