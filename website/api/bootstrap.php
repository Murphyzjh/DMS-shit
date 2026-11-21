<?php
declare(strict_types=1);

ini_set('display_errors', '0');
error_reporting(E_ALL);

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

function db(): PDO
{
    static $pdo = null;
    if ($pdo instanceof PDO) {
        return $pdo;
    }

    $config = require __DIR__ . '/config.php';
    if (empty($config['name'])) {
        fail('数据库尚未配置，请先在 api/config.php 填写库名。', 500);
    }

    $dsn = sprintf(
        'mysql:host=%s;port=%d;dbname=%s;charset=%s',
        $config['host'],
        (int) $config['port'],
        $config['name'],
        $config['charset'] ?? 'utf8mb4'
    );

    try {
        $pdo = new PDO($dsn, $config['user'], $config['pass'], [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES => false,
        ]);
    } catch (Throwable $e) {
        fail('数据库连接失败。', 500);
    }

    return $pdo;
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

set_exception_handler(static function (Throwable $e): void {
    fail('服务器处理请求时出错。', 500);
});
