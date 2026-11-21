<?php
declare(strict_types=1);

if (PHP_SAPI !== 'cli') {
    exit(1);
}
require __DIR__ . '/../../website/auth.php';

function setup_out(array $result): never
{
    echo json_encode($result, JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE);
    exit;
}

try {
    $mode = $argv[1] ?? 'probe';
    $config = require __DIR__ . '/../../website/api/config.php';
    $customDsn = getenv('HUISHI_DB_DSN');
    if ($mode === 'probe') {
        $pdo = db();
        // Check the tables used by the page, even when the database has no rows.
        $ready = $pdo->query("SELECT COUNT(*) FROM information_schema.TABLES
            WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME IN
            ('user', 'administrator', 'normal_user', 'product', 'product_image', 'report', 'reviewed_by', 'order')");
        if ((int) $ready->fetchColumn() !== 8) {
            setup_out(['message' => '数据库存在，但管理员后台所需的数据表不完整。请确认已导入团队建表脚本。']);
        }
        $present = (bool) $pdo->query('SELECT 1 FROM administrator LIMIT 1')->fetchColumn();
        setup_out(['state' => $present ? 'ready' : 'no_admin']);
    }
    if (!in_array($mode, ['init', 'create-admin'], true)) {
        setup_out(['message' => '无效的初始化操作。']);
    }

    $account = json_decode(stream_get_contents(STDIN), true);
    $email = trim((string) ($account['email'] ?? ''));
    $password = (string) ($account['password'] ?? '');
    if (!filter_var($email, FILTER_VALIDATE_EMAIL) || strlen($email) > 100 || !validNewPassword($password)) {
        setup_out(['message' => '请输入有效邮箱以及 8 至 72 字节的密码。']);
    }

    if ($mode === 'init') {
        if ($customDsn || !in_array($config['host'], ['127.0.0.1', 'localhost'], true)
            || $config['name'] !== 'huishi') {
            setup_out(['message' => '已指定其他数据库连接。请由该数据库负责人初始化结构。']);
        }
        $schema = file_get_contents(__DIR__ . '/../../Project_database.sql');
        if ($schema === false) {
            setup_out(['message' => '找不到 Project_database.sql。请把工具放在完整项目中。']);
        }
        $dsn = sprintf('mysql:host=%s;port=%d;charset=%s', $config['host'], $config['port'], $config['charset']);
        $user = getenv('HUISHI_DB_USER');
        $pass = getenv('HUISHI_DB_PASSWORD');
        $server = new PDO($dsn, $user === false ? $config['user'] : $user,
            $pass === false ? $config['pass'] : $pass, [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]);
        // CREATE DATABASE fails if it already exists, protecting any intervening user data.
        $server->exec('CREATE DATABASE `huishi` CHARACTER SET utf8mb4');
        $server->exec('USE `huishi`');
        $delimiter = ';';
        $statement = '';
        foreach (preg_split('/\R/', $schema) as $line) {
            if ($statement === '' && preg_match('/^\s*DELIMITER\s*(\S+)\s*$/i', $line, $match)) {
                $delimiter = $match[1];
                continue;
            }
            if ($statement === '' && trim($line) === '') {
                continue;
            }
            $statement .= $line . "\n";
            if (str_ends_with(rtrim($statement), $delimiter)) {
                $server->exec(substr(rtrim($statement), 0, -strlen($delimiter)));
                $statement = '';
            }
        }
        if (trim($statement) !== '') {
            setup_out(['message' => '建表脚本中还有未结束的 SQL 语句。']);
        }
    }

    $pdo = db();
    if ($pdo->query('SELECT 1 FROM administrator LIMIT 1')->fetchColumn()) {
        setup_out(['state' => 'ready']);
    }
    $id = (int) $pdo->query('SELECT COALESCE(MAX(user_id), 0) + 1 FROM `user`')->fetchColumn();
    createAccount($id, '管理员', $email, $password, 'administrator');
    setup_out(['state' => 'ready']);
} catch (PDOException $error) {
    $number = (int) ($error->errorInfo[1] ?? 0);
    if ($mode === 'probe' && $number === 1049 && !$customDsn
        && $config['name'] === 'huishi' && in_array($config['host'], ['127.0.0.1', 'localhost'], true)) {
        setup_out(['state' => 'missing']);
    }
    if (in_array($number, [2002, 2003], true)) {
        setup_out(['message' => '无法连接 MySQL。请启动 XAMPP 的 MySQL，或配置可用的团队数据库。']);
    }
    if ($number === 1045) {
        setup_out(['message' => 'MySQL 拒绝连接，请检查项目配置的数据库账号和密码。']);
    }
    if ($number === 1062) {
        setup_out(['message' => '该邮箱或账号编号已存在，请换一个邮箱或使用已有管理员账号。']);
    }
    setup_out(['message' => '数据库操作失败（MySQL ' . $number . '）。请检查数据库配置及建表脚本。']);
}
