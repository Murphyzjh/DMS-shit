<?php
/**
 * Seller center: my products, publish/edit, seller orders.
 *
 * Reuses the seller module's CSS/visual language but writes to the shared
 * product / product_image / order tables instead of localStorage.
 */
declare(strict_types=1);

require __DIR__ . '/auth.php';
require __DIR__ . '/timing.php';
require __DIR__ . '/product-visibility.php';
require __DIR__ . '/handover.php';
startAuth();

$user = currentUser();
if (!$user) {
    $_SESSION['after_login'] = 'seller.php';
    redirect('login.php');
}
// Measure execute (including database triggers) for seller statements; rendering and upload decoding are excluded.
final class SellerTimedStatement extends PDOStatement
{
    public function execute(?array $params = null): bool
    {
        $started = microtime(true);
        $ok = false;
        try {
            $ok = parent::execute($params);
            return $ok;
        } finally {
            $GLOBALS['seller_sql_timings'][] = [
                'sql' => $this->queryString,
                'ms' => (microtime(true) - $started) * 1000,
                'ok' => $ok,
            ];
        }
    }
}
function seller_remember_timing(bool $success): void
{
    $_SESSION['seller_sql_result'] = [
        'action' => (string) ($_POST['action'] ?? ''),
        'success' => $success,
        'entries' => $GLOBALS['seller_sql_timings'],
    ];
}
function seller_timing_html(array $entries, string $label, float $limitMs = 2000.0): string
{
    $total = array_sum(array_column($entries, 'ms'));
    $html = timing_badge($total, $limitMs, $label);
    if (!$entries) {
        return $html . '<p>本次操作未执行 SQL。</p>';
    }
    $html .= '<details><summary>SQL 执行明细</summary><ol>';
    foreach ($entries as $entry) {
        $sql = preg_replace('/\s+/', ' ', trim($entry['sql']));
        $limit = preg_match('/^INSERT\b/i', $sql) ? 1000.0 : 2000.0;
        $html .= '<li>' . timing_badge((float) $entry['ms'], $limit, $entry['ok'] ? 'SQL 耗时' : 'SQL 失败耗时')
            . ' <code>' . escape($sql) . '</code></li>';
    }
    return $html . '</ol></details>';
}
$seller_sql_timings = [];
$previousSqlResult = $_SESSION['seller_sql_result'] ?? null;
unset($_SESSION['seller_sql_result']);
$pdo = db();
$pdo->setAttribute(PDO::ATTR_STATEMENT_CLASS, [SellerTimedStatement::class]);
$userId = (int) $user['user_id'];
$pageStarted = timing_start();
$tab = (string) ($_GET['tab'] ?? 'products');
$flash = (string) ($_SESSION['seller_flash'] ?? '');
unset($_SESSION['seller_flash']);

const CONDITIONS = [
    'New' => '全新 / New',
    'Like new' => '几乎全新 / Like new',
    'Good' => '轻微使用痕迹 / Good',
    'Fair' => '明显使用痕迹 / Fair',
    'Not applicable' => '不适用（非实物）/ Not applicable',
];
const ORDER_LABELS = [
    'pending_payment' => '待付款',
    'paid' => '已付款',
    'awaiting_meetup' => '等待面交',
    'completed' => '已完成',
    'cancelled' => '已取消',
];
const PRODUCT_LABELS = [
    'available' => '在售',
    'reserved' => '交易中',
    'sold' => '已售出',
    'removed' => '已删除',
];

function seller_flash(string $message): never
{
    seller_remember_timing($GLOBALS['seller_action_success'] ?? true);
    $_SESSION['seller_flash'] = $message;
    redirect('seller.php?tab=products');
}

