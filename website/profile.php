<?php
declare(strict_types=1);

require __DIR__ . '/auth.php';
require __DIR__ . '/timing.php';

startAuth();
$viewer = currentUser();
$targetId = isset($_GET['id'])
    ? filter_input(INPUT_GET, 'id', FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]])
    : ($viewer ? (int) $viewer['user_id'] : null);
if (!isset($_GET['id']) && !$viewer) {
    redirect('login.php');
}

$pdo = db();
$started = timing_start();
$findProfile = $pdo->prepare("SELECT user_id, nickname, bio, role FROM `user` WHERE user_id = ? AND status = 'active'");
$findProfile->execute([$targetId ?: 0]);
$profile = $findProfile->fetch();
$isOwner = $profile && $viewer && (int) $profile['user_id'] === (int) $viewer['user_id'];

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    if (!$isOwner) {
        http_response_code(403);
        exit('只有主页主人可以编辑简介。');
    }
    requireCsrf();
    $bio = trim(post('bio'));
    if (!mb_check_encoding($bio, 'UTF-8') || mb_strlen($bio, 'UTF-8') > 280) {
        http_response_code(422);
        $error = '简介最多可填写 280 个字符。';
    } else {
        $update = $pdo->prepare('UPDATE `user` SET bio = ? WHERE user_id = ?');
        $update->execute([$bio === '' ? null : $bio, (int) $viewer['user_id']]);
        $_SESSION['profile_saved'] = true;
        redirect('profile.php');
    }
}

$items = [];
$total = 0;
$page = 1;
$pages = 1;
if (!$profile) {
    http_response_code(404);
} else {
    $pageSize = 12;
    $visibility = "p.user_id = ? AND p.status IN ('available', 'reserved') AND p.deleted_at IS NULL
        AND NOT EXISTS (SELECT 1 FROM report r WHERE r.product_id = p.product_id AND r.status = 'approved')";
    $count = $pdo->prepare("SELECT COUNT(*) FROM product p WHERE $visibility");
    $count->execute([$profile['user_id']]);
    $total = (int) $count->fetchColumn();
    $pages = max(1, (int) ceil($total / $pageSize));
    $requestedPage = filter_input(INPUT_GET, 'page', FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]);
    $page = min($pages, $requestedPage ?: 1);
    $list = $pdo->prepare(
        "SELECT p.product_id, p.title, p.price, p.status, c.name AS category_name,
                pi.image_id, pi.image_path
           FROM product p JOIN category c ON c.category_id = p.category_id
           LEFT JOIN product_image pi ON pi.image_id = (
               SELECT cover.image_id FROM product_image cover WHERE cover.product_id = p.product_id
               ORDER BY cover.is_cover DESC, cover.sort_order, cover.image_id LIMIT 1
           )
          WHERE $visibility
          ORDER BY p.product_id DESC LIMIT ? OFFSET ?"
    );
    $list->bindValue(1, (int) $profile['user_id'], PDO::PARAM_INT);
    $list->bindValue(2, $pageSize, PDO::PARAM_INT);
    $list->bindValue(3, ($page - 1) * $pageSize, PDO::PARAM_INT);
    $list->execute();
    $items = $list->fetchAll();
}
$elapsed = timing_ms($started);
$saved = $isOwner && !empty($_SESSION['profile_saved']);
if ($saved) {
    unset($_SESSION['profile_saved']);
}
$nickname = $profile ? $profile['nickname'] : '个人主页';
$publish = $isOwner && $profile['role'] === 'normal user';
$pageUrl = $isOwner ? 'profile.php?' : 'profile.php?id=' . (int) $targetId . '&';
?>
<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title><?= escape($nickname) ?> · 会拾</title>
  <link rel="icon" href="assets/huishi-logo.svg" type="image/svg+xml">
  <link rel="stylesheet" href="profile.css">
  <link rel="stylesheet" href="timing.css">
