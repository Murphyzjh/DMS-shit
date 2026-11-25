<?php
declare(strict_types=1);

ini_set('display_errors', '0');
error_reporting(E_ALL);
require_once __DIR__ . '/../auth.php';
require_once __DIR__ . '/../timing.php';
require_once __DIR__ . '/../product-visibility.php';

/**
 * Shared read-only API helpers.
 * The browse/search pages never write to the database.
 */

function send_json(array $data, int $status = 200): void
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function fail(string $message, int $status = 400, array $extra = []): void
{
    send_json(array_merge(['ok' => false, 'error' => $message], $extra), $status);
}

function param(string $key, string $default = ''): string
{
    return isset($_GET[$key]) ? trim((string) $_GET[$key]) : $default;
}

function int_param(string $key, ?int $default = null): ?int
{
    if (!isset($_GET[$key]) || $_GET[$key] === '') {
        return $default;
    }
    return (int) $_GET[$key];
}

function image_value($path, string $mime = 'image/jpeg'): string
{
    $path = (string) $path;
    if ($path === '') {
        return '';
    }
    // A relative path is served as-is; raw BLOB bytes become a data URI.
    if (preg_match('~^[A-Za-z0-9_./-]+$~', $path) === 1 || str_starts_with($path, 'data:')) {
        return $path;
    }
    $mime = $mime !== '' ? $mime : 'image/jpeg';
    return 'data:' . $mime . ';base64,' . base64_encode($path);
}

function column_exists(PDO $pdo, string $table, string $column): bool
{
    static $cache = [];
    $key = $table . '.' . $column;
    if (array_key_exists($key, $cache)) {
        return $cache[$key];
    }

    // Table and column names are fixed internal strings, never user input.
    $stmt = $pdo->prepare(
        'SELECT COUNT(*) FROM information_schema.COLUMNS
         WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?'
    );
    $stmt->execute([$table, $column]);
    return $cache[$key] = ((int) $stmt->fetchColumn()) > 0;
}

/** Catalogue classification for schemas that store virtual goods by category. */
function catalogue_types(PDO $pdo): array
{
    $type = column_exists($pdo, 'product', 'item_type')
        ? "COALESCE(p.item_type, 'physical')"
        : "CASE WHEN c.name IN ('虚拟物品', 'Digital Materials') THEN 'virtual' ELSE 'physical' END";
    $defaultFulfillment = "CASE WHEN p.requires_shipping = 1 THEN 'meetup' ELSE 'digital' END";
    $fulfillment = column_exists($pdo, 'product', 'fulfillment')
        ? "COALESCE(p.fulfillment, $defaultFulfillment)"
        : $defaultFulfillment;
    return [$type, $fulfillment];
}

set_exception_handler(static function (Throwable $e): void {
    error_log($e->getMessage());
    fail('服务器处理请求时出错。', 500);
});
