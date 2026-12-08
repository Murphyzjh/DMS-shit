<?php
declare(strict_types=1);

// Validate registration and sign-in requests before rendering the account form.
require __DIR__ . '/../core/auth.php';
require __DIR__ . '/../core/timing.php';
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

        // Check the student ID and campus email together before creating the account.
        if ($register) {
            $studentId = strtolower(trim(post('student_id')));
            $nickname = trim(post('nickname'));
            if (!preg_match('/\A[a-z][0-9]{1,63}\z/', $studentId)) {
                $error = 'Student ID must start with a letter, followed by digits only.';
            } elseif ($nickname === '' || !mb_check_encoding($nickname, 'UTF-8') || mb_strlen($nickname) > 50) {
                $error = 'Enter a nickname of 1 to 50 characters.';
            } elseif (!$validEmail || !str_ends_with($email, '@mail.bnbu.edu.cn')) {
                $error = 'Enter your @mail.bnbu.edu.cn student email.';
            } elseif ($email !== $studentId . '@mail.bnbu.edu.cn') {
                $error = 'The part before @ in your school email must match your student ID.';
            } elseif (!validNewPassword($password)) {
                $error = 'Password must be 8 to 72 bytes; use a password unique to HUI SHI.';
            } elseif ($password !== post('confirmation')) {
                $error = 'The two passwords do not match.';
            } else {
                try {
                    $_SESSION['registration_sql_ms'] = createAccount(null, $nickname, $email, $password, 'normal user');
                    $_SESSION['registered'] = true;
                    redirect('login.php');
                } catch (PDOException $exception) {
                    if ((int) ($exception->errorInfo[1] ?? 0) !== 1062) {
                        throw $exception;
                    }
                    $error = 'That student ID or email is already registered.';
                }
            }
        } elseif (($_SESSION['retry_after'] ?? 0) > time()) {
            $error = 'Too many login attempts. Please try again later.';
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
            $error = 'Email or password is incorrect, or the account is unavailable.';
        }
    }
} catch (PDOException $exception) {
    error_log($exception->getMessage());
    http_response_code(503);
    $error = 'Account service is temporarily unavailable. Please try again later.';
}

$success = !$register && !empty($_SESSION['registered']);
$registrationSqlMs = $success ? ($_SESSION['registration_sql_ms'] ?? null) : null;
if ($success) {
    unset($_SESSION['registered'], $_SESSION['registration_sql_ms']);
}
$title = $register ? 'Register' : 'Log in';
?>
<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title><?= $title ?> · HUI SHI</title>
  <link rel="icon" href="assets/huishi-logo.svg" type="image/svg+xml">
  <link rel="stylesheet" href="ui/account/auth.css">
  <link rel="stylesheet" href="ui/core/timing.css">
</head>
<body class="account-page<?= $register ? ' register-page' : '' ?>">
  <main class="account-card">
    <a class="account-brand" href="index.php"><img src="assets/huishi-logo.svg" width="40" height="40" alt="">HUI SHI</a>
    <h1><?= $title ?></h1>
    <?php if ($error !== ''): ?><p class="account-error" role="alert"><?= escape($error) ?></p><?php endif; ?>
    <?php if ($success): ?><p role="status">Registration successful. Please log in.</p><?php endif; ?>
    <form method="post" action="<?= $register ? 'register.php' : 'login.php' ?>">
      <input type="hidden" name="csrf" value="<?= escape(csrfToken()) ?>">
      <?php if ($register): ?>
        <label>Student ID<input name="student_id" autocapitalize="none" spellcheck="false" pattern="[A-Za-z][0-9]{1,63}" maxlength="64" placeholder="e.g. v123456789" aria-describedby="student-id-hint" required value="<?= escape($studentId) ?>"><small id="student-id-hint">One letter followed by digits; your school email uses the same prefix.</small></label>
        <label>Nickname<input name="nickname" autocomplete="nickname" maxlength="50" required value="<?= escape($nickname) ?>"></label>
      <?php endif; ?>
      <label><?= $register ? 'School email' : 'Email' ?><input type="email" name="email" autocomplete="username" maxlength="100" required value="<?= escape($email) ?>" <?= $register ? 'placeholder="your-id@mail.bnbu.edu.cn"' : '' ?>></label>
      <label>Password<input type="password" name="password" autocomplete="<?= $register ? 'new-password' : 'current-password' ?>" maxlength="72" <?= $register ? 'minlength="8"' : '' ?> required></label>
      <?php if ($register): ?>
        <label>Confirm password<input type="password" name="confirmation" autocomplete="new-password" maxlength="72" required></label>
      <?php endif; ?>
      <button type="submit"><?= $title ?></button>
    </form>
    <div class="account-links">
      <a href="<?= $register ? 'login.php' : 'register.php' ?>"><?= $register ? 'Already have an account? Log in' : 'No account yet? Register' ?></a>
      <a href="index.php#browse" class="guest-entry">Browse as guest</a>
    </div>
  </main>
  <?php if ($registrationSqlMs !== null): ?>
    <div class="timing-corner" role="status"><?= timing_badge($registrationSqlMs, 1000.0, 'Registration SQL time') ?></div>
  <?php elseif ($loginQueryMs !== null): ?><div class="timing-corner" role="status"><?= timing_badge($loginQueryMs, 2000.0, 'Login query time') ?></div><?php endif; ?>
</body>
</html>
