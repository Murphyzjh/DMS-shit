<?php
/**
 * Read-only database configuration for api/products.php and api/product.php.
 *
 * Fill in the shared database name when the schema and sample data are ready.
 * The browse/search pages fall back to demo data while this is empty or the
 * API is unreachable, so the static site keeps working.
 *
 * Keep real passwords out of the repository.
 */
return [
    'host'    => '127.0.0.1',
    'port'    => 3306, // reserved port; align with XAMPP or the local MySQL instance
    'name'    => 'huishi', // shared database name; auth.php also defaults to huishi
    'user'    => 'root',
    'pass'    => '',
    'charset' => 'utf8mb4',
];