</head>
<body class="profile-page">
  <header class="profile-header">
    <div class="profile-header-inner">
      <a href="index.php#browse" class="profile-brand">
        <img width="32" height="32" src="assets/huishi-logo.svg" alt=""><span>会拾</span>
      </a>
      <nav class="profile-nav" aria-label="个人主页导航">
        <a href="index.php#browse">返回集市</a>
        <?php if ($viewer && !$isOwner): ?><a href="profile.php">我的主页</a><?php endif; ?>
        <?php if (!$viewer): ?><a href="login.php">登录</a><?php endif; ?>
      </nav>
    </div>
  </header>
  <main class="profile-main">
    <?php if (!$profile): ?>
      <section class="profile-empty">
        <h1>主页不可用</h1>
        <a class="profile-button" href="index.php#browse">返回集市</a>
      </section>
    <?php else: ?>
      <section class="profile-hero" aria-labelledby="profile-name">
        <div class="profile-identity">
          <div class="profile-avatar" aria-hidden="true"><?= escape(mb_substr($nickname, 0, 1, 'UTF-8')) ?></div>
          <div class="profile-person">
            <h1 id="profile-name"><?= escape($nickname) ?></h1>
            <p class="profile-bio"><?= escape($profile['bio'] ?? '你好，欢迎来到我的会拾主页。') ?></p>
          </div>
        </div>
        <?php if ($publish): ?>
          <div class="profile-actions">
            <a class="profile-button profile-button-primary" href="seller.php?tab=publish">发布商品 <span aria-hidden="true">↗</span></a>
            <a class="profile-button" href="seller.php?tab=products">管理商品</a>
          </div>
        <?php endif; ?>
      </section>
      <?php if ($isOwner): ?>
        <?php if ($saved): ?><p class="profile-feedback" role="status">简介已保存。</p><?php endif; ?>
        <details class="profile-editor"<?= isset($error) ? ' open' : '' ?>>
          <summary>编辑简介</summary>
          <form method="post" action="profile.php">
            <input type="hidden" name="csrf" value="<?= escape(csrfToken()) ?>">
            <?php if (isset($error)): ?><p class="profile-feedback" role="alert"><?= escape($error) ?></p><?php endif; ?>
            <label for="profile-bio">个人简介</label>
            <textarea id="profile-bio" name="bio" rows="3" maxlength="280" aria-describedby="profile-bio-help"><?= escape($bio ?? $profile['bio'] ?? '') ?></textarea>
            <p id="profile-bio-help">简介会公开显示，最多 280 个字符。</p>
            <button class="profile-button profile-button-primary" type="submit">保存简介</button>
          </form>
        </details>
      <?php endif; ?>
      <section class="profile-listings" aria-labelledby="profile-listings-title">
        <div class="profile-section-heading">
          <h2 id="profile-listings-title">公开商品</h2>
          <span class="profile-count"><?= $total ?> 件</span>
        </div>
        <?php if (!$items): ?>
          <div class="profile-empty"><p>暂无公开商品。</p></div>
        <?php else: ?>
          <div class="profile-grid">
            <?php foreach ($items as $item):
                $path = (string) ($item['image_path'] ?? '');
                $image = preg_match('~^assets/[A-Za-z0-9_./-]+$~D', $path) && !str_contains($path, '..')
                    ? $path
                    : ($item['image_id'] ? 'api/image.php?id=' . (int) $item['image_id'] : 'assets/demo-placeholder.svg');
            ?>
              <a class="profile-product" href="index.php#product-<?= (int) $item['product_id'] ?>">
                <div class="profile-product-image"><img src="<?= escape($image) ?>" alt="" loading="lazy" width="320" height="240"></div>
                <div class="profile-product-info">
                  <div class="profile-product-meta">
                    <span><?= escape($item['category_name']) ?></span>
                    <?php if ($item['status'] === 'reserved'): ?><span>已预订</span><?php endif; ?>
                  </div>
                  <h3><?= escape($item['title']) ?></h3>
                  <strong>¥<?= escape(number_format((float) $item['price'], 2, '.', '')) ?></strong>
                </div>
              </a>
            <?php endforeach; ?>
          </div>
          <?php if ($pages > 1): ?>
            <nav class="profile-pagination" aria-label="商品分页">
              <?php if ($page > 1): ?><a href="<?= escape($pageUrl . 'page=' . ($page - 1)) ?>">上一页</a><?php endif; ?>
              <span>第 <?= $page ?> / <?= $pages ?> 页</span>
              <?php if ($page < $pages): ?><a href="<?= escape($pageUrl . 'page=' . ($page + 1)) ?>">下一页</a><?php endif; ?>
            </nav>
          <?php endif; ?>
        <?php endif; ?>
      </section>
    <?php endif; ?>
  </main>
  <div class="timing-corner" role="status"><?= timing_badge($elapsed, 2000, '主页查询耗时') ?></div>
</body>
</html>
