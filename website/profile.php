<?php
declare(strict_types=1);

require __DIR__ . '/auth.php';
require __DIR__ . '/timing.php';
require __DIR__ . '/product-visibility.php';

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
$findProfile = $pdo->prepare("SELECT user_id, nickname, personal_intro AS bio, role FROM `user` WHERE user_id = ? AND status = 'active'");
$findProfile->execute([$targetId ?: 0]);
$profile = $findProfile->fetch();
$isOwner = $profile && $viewer && (int) $profile['user_id'] === (int) $viewer['user_id'];
$canReviewListings = $isOwner || ($viewer && $viewer['role'] === 'administrator');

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
        $update = $pdo->prepare('UPDATE `user` SET personal_intro = ? WHERE user_id = ?');
        $update->execute([$bio === '' ? null : $bio, (int) $viewer['user_id']]);
        $_SESSION['profile_saved'] = true;
        redirect('profile.php');
    }
}

$items = [];
$total = 0;
$page = 1;
$pages = 1;
$categories = [];
$keyword = trim((string) filter_input(INPUT_GET, 'q', FILTER_UNSAFE_RAW));
$keyword = mb_substr($keyword, 0, 100, 'UTF-8');
$category = filter_input(INPUT_GET, 'category', FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]) ?: 0;
$status = filter_input(INPUT_GET, 'status', FILTER_UNSAFE_RAW);
$status = in_array($status, $canReviewListings ? ['available', 'reserved'] : ['available'], true) ? $status : '';
$sort = filter_input(INPUT_GET, 'sort', FILTER_UNSAFE_RAW);
$sort = in_array($sort, ['price_asc', 'price_desc'], true) ? $sort : 'newest';
$orderBy = match ($sort) {
    'price_asc' => 'p.price ASC, p.product_id DESC',
    'price_desc' => 'p.price DESC, p.product_id DESC',
    default => 'p.product_id DESC',
};
$profileParams = isset($_GET['id']) ? ['id' => (int) $targetId] : [];
$clearUrl = 'profile.php' . ($profileParams ? '?' . http_build_query($profileParams) : '') . '#profile-listings-title';
if (!$profile) {
    http_response_code(404);
} else {
    $pageSize = 12;
    $listable = $canReviewListings
        ? "p.status IN ('available', 'reserved') AND p.deleted_at IS NULL
           AND NOT EXISTS (SELECT 1 FROM report r WHERE r.product_id = p.product_id AND r.status = 'approved')"
        : BUYER_VISIBLE_PRODUCT_SQL;
    $visibility = "p.user_id = ? AND ($listable)";
    $categoryList = $pdo->prepare(
        "SELECT DISTINCT c.category_id, c.name FROM product p
         JOIN category c ON c.category_id = p.category_id WHERE $visibility ORDER BY c.name"
    );
    $categoryList->execute([$profile['user_id']]);
    $categories = $categoryList->fetchAll();
    if (!in_array($category, array_map('intval', array_column($categories, 'category_id')), true)) {
        $category = 0;
    }

    $values = [(int) $profile['user_id']];
    if ($keyword !== '') {
        $visibility .= " AND (p.title LIKE ? ESCAPE '!' OR p.description LIKE ? ESCAPE '!')";
        $like = '%' . strtr($keyword, ['!' => '!!', '%' => '!%', '_' => '!_']) . '%';
        array_push($values, $like, $like);
    }
    if ($category) {
        $visibility .= ' AND p.category_id = ?';
        $values[] = $category;
    }
    if ($status !== '') {
        $visibility .= ' AND p.status = ?';
        $values[] = $status;
    }
    $count = $pdo->prepare("SELECT COUNT(*) FROM product p WHERE $visibility");
    $count->execute($values);
    $total = (int) $count->fetchColumn();
    $pages = max(1, (int) ceil($total / $pageSize));
    $requestedPage = filter_input(INPUT_GET, 'page', FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]);
    $page = min($pages, $requestedPage ?: 1);
    $list = $pdo->prepare(
        "SELECT p.product_id, p.title, p.price, p.status, c.name AS category_name,
                pi.image_id, " . PRODUCT_UNDER_MODERATION_SQL . " AS pending_report
           FROM product p JOIN category c ON c.category_id = p.category_id
           LEFT JOIN product_image pi ON pi.image_id = (
               SELECT cover.image_id FROM product_image cover WHERE cover.product_id = p.product_id
               ORDER BY cover.is_cover DESC, cover.sort_order, cover.image_id LIMIT 1
           )
          WHERE $visibility
          ORDER BY $orderBy LIMIT ? OFFSET ?"
    );
    foreach ([...$values, $pageSize, ($page - 1) * $pageSize] as $index => $value) {
        $list->bindValue($index + 1, $value, is_int($value) ? PDO::PARAM_INT : PDO::PARAM_STR);
    }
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
$hasFilters = $keyword !== '' || $category > 0 || $status !== '';
$listingParams = $profileParams + array_filter(
    ['q' => $keyword, 'category' => $category, 'status' => $status, 'sort' => $sort === 'newest' ? '' : $sort],
    static fn ($value) => $value !== '' && $value !== 0
);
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
          <h2 id="profile-listings-title"><?= $canReviewListings ? '商品列表' : '公开商品' ?></h2>
          <span class="profile-count"><?= $total ?> 件</span>
        </div>
        <form class="profile-filters" method="get" action="profile.php#profile-listings-title" role="search" aria-label="筛选主页商品">
          <?php if ($profileParams): ?><input type="hidden" name="id" value="<?= (int) $targetId ?>"><?php endif; ?>
          <label class="profile-filter-search">搜索商品
            <input type="search" name="q" value="<?= escape($keyword) ?>" maxlength="100" placeholder="搜索名称或描述">
          </label>
          <label>分类
            <select name="category">
              <option value="">全部分类</option>
              <?php foreach ($categories as $option): ?>
                <option value="<?= (int) $option['category_id'] ?>"<?= $category === (int) $option['category_id'] ? ' selected' : '' ?>><?= escape($option['name']) ?></option>
              <?php endforeach; ?>
            </select>
          </label>
          <label>状态
            <select name="status">
              <option value="">全部状态</option>
              <option value="available"<?= $status === 'available' ? ' selected' : '' ?>>在售</option>
              <?php if ($canReviewListings): ?><option value="reserved"<?= $status === 'reserved' ? ' selected' : '' ?>>已预订</option><?php endif; ?>
            </select>
          </label>
          <label>排序
            <select name="sort">
              <option value="newest">最新发布</option>
              <option value="price_asc"<?= $sort === 'price_asc' ? ' selected' : '' ?>>价格从低到高</option>
              <option value="price_desc"<?= $sort === 'price_desc' ? ' selected' : '' ?>>价格从高到低</option>
            </select>
          </label>
          <button class="profile-button profile-button-primary" type="submit">应用</button>
          <?php if ($hasFilters || $sort !== 'newest'): ?><a class="profile-button" href="<?= escape($clearUrl) ?>">重置</a><?php endif; ?>
        </form>
        <?php if (!$items): ?>
          <div class="profile-empty"><p><?= $hasFilters ? '没有符合条件的商品。' : '暂无公开商品。' ?></p></div>
        <?php else: ?>
          <div class="profile-grid">
            <?php foreach ($items as $item):
                $image = !empty($item['image_id'])
                    ? 'api/image.php?id=' . (int) $item['image_id'] . '&v=3'
                    : 'assets/photo-placeholder.png';
                $pending = (bool) $item['pending_report'];
                if ($pending) {
                    $listingUrl = $viewer['role'] === 'administrator' ? 'admin.php#products' : 'seller.php?tab=products';
                } else {
                    $listingUrl = $item['status'] !== 'available'
                        ? ($isOwner && $viewer['role'] !== 'administrator' ? 'seller.php?tab=products' : 'index.php#browse')
                        : 'index.php#product-' . (int) $item['product_id'];
                }
            ?>
              <a class="profile-product" href="<?= escape($listingUrl) ?>">
                <div class="profile-product-image"><img src="<?= escape($image) ?>" alt="" loading="lazy" width="320" height="240"></div>
                <div class="profile-product-info">
                  <div class="profile-product-meta">
                    <span><?= escape($item['category_name']) ?></span>
                    <?php if ($pending): ?><span>被举报待审核</span><?php endif; ?>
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
              <?php if ($page > 1): ?><a href="<?= escape('profile.php?' . http_build_query($listingParams + ['page' => $page - 1])) ?>#profile-listings-title">上一页</a><?php endif; ?>
              <span>第 <?= $page ?> / <?= $pages ?> 页</span>
              <?php if ($page < $pages): ?><a href="<?= escape('profile.php?' . http_build_query($listingParams + ['page' => $page + 1])) ?>#profile-listings-title">下一页</a><?php endif; ?>
            </nav>
          <?php endif; ?>
        <?php endif; ?>
      </section>
    <?php endif; ?>
  </main>
  <div class="timing-corner" role="status"><?= timing_badge($elapsed, 2000, '主页查询耗时') ?></div>
</body>
</html>