function seller_uploaded_images(): array
{
    if (empty($_FILES['images']) || !is_array($_FILES['images']['name'])) {
        return [];
    }
    $images = [];
    $allowed = ['image/jpeg', 'image/png', 'image/webp'];
    $count = count($_FILES['images']['name']);
    if ($count > 4) {
        throw new RuntimeException('最多上传 4 张商品照片。');
    }
    for ($i = 0; $i < $count; $i++) {
        $error = (int) $_FILES['images']['error'][$i];
        if ($error === UPLOAD_ERR_NO_FILE) {
            continue;
        }
        if ($error !== UPLOAD_ERR_OK) {
            throw new RuntimeException('图片上传失败，请重试。');
        }
        $tmp = (string) $_FILES['images']['tmp_name'][$i];
        if (!is_uploaded_file($tmp)) {
            throw new RuntimeException('图片上传校验失败。');
        }
        if ((int) $_FILES['images']['size'][$i] > 4 * 1024 * 1024) {
            throw new RuntimeException('每张图片不能超过 4 MB。');
        }
        $mime = (new finfo(FILEINFO_MIME_TYPE))->file($tmp);
        if (!in_array($mime, $allowed, true)) {
            throw new RuntimeException('只支持 JPG、PNG、WebP 图片。');
        }
        $data = file_get_contents($tmp);
        if ($data === false || $data === '') {
            throw new RuntimeException('图片读取失败。');
        }
        $images[] = ['data' => $data, 'mime' => $mime];
    }
    return $images;
}

function seller_save_images(PDO $pdo, int $productId, array $images, int $startOrder = 0): void
{
    if (!$images) {
        return;
    }
    $packetLimit = (int) $pdo->query('SELECT @@SESSION.max_allowed_packet')->fetchColumn();
    foreach ($images as $image) {
        // Include space for the other bound values and the MySQL protocol header.
        if (strlen($image['data']) + 1024 >= $packetLimit) {
            throw new RuntimeException('当前数据库接收的单张图片大小有限，请压缩图片后重试。');
        }
    }
    $coverStmt = $pdo->prepare('SELECT COUNT(*) FROM product_image WHERE product_id = ? AND is_cover = 1');
    $coverStmt->execute([$productId]);
    $hasCover = (int) $coverStmt->fetchColumn() > 0;
    $imageColumn = column_exists($pdo, 'product_image', 'image_data') ? 'image_data' : 'image_path';
    $insert = $pdo->prepare(
        "INSERT INTO product_image (product_id, sort_order, is_cover, `$imageColumn`, mime_type)
         VALUES (?, ?, ?, ?, ?)"
    );
    foreach ($images as $index => $image) {
        $insert->bindValue(1, $productId, PDO::PARAM_INT);
        $insert->bindValue(2, $startOrder + $index, PDO::PARAM_INT);
        $insert->bindValue(3, (!$hasCover && $index === 0) ? 1 : 0, PDO::PARAM_INT);
        $insert->bindValue(4, $image['data'], PDO::PARAM_LOB);
        $insert->bindValue(5, $image['mime'], PDO::PARAM_STR);
        $insert->execute();
    }
}

