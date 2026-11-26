<?php
declare(strict_types=1);

function db(): PDO
{
    static $connection;
    if ($connection === null) {
        $config = require __DIR__ . '/api/config.php';
        $dsn = getenv('HUISHI_DB_DSN') ?: sprintf(
            'mysql:host=%s;port=%d;dbname=%s;charset=%s',
            $config['host'], $config['port'], $config['name'], $config['charset']
        );
        $user = getenv('HUISHI_DB_USER');
        $password = getenv('HUISHI_DB_PASSWORD');
        $connection = new PDO(
            $dsn,
            $user === false ? $config['user'] : $user,
            $password === false ? $config['pass'] : $password,
            [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
             PDO::ATTR_EMULATE_PREPARES => false]
        );
    }
    return $connection;
}

function startAuth(): void
{
    session_name('huishi_session');
    session_start([
        'use_strict_mode' => 1,
        'use_only_cookies' => 1,
        'cookie_httponly' => true,
        'cookie_secure' => !empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off',
        'cookie_samesite' => 'Lax',
    ]);
    header('Cache-Control: no-store');
}

function currentUser(): ?array
{
    if (!isset($_SESSION['user_id'], $_SESSION['user_email'])) {
        return null;
    }
    $query = db()->prepare('SELECT user_id, nickname, role FROM `user` WHERE user_id = ? AND email = ? AND status = ?');
    $query->execute([$_SESSION['user_id'], $_SESSION['user_email'], 'active']);
    $user = $query->fetch();
    if (!$user) {
        unset($_SESSION['user_id'], $_SESSION['user_email']);
        return null;
    }
    return $user;
}

function redirect(string $destination): never
{
    header('Location: ' . $destination, true, 303);
    exit;
}

function csrfToken(): string
{
    return $_SESSION['csrf'] ??= bin2hex(random_bytes(32));
}

function requireCsrf(): void
{
    if (!isset($_SESSION['csrf']) || !hash_equals($_SESSION['csrf'], post('csrf'))) {
        http_response_code(403);
        exit('表单已失效，请返回页面刷新后重试。');
    }
}

function post(string $field): string
{
    return is_string($_POST[$field] ?? null) ? $_POST[$field] : '';
}

function escape(string $value): string
{
    return htmlspecialchars($value, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
}

function validAccountId(string $id): bool
{
    return preg_match('/\A[1-9][0-9]{0,9}\z/', $id) === 1 && (int) $id <= 2147483647;
}

function validNewPassword(string $password): bool
{
    return strlen($password) >= 8 && strlen($password) <= 72 && !str_contains($password, "\0");
}

function createAccount(?int $id, string $nickname, string $email, string $password, string $role): void
{
    $connection = db();
    $connection->beginTransaction();
    try {
        if ($id === null) {
            // `user.user_id` is not AUTO_INCREMENT in the shared schema, so the
            // next identifier is allocated under a row lock. The unique email
            // constraint still protects against a duplicate registration.
            $lastStatement = $connection->query('SELECT user_id FROM `user` ORDER BY user_id DESC LIMIT 1 FOR UPDATE');
            $id = ((int) $lastStatement->fetchColumn()) + 1;
        }
        $insert = $connection->prepare(
            'INSERT INTO `user` (user_id, nickname, email, password, status, role, profile_pic)
             VALUES (?, ?, ?, ?, ?, ?, ?)'
        );
        $insert->bindValue(1, $id, PDO::PARAM_INT);
        $insert->bindValue(2, $nickname);
        $insert->bindValue(3, $email);
        $insert->bindValue(4, password_hash($password, PASSWORD_DEFAULT));
        $insert->bindValue(5, 'active');
        $insert->bindValue(6, $role);
        // profile_pic is NOT NULL in the shared schema; an empty blob means the
        // account keeps the generated letter avatar on the profile page.
        $insert->bindValue(7, '', PDO::PARAM_LOB);
        $insert->execute();
        if ($role === 'administrator') {
            $connection->prepare('INSERT INTO administrator (user_id) VALUES (?)')->execute([$id]);
        } else {
            $connection->prepare('INSERT INTO normal_user (user_id, created_at) VALUES (?, NOW())')->execute([$id]);
        }
        $connection->commit();
    } catch (Throwable $error) {
        $connection->rollBack();
        throw $error;
    }
}
