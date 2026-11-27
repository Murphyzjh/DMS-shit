<?php
declare(strict_types=1);

require __DIR__ . '/auth.php';
require __DIR__ . '/timing.php';
startAuth();

$register = ($mode ?? '') === 'register';
$error = '';
$studentId = '';
$nickname = '';
$email = '';
$loginQueryMs = null;

try {
    $user = currentUser();
    if ($user) {
        redirect($user['role'] === 'administrator' ? 'admin.php' : 'index.php');
    }

    if ($_SERVER['REQUEST_METHOD'] === 'POST') {
        requireCsrf();
        $email = strtolower(trim(post('email')));
        $password = post('password');
        $validEmail = strlen($email) <= 100 && filter_var($email, FILTER_VALIDATE_EMAIL);

        if ($register) {
            $studentId = strtolower(trim(post('student_id')));
            $nickname = trim(post('nickname'));
            if (!preg_match('/\A[a-z][0-9]{1,63}\z/', $studentId)) {
                $error = '学号须以一个英文字母开头，后面只填数字。';
            } elseif ($nickname === '' || !mb_check_encoding($nickname, 'UTF-8') || mb_strlen($nickname) > 50) {
                $error = '请输入 1 至 50 个字符的昵称。';
            } elseif (!$validEmail || !str_ends_with($email, '@mail.bnbu.edu.cn')) {
                $error = '请输入 @mail.bnbu.edu.cn 学生邮箱。';
            } elseif ($email !== $studentId . '@mail.bnbu.edu.cn') {
                $error = '学校邮箱的 @ 前部分须与学号一致。';
            } elseif (!validNewPassword($password)) {
                $error = '密码须为 8 至 72 字节，请使用会拾专用密码。';
            } elseif ($password !== post('confirmation')) {
                $error = '两次输入的密码不一致。';
            } else {
                try {
                    $_SESSION['registration_sql_ms'] = createAccount(null, $nickname, $email, $password, 'normal user');
                    $_SESSION['registered'] = true;
                    redirect('login.php');
                } catch (PDOException $exception) {
                    if ((int) ($exception->errorInfo[1] ?? 0) !== 1062) {
                        throw $exception;
                    }
                    $error = '该学号或邮箱已注册。';
                }
            }
        } elseif (($_SESSION['retry_after'] ?? 0) > time()) {
            $error = '登录尝试过多，请稍后再试。';
        } else {
            $account = false;
            if ($validEmail && $password !== '' && strlen($password) <= 72 && !str_contains($password, "\0")) {
                [$query, $loginQueryMs] = timed_query(
                    db(),
                    'SELECT user_id, password, status, role FROM `user` WHERE email = ?',
                    [$email]
                );
                $account = $query->fetch();
            }
            $hash = $account['password'] ?? '$2y$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2uheWG/igi.';
            if (password_verify($password, $hash) && $account && $account['status'] === 'active') {
                session_regenerate_id(true);
                $afterLogin = (string) ($_SESSION['after_login'] ?? '');
                $_SESSION = ['user_id' => (int) $account['user_id'], 'user_email' => $email, 'login_query_ms' => $loginQueryMs];
                if ($afterLogin === 'seller.php' && $account['role'] !== 'administrator') {
                    redirect('seller.php');
                }
                redirect($account['role'] === 'administrator' ? 'admin.php' : 'index.php');
            }
            $_SESSION['login_failures'] = ($_SESSION['login_failures'] ?? 0) + 1;
            if ($_SESSION['login_failures'] >= 5) {
                $_SESSION['retry_after'] = time() + 60;
                $_SESSION['login_failures'] = 0;
            }
            $error = '邮箱或密码有误，或账号当前不可用。';
        }
    }
} catch (PDOException $exception) {
    error_log($exception->getMessage());
    http_response_code(503);
    $error = '账号服务暂时不可用，请稍后再试。';
}

$success = !$register && !empty($_SESSION['registered']);
$registrationSqlMs = $success ? ($_SESSION['registration_sql_ms'] ?? null) : null;
if ($success) {
    unset($_SESSION['registered'], $_SESSION['registration_sql_ms']);
}
$title = $register ? '注册' : '登录';
?>
<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title><?= $title ?> · 会拾</title>
  <link rel="icon" href="assets/huishi-logo.svg" type="image/svg+xml">
  <link rel="stylesheet" href="auth.css">
  <link rel="stylesheet" href="timing.css">
</head>
<body class="account-page<?= $register ? ' register-page' : '' ?>">
  <main class="account-card">
    <a class="account-brand" href="index.php"><img src="assets/huishi-logo.svg" width="40" height="40" alt="">会拾</a>
    <h1><?= $title ?></h1>
    <?php if ($error !== ''): ?><p class="account-error" role="alert"><?= escape($error) ?></p><?php endif; ?>
    <?php if ($success): ?><p role="status">注册成功，请登录。</p><?php endif; ?>
    <form method="post" action="<?= $register ? 'register.php' : 'login.php' ?>">
      <input type="hidden" name="csrf" value="<?= escape(csrfToken()) ?>">
      <?php if ($register): ?>
        <label>学号<input name="student_id" autocapitalize="none" spellcheck="false" pattern="[A-Za-z][0-9]{1,63}" maxlength="64" placeholder="例如 v123456789" aria-describedby="student-id-hint" required value="<?= escape($studentId) ?>"><small id="student-id-hint">一个英文字母加数字，学校邮箱使用相同前缀。</small></label>
        <label>昵称<input name="nickname" autocomplete="nickname" maxlength="50" required value="<?= escape($nickname) ?>"></label>
      <?php endif; ?>
      <label><?= $register ? '学校邮箱' : '邮箱' ?><input type="email" name="email" autocomplete="username" maxlength="100" required value="<?= escape($email) ?>" <?= $register ? 'placeholder="你的账号@mail.bnbu.edu.cn"' : '' ?>></label>
      <label>密码<input type="password" name="password" autocomplete="<?= $register ? 'new-password' : 'current-password' ?>" maxlength="72" <?= $register ? 'minlength="8"' : '' ?> required></label>
      <?php if ($register): ?>
        <label>确认密码<input type="password" name="confirmation" autocomplete="new-password" maxlength="72" required></label>
      <?php endif; ?>
      <button type="submit"><?= $title ?></button>
    </form>
    <div class="account-links">
      <a href="<?= $register ? 'login.php' : 'register.php' ?>"><?= $register ? '已有账号，去登录' : '还没有账号，去注册' ?></a>
      <a href="index.php#browse" class="guest-entry">游客浏览</a>
    </div>
  </main>
  <?php if ($registrationSqlMs !== null): ?>
    <div class="timing-corner" role="status"><?= timing_badge($registrationSqlMs, 1000.0, '注册 SQL 耗时') ?></div>
  <?php elseif ($loginQueryMs !== null): ?><div class="timing-corner" role="status"><?= timing_badge($loginQueryMs, 2000.0, '登录查询耗时') ?></div><?php endif; ?>
</body>
</html>
