<?php
declare(strict_types=1);

require __DIR__ . '/auth.php';
startAuth();
try {
    $user = currentUser();
} catch (PDOException $exception) {
    error_log($exception->getMessage());
    http_response_code(503);
    exit('账号服务暂时不可用，请稍后再试。');
}
ob_start();
?>
<div class="account-menu">
<?php if ($user): ?>
  <span class="account-name"><?= escape($user['nickname']) ?></span>
  <?php if ($user['role'] === 'administrator'): ?><a href="admin.php">管理后台</a><?php endif; ?>
  <form method="post" action="logout.php"><input type="hidden" name="csrf" value="<?= escape(csrfToken()) ?>"><button type="submit">退出</button></form>
<?php else: ?>
  <a href="login.php">登录</a><a href="register.php">注册</a>
<?php endif; ?>
</div>
<?php
$menu = ob_get_clean();
echo str_replace(
    ['</head>', '<body>', '<span class="avatar">林</span>'],
    ['<link rel="stylesheet" href="auth.css"></head>', '<body data-account="' . ($user ? (int) $user['user_id'] : 'guest') . '">', $menu],
    file_get_contents(__DIR__ . '/index.html')
);