function seller_read_form(): array
{
    $title = trim((string) ($_POST['title'] ?? ''));
    $price = (float) ($_POST['price'] ?? 0);
    $categoryId = (int) ($_POST['category'] ?? 0);
    $condition = (string) ($_POST['condition'] ?? '');
    $description = trim((string) ($_POST['description'] ?? ''));
    $delivery = (string) ($_POST['delivery'] ?? 'meetup');

    if ($title === '' || mb_strlen($title) > 100) {
        throw new RuntimeException('商品名称不能为空，且不能超过 100 个字符。');
    }
    if ($price <= 0 || $price > 999999.99) {
        throw new RuntimeException('请输入有效价格。');
    }
    if ($categoryId <= 0) {
        throw new RuntimeException('请选择商品分类。');
    }
    if (!array_key_exists($condition, CONDITIONS)) {
        throw new RuntimeException('请选择商品成色。');
    }
    if ($description === '' || mb_strlen($description) > 2000) {
        throw new RuntimeException('商品描述不能为空，且不能超过 2000 个字符。');
    }
    if (!in_array($delivery, ['meetup', 'none'], true)) {
        throw new RuntimeException('请选择交付方式。');
    }
    return [
        'title' => $title,
        'price' => round($price, 2),
        'category_id' => $categoryId,
        'condition' => $condition,
        'description' => $description,
        'requires_shipping' => $delivery === 'meetup' ? 1 : 0,
    ];
}

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    requireCsrf();
    $action = (string) ($_POST['action'] ?? '');
    try {
        if ($action === 'create') {
            $data = seller_read_form();
            $images = seller_uploaded_images();
            $pdo->beginTransaction();
            $pdo->prepare(
                "INSERT INTO product (title, price, description, status, deleted_at, requires_shipping, category_id, user_id, item_condition)
                 VALUES (?, ?, ?, 'available', NULL, ?, ?, ?, ?)"
            )->execute([
                $data['title'],
                $data['price'],
                $data['description'],
                $data['requires_shipping'],
                $data['category_id'],
                $userId,
                $data['condition'],
            ]);
            $productId = (int) $pdo->lastInsertId();
            seller_save_images($pdo, $productId, $images);
            $pdo->commit();
            seller_flash('商品已发布，买家现在可以在集市看到它。');
        }

        if ($action === 'update') {
            $productId = (int) ($_POST['product_id'] ?? 0);
            $check = $pdo->prepare('SELECT product_id FROM product WHERE product_id = ? AND user_id = ?');
            $check->execute([$productId, $userId]);
            if (!$check->fetchColumn()) {
                throw new RuntimeException('商品不存在或不属于当前账号。');
            }
            $data = seller_read_form();
            $images = seller_uploaded_images();
            $pdo->beginTransaction();
            $pdo->prepare(
                'UPDATE product SET title = ?, price = ?, description = ?, requires_shipping = ?,
                        category_id = ?, item_condition = ? WHERE product_id = ? AND user_id = ?'
            )->execute([
                $data['title'],
                $data['price'],
                $data['description'],
                $data['requires_shipping'],
                $data['category_id'],
                $data['condition'],
                $productId,
                $userId,
            ]);
            $maxOrder = $pdo->prepare('SELECT COALESCE(MAX(sort_order), -1) + 1 FROM product_image WHERE product_id = ?');
            $maxOrder->execute([$productId]);
            seller_save_images($pdo, $productId, $images, (int) $maxOrder->fetchColumn());
            $pdo->commit();
            seller_flash('商品已更新。');
        }

        if ($action === 'delete') {
            $productId = (int) ($_POST['product_id'] ?? 0);
            $pdo->prepare('UPDATE product SET status = ?, deleted_at = COALESCE(deleted_at, NOW()) WHERE product_id = ? AND user_id = ? AND status <> \'removed\'')
                ->execute(['removed', $productId, $userId]);
            seller_flash('商品已删除，买卖双方都不会再看到它；历史订单仍保留。');
        }

        if ($action === 'ship') {
            $orderId = (int) ($_POST['order_id'] ?? 0);
            $check = $pdo->prepare(
                'SELECT o.order_id, o.order_no, o.status, p.requires_shipping
                   FROM `order` o JOIN product p ON p.product_id = o.product_id
                  WHERE o.order_id = ? AND p.user_id = ?'
            );
            $check->execute([$orderId, $userId]);
            $order = $check->fetch();
            if (!$order || $order['status'] !== 'paid' || (int) $order['requires_shipping'] !== 1) {
                throw new RuntimeException('只有已付款的面交订单可以确认交付。');
            }
            $attempts = (int) ($_SESSION['handover_attempts'][(string) $orderId] ?? 0);
            if ($attempts >= 5) {
                throw new RuntimeException('面交码尝试次数过多，请让买家核对订单页后刷新重试。');
            }
            if (!handover_code_matches((string) $order['order_no'], (string) ($_POST['handover_code'] ?? ''))) {
                $_SESSION['handover_attempts'][(string) $orderId] = $attempts + 1;
                throw new RuntimeException('面交码不正确。请让买家打开「我的订单」读出 4 位面交码。');
            }
            unset($_SESSION['handover_attempts'][(string) $orderId]);
            $pdo->prepare('UPDATE `order` SET status = ? WHERE order_id = ?')->execute(['awaiting_meetup', $orderId]);
            seller_remember_timing(true);
            $_SESSION['seller_flash'] = '面交码核对通过，已确认交付，等待买家确认收货。';
            redirect('seller.php?tab=order&id=' . $orderId);
        }
        if ($action === 'noop') {
            seller_flash('没有需要执行的操作。');
        }
    } catch (RuntimeException $error) {
        $seller_action_success = false;
        try {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
        } catch (PDOException $rollbackError) {
            error_log('Seller transaction rollback failed: ' . $rollbackError->getMessage());
        }
        if ($error instanceof PDOException) {
            error_log('Seller database action failed: ' . $error->getMessage());
            $driverCode = (int) ($error->errorInfo[1] ?? 0);
            $message = match ($driverCode) {
                1153 => '当前数据库接收的单张图片大小有限，请压缩图片后重试。',
                2006, 2013 => '数据库连接中断，刷新商品列表确认是否已保存，再重试。',
                default => (string) ($error->errorInfo[2] ?? ''),
            };
            seller_flash($message !== '' ? $message : '操作失败，请稍后重试。');
        }
        seller_flash($error->getMessage());
    }
}

