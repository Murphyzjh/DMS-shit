<?php
declare(strict_types=1);

require __DIR__ . '/auth.php';
require __DIR__ . '/timing.php';
startAuth();
try {
    $authStarted = timing_start();
    $user = currentUser();
    $authMs = timing_ms($authStarted);
} catch (PDOException $exception) {
    error_log($exception->getMessage());
    http_response_code(503);
    exit('账号服务暂时不可用，请稍后再试。');
}
if (!$user) {
    redirect('login.php');
}
if ($user['role'] !== 'administrator') {
    http_response_code(403);
    exit('仅管理员可访问后台。');
}
?>
<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>管理后台 · 会拾</title>
  <meta name="csrf-token" content="<?= escape(csrfToken()) ?>">
  <link rel="icon" href="assets/huishi-logo.svg" type="image/svg+xml">
  <link rel="stylesheet" href="styles.css">
  <link rel="stylesheet" href="experience.css">
  <link rel="stylesheet" href="admin.css">
  <link rel="stylesheet" href="auth.css">
  <link rel="stylesheet" href="timing.css">
  <script src="timing.js" defer></script>
  <script src="admin.js" defer></script>
</head>
<body class="admin-page">
  <a class="skip-link" href="#admin-content">跳到管理内容</a>
  <header class="admin-header">
    <div class="admin-header-inner">
      <a class="brand admin-brand" href="index.php#browse">
        <img src="assets/huishi-logo.svg" width="36" height="36" alt="">
        <span>会拾</span><span class="brand-en">HUI SHI / CAMPUS</span>
      </a>
      <div class="header-actions">
        <a class="market-link" href="profile.php">我的主页</a>
        <a class="market-link" href="index.php#browse">返回集市
          <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M6 18 18 6M8 6h10v10"/></svg>
        </a>
        <form class="account-menu" action="logout.php" method="post">
          <input type="hidden" name="csrf" value="<?= escape(csrfToken()) ?>">
          <button type="submit">退出</button>
        </form>
      </div>
    </div>
  </header>
  <main class="admin-main" id="admin-content" tabindex="-1">
    <div class="timing-corner" role="status">
      <?= login_query_notice() ?>
      <?= timing_badge($authMs, 2000.0, '管理员身份校验耗时') ?>
      <div id="admin-action-time"></div>
      <div id="admin-list-time"></div>
    </div>
    <div class="admin-intro">
      <div>
        <h1>管理后台</h1>
        <p>审核商品举报，管理用户、商品和订单。</p>
      </div>
    </div>
    <div class="admin-layout">
      <aside class="admin-sidebar">
        <nav id="admin-nav" aria-label="后台导航"></nav>
      </aside>
      <section class="workspace" aria-labelledby="workspace-title">
        <div class="workspace-heading">
          <h2 id="workspace-title" tabindex="-1"></h2>
          <p id="workspace-copy"></p>
        </div>
        <div class="workspace-toolbar">
          <div id="status-filters" class="status-filters" role="group" aria-label="按状态筛选"></div>
          <label class="admin-search">
            <svg aria-hidden="true" viewBox="0 0 24 24"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4 4"/></svg>
            <span class="visually-hidden" id="search-label">搜索记录</span>
            <input type="search" id="admin-search" aria-labelledby="search-label" autocomplete="off">
          </label>
        </div>
        <div id="workspace-results"></div>
        <details class="admin-query-details" id="admin-query-details" hidden>
          <summary>SQL 执行明细</summary>
          <ul></ul>
        </details>
      </section>
    </div>
  </main>
  <footer class="admin-footer"><span>© 2026 会拾 HUISHI</span><span>管理员工作台</span></footer>
  <div class="admin-toast" id="admin-toast" role="status"></div>
  <dialog id="admin-dialog" class="admin-dialog" aria-labelledby="dialog-title">
    <div id="dialog-content"></div>
  </dialog>
</body>
</html>
