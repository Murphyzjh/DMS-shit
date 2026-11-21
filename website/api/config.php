<?php
/**
 * Shared database defaults for the web pages and APIs.
 * HUISHI_DB_DSN, HUISHI_DB_USER and HUISHI_DB_PASSWORD override these defaults.
 *
 * Keep real passwords out of the repository.
 */
return [
    'host'    => '127.0.0.1',
    'port'    => 3306, // reserved port; align with XAMPP or the local MySQL instance
    'name'    => 'huishi_en_integrated', // shared database name for all PHP modules
    'user'    => 'root',
    'pass'    => '',
    'charset' => 'utf8mb4',
];
