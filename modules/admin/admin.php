<?php
declare(strict_types=1);

// Check administrator access before rendering the management console.
require __DIR__ . '/../core/auth.php';
require __DIR__ . '/../core/timing.php';
startAuth();
try {
    $authStarted = timing_start();
    $user = currentUser();
    $authMs = timing_ms($authStarted);
} catch (PDOException $exception) {
    error_log($exception->getMessage());
    http_response_code(503);
    exit('Account service is temporarily unavailable. Please try again later.');
}
if (!$user) {
    redirect('login.php');
}
if ($user['role'] !== 'administrator') {
    http_response_code(403);
    exit('Only administrators can access the admin area.');
}
?>
<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Admin · HUI SHI</title>
  <meta name="csrf-token" content="<?= escape(csrfToken()) ?>">
  <link rel="icon" href="assets/huishi-logo.svg" type="image/svg+xml">
  <link rel="stylesheet" href="ui/core/styles.css">
  <link rel="stylesheet" href="ui/core/experience.css">
  <link rel="stylesheet" href="ui/admin/admin.css">
  <link rel="stylesheet" href="ui/account/auth.css">
  <link rel="stylesheet" href="ui/core/timing.css">
  <script src="ui/core/timing.js" defer></script>
  <script src="ui/admin/admin.js" defer></script>
</head>
<body class="admin-page">
  <a class="skip-link" href="#admin-content">Skip to admin content</a>
  <header class="admin-header">
    <div class="admin-header-inner">
      <a class="brand admin-brand" href="index.php#browse">
        <img src="assets/huishi-logo.svg" width="36" height="36" alt="">
        <span>HUI SHI</span><span class="brand-en">HUI SHI / CAMPUS</span>
      </a>
      <div class="header-actions">
        <a class="market-link" href="profile.php">My profile</a>
        <a class="market-link" href="index.php#browse">Back to market
          <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M6 18 18 6M8 6h10v10"/></svg>
        </a>
        <form class="account-menu" action="logout.php" method="post">
          <input type="hidden" name="csrf" value="<?= escape(csrfToken()) ?>">
          <button type="submit">Log out</button>
        </form>
      </div>
    </div>
  </header>
  <main class="admin-main" id="admin-content" tabindex="-1">
    <div class="timing-corner" role="status">
      <?= login_query_notice() ?>
      <?= timing_badge($authMs, 2000.0, 'Admin check time') ?>
      <div id="admin-action-time"></div>
      <div id="admin-list-time"></div>
    </div>
    <div class="admin-intro">
      <div>
        <h1>Admin</h1>
        <p>Review product reports and manage users, products and orders.</p>
      </div>
    </div>
    <div class="admin-layout">
      <aside class="admin-sidebar">
        <nav id="admin-nav" aria-label="Admin navigation"></nav>
      </aside>
      <section class="workspace" aria-labelledby="workspace-title">
        <div class="workspace-heading">
          <h2 id="workspace-title" tabindex="-1"></h2>
          <p id="workspace-copy"></p>
        </div>
        <div class="workspace-toolbar">
          <div id="status-filters" class="status-filters" role="group" aria-label="Filter by status"></div>
          <label class="admin-search">
            <svg aria-hidden="true" viewBox="0 0 24 24"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4 4"/></svg>
            <span class="visually-hidden" id="search-label">Search records</span>
            <input type="search" id="admin-search" aria-labelledby="search-label" autocomplete="off">
          </label>
        </div>
        <div id="workspace-results"></div>
        <details class="admin-query-details" id="admin-query-details" hidden>
          <summary>SQL details</summary>
          <ul></ul>
        </details>
      </section>
    </div>
  </main>
  <footer class="admin-footer"><span>© 2026 HUI SHI</span><span>Administrator workspace</span></footer>
  <div class="admin-toast" id="admin-toast" role="status"></div>
  <dialog id="admin-dialog" class="admin-dialog" aria-labelledby="dialog-title">
    <div id="dialog-content"></div>
  </dialog>
</body>
</html>
