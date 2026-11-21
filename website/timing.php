<?php
/**
 * Shared timing helpers.
 *
 * The course brief asks each operation to display its execution time and
 * requires inserts under 1s and deletes/searches under 2s. Use these helpers
 * around SQL or around a whole PHP action so every module reports the same way.
 */
declare(strict_types=1);

function timing_start(): float
{
    return microtime(true);
}

function timing_ms(float $start): float
{
    return round((microtime(true) - $start) * 1000, 2);
}

function timing_badge(float $ms, float $limitMs = 2000.0, string $label = '查询耗时'): string
{
    $class = $ms <= $limitMs ? 'ok' : 'slow';
    return '<span class="query-time ' . $class . '">'
        . htmlspecialchars($label, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8')
        . ' ' . number_format($ms, 2) . ' ms</span>';
}

function login_query_notice(): string
{
    $milliseconds = $_SESSION['login_query_ms'] ?? null;
    unset($_SESSION['login_query_ms']);
    return $milliseconds === null ? '' : '<p role="status">'
        . timing_badge($milliseconds, 2000.0, '登录查询耗时') . '</p>';
}

/**
 * Run one prepared statement and return [PDOStatement, milliseconds].
 * The measurement covers prepare + execute, not PHP rendering.
 *
 * @return array{0: PDOStatement, 1: float}
 */
function timed_query(PDO $pdo, string $sql, array $params = []): array
{
    $start = microtime(true);
    $stmt = $pdo->prepare($sql);
    $stmt->execute($params);
    return [$stmt, timing_ms($start)];
}