$categoriesStmt = $pdo->prepare('SELECT category_id, name FROM category ORDER BY category_id');
$categoriesStmt->execute();
$categories = $categoriesStmt->fetchAll();
$productsStmt = $pdo->prepare(
    'SELECT p.*, c.name AS category_name,
            EXISTS (SELECT 1 FROM report r
                    WHERE r.product_id = p.product_id AND r.status = \'pending\') AS pending_report,
            (SELECT COUNT(*) FROM `order` o
              WHERE o.product_id = p.product_id
                AND o.status IN (\'pending_payment\',\'paid\',\'awaiting_meetup\')) AS active_orders,
            (SELECT pi.image_id FROM product_image pi
              WHERE pi.product_id = p.product_id
              ORDER BY pi.is_cover DESC, pi.sort_order ASC, pi.image_id ASC LIMIT 1) AS cover_id
       FROM product p
       LEFT JOIN category c ON c.category_id = p.category_id
      WHERE p.user_id = ? AND ' . SELLER_VISIBLE_PRODUCT_SQL . '
      ORDER BY p.product_id DESC'
);
$productsStmt->execute([$userId]);
$products = $productsStmt->fetchAll();

$ordersStmt = $pdo->prepare(
    "SELECT o.*, p.title, p.requires_shipping, u.nickname AS buyer
       FROM `order` o
       JOIN product p ON p.product_id = o.product_id
       JOIN `user` u ON u.user_id = o.user_id
      WHERE p.user_id = ? AND o.deleted_at IS NULL
      ORDER BY o.created_at DESC, o.order_id DESC"
);
$ordersStmt->execute([$userId]);
$orders = $ordersStmt->fetchAll();

$editProduct = null;
if ($tab === 'edit') {
    $editStmt = $pdo->prepare(
        'SELECT p.*, (SELECT pi.image_id FROM product_image pi WHERE pi.product_id = p.product_id ORDER BY pi.is_cover DESC, pi.sort_order ASC, pi.image_id ASC LIMIT 1) AS cover_id
           FROM product p WHERE p.product_id = ? AND p.user_id = ?'
    );
    $editStmt->execute([(int) ($_GET['id'] ?? 0), $userId]);
    $editProduct = $editStmt->fetch() ?: null;
    if (!$editProduct) {
        $tab = 'products';
        $flash = '商品不存在或不属于当前账号。';
    }
}

$orderDetail = null;
if ($tab === 'order') {
    $orderStmt = $pdo->prepare(
        "SELECT o.*, p.title, p.requires_shipping, u.nickname AS buyer
           FROM `order` o
           JOIN product p ON p.product_id = o.product_id
           JOIN `user` u ON u.user_id = o.user_id
          WHERE o.order_id = ? AND p.user_id = ?"
    );
    $orderStmt->execute([(int) ($_GET['id'] ?? 0), $userId]);
    $orderDetail = $orderStmt->fetch() ?: null;
    if (!$orderDetail) {
        $tab = 'orders';
        $flash = '订单不存在或不属于当前账号。';
    }
}

function seller_product_image(array $product): string
{
    if (!empty($product['cover_id'])) {
        return 'api/image.php?id=' . (int) $product['cover_id'] . '&v=3';
    }
    return 'assets/photo-placeholder.png';
}

function seller_tab_url(string $tab, array $extra = []): string
{
    return 'seller.php?' . http_build_query(array_merge(['tab' => $tab], $extra));
}
?>
<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>卖家中心 · 会拾</title>
<link rel="stylesheet" href="styles.css">
<link rel="stylesheet" href="experience.css">
<link rel="stylesheet" href="polish.css">
<link rel="stylesheet" href="brand-intro.css">
<link rel="stylesheet" href="auth.css">
<link rel="stylesheet" href="timing.css">
<link rel="stylesheet" href="role-switch.css">
<link rel="stylesheet" href="seller.css">
<link rel="stylesheet" href="seller-motion.css">
<link rel="icon" type="image/svg+xml" href="assets/huishi-logo.svg">
<style>
.seller-main .timing-corner{max-width:min(560px,calc(100vw - 32px));max-height:40vh;overflow:auto}
.seller-main .timing-corner details{font-size:12px;text-align:left;margin-top:8px}
.seller-main .timing-corner summary{cursor:pointer}
.seller-main .timing-corner ol{padding-left:22px}
.seller-main .timing-corner code{white-space:normal;overflow-wrap:anywhere}
</style>
</head>
<body data-page="seller">
<header class="seller-header">
  <a class="brand" href="index.php"><span class="logo"><img src="assets/huishi-logo.svg" alt=""></span>会拾<span class="brand-en">HUI SHI / CAMPUS</span></a>
  <nav aria-label="卖家导航">
    <a href="index.php#browse">发现闲置</a>
    <a class="<?= $tab === 'products' ? 'nav-active' : '' ?>" href="<?= seller_tab_url('products') ?>">我的商品</a>
    <a class="<?= $tab === 'publish' ? 'nav-active' : '' ?>" href="<?= seller_tab_url('publish') ?>">发布闲置</a>
    <a class="<?= in_array($tab, ['orders','order'], true) ? 'nav-active' : '' ?>" href="<?= seller_tab_url('orders') ?>">卖家订单</a>
  </nav>
  <div class="account-menu">
    <div class="mode-switch" role="group" aria-label="切换买家或卖家身份">
      <a class="mode-link" href="index.php" title="买家集市">
        <svg viewBox="0 0 24 24" fill="none" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 8h14l-1.4 12H6.4L5 8Z"/><path d="M9 9V6a3 3 0 0 1 6 0v3"/></svg>买家
      </a>
      <a class="mode-link is-active" href="seller.php" aria-current="page" title="卖家中心">
        <svg viewBox="0 0 24 24" fill="none" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 16V4"/><path d="m7 9 5-5 5 5"/><path d="M5 15v4h14v-4"/></svg>卖家
      </a>
    </div>
    <span class="account-name"><?= escape($user['nickname']) ?></span>
    <a href="profile.php">我的主页</a>
    <?php if ($user['role'] === 'administrator'): ?><a href="admin.php">管理后台</a><?php endif; ?>
    <form method="post" action="logout.php"><input type="hidden" name="csrf" value="<?= escape(csrfToken()) ?>"><button type="submit">退出</button></form>
  </div>
</header>
<div class="announcement">会拾卖家中心 <span> / </span> 发布闲置，让好物遇见下一位主人</div>
<main class="seller-main">
  <?php if ($flash !== ''): ?><p class="notice" role="status"><?= escape($flash) ?></p><?php endif; ?>

  <?php if ($tab === 'publish' || ($tab === 'edit' && $editProduct)): ?>
    <div class="pagehead"><span class="eyebrow"><?= $tab === 'edit' ? 'EDIT PRODUCT' : 'PASS IT ON' ?></span><h1><?= $tab === 'edit' ? '编辑商品' : '为好物，找个新主人' ?></h1><p class="muted"><?= $tab === 'edit' ? '修改后买家会立即看到新信息。' : '清晰的照片和真实的描述，让好物找到下一位主人。' ?></p></div>
    <form class="panel" method="post" enctype="multipart/form-data" action="seller.php">
      <input type="hidden" name="csrf" value="<?= escape(csrfToken()) ?>">
      <input type="hidden" name="action" value="<?= $tab === 'edit' ? 'update' : 'create' ?>">
      <?php if ($editProduct): ?><input type="hidden" name="product_id" value="<?= (int) $editProduct['product_id'] ?>"><?php endif; ?>
      <div class="upload">
        <label>商品照片<input type="file" name="images[]" accept="image/jpeg,image/png,image/webp" multiple></label>
        <p class="formnote">支持 JPG、PNG、WebP，最多 4 张，每张不超过 4 MB；第一张作为封面。<?= $editProduct ? '不选择则保留原图。' : '' ?></p>
      </div>
      <label>商品名称<input name="title" required maxlength="100" value="<?= escape($editProduct['title'] ?? '') ?>" placeholder="例如：数据库课程教材"></label>
      <div class="formgrid">
        <label>分类<select name="category" required>
          <?php foreach ($categories as $category): ?>
            <option value="<?= (int) $category['category_id'] ?>" <?= (int) ($editProduct['category_id'] ?? 0) === (int) $category['category_id'] ? 'selected' : '' ?>><?= escape($category['name']) ?></option>
          <?php endforeach; ?>
        </select></label>
        <label>价格（元）<input name="price" type="number" min="0.01" max="999999.99" step="0.01" required value="<?= escape((string) ($editProduct['price'] ?? '')) ?>" placeholder="0.00"></label>
      </div>
      <label>商品成色<select name="condition" required>
        <?php foreach (CONDITIONS as $value => $label): ?>
          <option value="<?= escape($value) ?>" <?= ($editProduct['item_condition'] ?? '') === $value ? 'selected' : '' ?>><?= escape($label) ?></option>
        <?php endforeach; ?>
      </select></label>
      <label>商品描述<textarea name="description" required maxlength="2000" placeholder="说明使用情况、包含的物品和需要注意的小瑕疵…"><?= escape($editProduct['description'] ?? '') ?></textarea></label>
      <fieldset>
        <legend>交付方式</legend>
        <div class="choices">
          <label class="choice"><input type="radio" name="delivery" value="meetup" <?= (int) ($editProduct['requires_shipping'] ?? 1) === 1 ? 'checked' : '' ?>><span>发货后面交<small>买家付款后由卖家确认发货，约定校内面交。</small></span></label>
          <label class="choice"><input type="radio" name="delivery" value="none" <?= (int) ($editProduct['requires_shipping'] ?? 1) === 0 ? 'checked' : '' ?>><span>无需发货<small>付款后由买家确认收货。</small></span></label>
        </div>
      </fieldset>
      <button type="submit"><?= $tab === 'edit' ? '保存修改' : '发布商品' ?></button>
      <?php if ($editProduct): ?><a href="<?= seller_tab_url('products') ?>" class="button secondary">取消</a><?php endif; ?>
    </form>

  <?php elseif ($tab === 'orders'): ?>
    <div class="pagehead"><span class="eyebrow">SELLER ORDERS</span><h1>卖家订单</h1><p class="muted">买家付款后，面交订单可以在这里确认发货。</p></div>
    <?php if (!$orders): ?>
      <div class="panel empty"><h2>还没有卖家订单</h2><p class="muted">发布商品后，买家的订单会出现在这里。</p></div>
    <?php else: ?>
      <?php foreach ($orders as $order): ?>
        <article class="panel order-card">
          <div class="row"><span class="muted"><?= escape($order['order_no']) ?> · <?= escape((string) $order['created_at']) ?></span><span class="statuslabel"><?= escape(ORDER_LABELS[$order['status']] ?? $order['status']) ?></span></div>
          <div class="listitem">
            <div class="grow"><h3><?= escape($order['title']) ?></h3><p class="muted">买家 <?= escape($order['buyer']) ?> · <?= (int) $order['requires_shipping'] === 0 ? '无需发货' : '发货后面交' ?></p></div>
            <strong>¥<?= number_format((float) $order['unit_price'], 2) ?></strong>
          </div>
          <div class="row rule"><span class="muted"><?= (int) $order['requires_shipping'] === 0 ? '付款后由买家确认收货' : escape((string) ($order['meetup_place'] ?? '')) ?></span><a class="button secondary" href="<?= seller_tab_url('order', ['id' => $order['order_id']]) ?>">查看订单 →</a></div>
        </article>
      <?php endforeach; ?>
    <?php endif; ?>

  <?php elseif ($tab === 'order' && $orderDetail): ?>
    <div class="pagehead"><span class="eyebrow">ORDER DETAILS</span><h1><?= escape(ORDER_LABELS[$orderDetail['status']] ?? $orderDetail['status']) ?></h1><p class="muted"><?= escape($orderDetail['order_no']) ?></p></div>
    <div class="split">
      <section class="panel">
        <div class="listitem"><div class="grow"><h2><?= escape($orderDetail['title']) ?></h2><span class="price">¥<?= number_format((float) $orderDetail['unit_price'], 2) ?></span></div></div>
        <dl>
          <div><dt>买家</dt><dd><?= escape($orderDetail['buyer']) ?></dd></div>
          <div><dt>下单时间</dt><dd><?= escape((string) $orderDetail['created_at']) ?></dd></div>
          <div><dt>交付方式</dt><dd><?= (int) $orderDetail['requires_shipping'] === 0 ? '无需发货' : '发货后面交' ?></dd></div>
          <?php if ((int) $orderDetail['requires_shipping'] === 1): ?><div><dt>面交地点</dt><dd><?= escape((string) ($orderDetail['meetup_place'] ?? '')) ?></dd></div><?php endif; ?>
          <div><dt>付款时间</dt><dd><?= escape((string) ($orderDetail['paid_at'] ?? '尚未付款')) ?></dd></div>
          <div><dt>完成时间</dt><dd><?= escape((string) ($orderDetail['completed_at'] ?? '尚未完成')) ?></dd></div>
        </dl>
      </section>
      <aside class="panel">
        <h2>处理订单</h2>
        <?php if ($orderDetail['status'] === 'paid' && (int) $orderDetail['requires_shipping'] === 1): ?>
          <form method="post" action="seller.php" class="handover-form">
            <input type="hidden" name="csrf" value="<?= escape(csrfToken()) ?>">
            <input type="hidden" name="action" value="ship">
            <input type="hidden" name="order_id" value="<?= (int) $orderDetail['order_id'] ?>">
            <label class="field">买家面交码
              <input name="handover_code" inputmode="numeric" pattern="[0-9]{4}" maxlength="4" required placeholder="4 位数字" autocomplete="one-time-code">
            </label>
            <p class="formnote">面交时让买家打开「我的订单」读出 4 位面交码，核对通过才算交付。</p>
            <button type="submit" class="wide">核对并确认交付</button>
          </form>        <?php elseif ((int) $orderDetail['requires_shipping'] === 0): ?>
          <p class="muted">无需发货，等待买家确认收货。</p>
        <?php elseif ($orderDetail['status'] === 'awaiting_meetup'): ?>
          <p class="muted">已确认发货，等待买家面交后确认收货。</p>
        <?php else: ?>
          <p class="muted">当前状态没有需要卖家执行的操作。</p>
        <?php endif; ?>
        <a href="<?= seller_tab_url('orders') ?>">返回订单列表 →</a>
      </aside>
    </div>

  <?php else: ?>
    <div class="pagehead"><span class="eyebrow">MY PRODUCTS</span><h1>我的商品</h1><p class="muted">管理已发布的闲置；有有效订单时不能编辑或删除。</p></div>
    <?php if (!$products): ?>
      <div class="panel empty"><h2>还没有发布商品</h2><p class="muted">把第一件闲置交给会拾吧。</p><a class="button" href="<?= seller_tab_url('publish') ?>">发布商品</a></div>
    <?php else: ?>
      <div class="grid seller-grid">
        <?php foreach ($products as $product): ?>
          <?php $active = (int) $product['active_orders'] > 0; $editable = $product['status'] === 'available' && !$active; $deletable = $product['status'] === 'available' && !$active; ?>
          <?php $underReview = (bool) $product['pending_report']; ?>
          <article class="card seller-card">
            <img src="<?= escape(seller_product_image($product)) ?>" alt="<?= escape($product['title']) ?>" loading="lazy">
            <div class="body">
              <div class="row"><span class="tag<?= $underReview ? ' tag-under-review' : '' ?>"><?= escape($underReview ? '被举报待审核' : (PRODUCT_LABELS[$product['status']] ?? $product['status'])) ?></span><span class="muted"><?= (int) $product['requires_shipping'] === 0 ? '无需发货' : '发货后面交' ?></span></div>
              <h3><?= escape($product['title']) ?></h3>
              <div class="row"><span class="price">¥<?= number_format((float) $product['price'], 2) ?></span><span class="muted"><?= escape((string) ($product['category_name'] ?? '')) ?></span></div>
              <div class="actions">
                <?php if ($editable): ?><a class="button secondary" href="<?= seller_tab_url('edit', ['id' => $product['product_id']]) ?>">编辑商品</a><?php else: ?><button class="secondary" disabled>暂不可编辑</button><?php endif; ?>
                <?php if ($deletable): ?>
                  <form method="post" action="seller.php" onsubmit="return confirm('确认删除商品？');"><input type="hidden" name="csrf" value="<?= escape(csrfToken()) ?>"><input type="hidden" name="action" value="delete"><input type="hidden" name="product_id" value="<?= (int) $product['product_id'] ?>"><button class="danger" type="submit">删除</button></form>
                <?php endif; ?>
              </div>
              <?php if ($active): ?><p class="formnote">有效订单进行中，暂不可编辑或删除。</p><?php endif; ?>
            </div>
          </article>
        <?php endforeach; ?>
      </div>
    <?php endif; ?>
  <?php endif; ?>

  <div class="timing-corner" role="status">
    <?= login_query_notice() ?>
    <?php if (is_array($previousSqlResult)): ?>
      <?php $actionLabels = ['create' => '发布商品', 'update' => '编辑商品', 'delete' => '删除商品', 'ship' => '确认发货', 'noop' => '操作']; ?>
      <?= seller_timing_html($previousSqlResult['entries'], ($actionLabels[$previousSqlResult['action']] ?? '操作') . ($previousSqlResult['success'] ? ' SQL 总耗时' : '未保存 · SQL 总耗时'), $previousSqlResult['action'] === 'create' ? 1000.0 : 2000.0) ?>
    <?php endif; ?>
    <?= seller_timing_html($seller_sql_timings, '页面查询 SQL 总耗时') ?>
    <?= timing_badge(timing_ms($pageStarted), 2000.0, '卖家页面处理耗时') ?>
  </div>
</main>
<script src="seller-motion.js" defer></script>
</body>
</html>



