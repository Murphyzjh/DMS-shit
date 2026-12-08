<?php
/**
 * Seller center: my products, publish/edit, seller orders.
 *
 * Reuses the seller module's CSS/visual language but writes to the shared
 * product / product_image / order tables instead of localStorage.
 */
declare(strict_types=1);

require __DIR__ . '/../core/auth.php';
require __DIR__ . '/../core/timing.php';
require __DIR__ . '/../core/product-visibility.php';
require __DIR__ . '/../core/handover.php';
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
        return $html . '<p>No SQL was run for this action.</p>';
    }
    $html .= '<details><summary>SQL details</summary><ol>';
    foreach ($entries as $entry) {
        $sql = preg_replace('/\s+/', ' ', trim($entry['sql']));
        $limit = preg_match('/^INSERT\b/i', $sql) ? 1000.0 : 2000.0;
        $html .= '<li>' . timing_badge((float) $entry['ms'], $limit, $entry['ok'] ? 'SQL time' : 'SQL failure time')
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
    'New' => 'New',
    'Like new' => 'Like new',
    'Good' => 'Good',
    'Fair' => 'Fair',
    'Not applicable' => 'Not applicable',
];
const ORDER_LABELS = [
    'pending_payment' => 'Pending payment',
    'paid' => 'Paid',
    'awaiting_meetup' => 'Awaiting meetup',
    'completed' => 'Completed',
    'cancelled' => 'Cancelled',
];
const PRODUCT_LABELS = [
    'available' => 'Available',
    'reserved' => 'Reserved',
    'sold' => 'Sold',
    'removed' => 'Removed',
];

function seller_flash(string $message): never
{
    seller_remember_timing($GLOBALS['seller_action_success'] ?? true);
    $_SESSION['seller_flash'] = $message;
    redirect('seller.php?tab=products');
}

// Validate the uploaded files before they reach the product image table.
function seller_uploaded_images(): array
{
    if (empty($_FILES['images']) || !is_array($_FILES['images']['name'])) {
        return [];
    }
    $images = [];
    $allowed = ['image/jpeg', 'image/png', 'image/webp'];
    $count = count($_FILES['images']['name']);
    if ($count > 4) {
        throw new RuntimeException('You can upload up to 4 product photos.');
    }
    for ($i = 0; $i < $count; $i++) {
        $error = (int) $_FILES['images']['error'][$i];
        if ($error === UPLOAD_ERR_NO_FILE) {
            continue;
        }
        if ($error !== UPLOAD_ERR_OK) {
            throw new RuntimeException('Image upload failed. Please try again.');
        }
        $tmp = (string) $_FILES['images']['tmp_name'][$i];
        if (!is_uploaded_file($tmp)) {
            throw new RuntimeException('Image upload validation failed.');
        }
        if ((int) $_FILES['images']['size'][$i] > 4 * 1024 * 1024) {
            throw new RuntimeException('Each image must be 4 MB or smaller.');
        }
        $mime = (new finfo(FILEINFO_MIME_TYPE))->file($tmp);
        if (!in_array($mime, $allowed, true)) {
            throw new RuntimeException('Only JPG, PNG and WebP images are supported.');
        }
        $data = file_get_contents($tmp);
        if ($data === false || $data === '') {
            throw new RuntimeException('Could not read the image.');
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
            throw new RuntimeException('The database has a per-image size limit. Compress the image and try again.');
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

// Normalize listing fields before the publish and edit paths use them.
function seller_read_form(): array
{
    $title = trim((string) ($_POST['title'] ?? ''));
    $price = (float) ($_POST['price'] ?? 0);
    $categoryId = (int) ($_POST['category'] ?? 0);
    $condition = (string) ($_POST['condition'] ?? '');
    $description = trim((string) ($_POST['description'] ?? ''));
    $delivery = (string) ($_POST['delivery'] ?? 'meetup');

    if ($title === '' || mb_strlen($title) > 100) {
        throw new RuntimeException('Product title is required and must be 100 characters or fewer.');
    }
    if ($price <= 0 || $price > 999999.99) {
        throw new RuntimeException('Enter a valid price.');
    }
    if ($categoryId <= 0) {
        throw new RuntimeException('Choose a product category.');
    }
    if (!array_key_exists($condition, CONDITIONS)) {
        throw new RuntimeException('Choose a product condition.');
    }
    if ($description === '' || mb_strlen($description) > 2000) {
        throw new RuntimeException('Product description is required and must be 2000 characters or fewer.');
    }
    if (!in_array($delivery, ['meetup', 'none'], true)) {
        throw new RuntimeException('Choose a delivery method.');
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
            seller_flash('Product published. Buyers can now see it in the market.');
        }

        if ($action === 'update') {
            $productId = (int) ($_POST['product_id'] ?? 0);
            $check = $pdo->prepare('SELECT product_id FROM product WHERE product_id = ? AND user_id = ?');
            $check->execute([$productId, $userId]);
            if (!$check->fetchColumn()) {
                throw new RuntimeException('Product not found or not owned by this account.');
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
            seller_flash('Product updated.');
        }

        if ($action === 'delete') {
            $productId = (int) ($_POST['product_id'] ?? 0);
            $pdo->prepare('UPDATE product SET status = ?, deleted_at = COALESCE(deleted_at, NOW()) WHERE product_id = ? AND user_id = ? AND status <> \'removed\'')
                ->execute(['removed', $productId, $userId]);
            seller_flash('Product deleted. Buyers and sellers will no longer see it; past orders are kept.');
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
                throw new RuntimeException('Only paid meetup orders can be confirmed as delivered.');
            }
            $attempts = (int) ($_SESSION['handover_attempts'][(string) $orderId] ?? 0);
            if ($attempts >= 5) {
                throw new RuntimeException('Too many handover code attempts. Ask the buyer to check the order page, then refresh and try again.');
            }
            if (!handover_code_matches((string) $order['order_no'], (string) ($_POST['handover_code'] ?? ''))) {
                $_SESSION['handover_attempts'][(string) $orderId] = $attempts + 1;
                throw new RuntimeException('Incorrect handover code. Ask the buyer to open My orders and read out the 4-digit handover code.');
            }
            unset($_SESSION['handover_attempts'][(string) $orderId]);
            $pdo->prepare('UPDATE `order` SET status = ? WHERE order_id = ?')->execute(['awaiting_meetup', $orderId]);
            seller_remember_timing(true);
            $_SESSION['seller_flash'] = 'Handover code verified. Delivery confirmed. Waiting for the buyer to confirm receipt.';
            redirect('seller.php?tab=order&id=' . $orderId);
        }
        if ($action === 'noop') {
            seller_flash('Nothing to do.');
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
                1153 => 'The database has a per-image size limit. Compress the image and try again.',
                2006, 2013 => 'Database connection lost. Refresh the product list to check whether it was saved, then try again.',
                default => (string) ($error->errorInfo[2] ?? ''),
            };
            seller_flash($message !== '' ? $message : 'Action failed. Please try again later.');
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
        $flash = 'Product not found or not owned by this account.';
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
        $flash = 'Order not found or not owned by this account.';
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
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Seller Center · HUI SHI</title>
<link rel="stylesheet" href="ui/core/styles.css">
<link rel="stylesheet" href="ui/core/experience.css">
<link rel="stylesheet" href="ui/core/polish.css">
<link rel="stylesheet" href="ui/core/brand-intro.css">
<link rel="stylesheet" href="ui/account/auth.css">
<link rel="stylesheet" href="ui/core/timing.css">
<link rel="stylesheet" href="ui/core/role-switch.css">
<link rel="stylesheet" href="ui/seller/seller.css">
<link rel="stylesheet" href="ui/seller/seller-motion.css">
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
  <a class="brand" href="index.php"><span class="logo"><img src="assets/huishi-logo.svg" alt=""></span>HUI SHI<span class="brand-en">HUI SHI / CAMPUS</span></a>
  <nav aria-label="Seller navigation">
    <a href="index.php#browse">Discover</a>
    <a class="<?= $tab === 'products' ? 'nav-active' : '' ?>" href="<?= seller_tab_url('products') ?>">My products</a>
    <a class="<?= $tab === 'publish' ? 'nav-active' : '' ?>" href="<?= seller_tab_url('publish') ?>">Publish item</a>
    <a class="<?= in_array($tab, ['orders','order'], true) ? 'nav-active' : '' ?>" href="<?= seller_tab_url('orders') ?>">Seller orders</a>
  </nav>
  <div class="account-menu">
    <div class="mode-switch" role="group" aria-label="Switch between Buyer and Seller">
      <a class="mode-link" href="index.php" title="Buyer market">
        <svg viewBox="0 0 24 24" fill="none" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 8h14l-1.4 12H6.4L5 8Z"/><path d="M9 9V6a3 3 0 0 1 6 0v3"/></svg>Buyer
      </a>
      <a class="mode-link is-active" href="seller.php" aria-current="page" title="Seller Center">
        <svg viewBox="0 0 24 24" fill="none" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 16V4"/><path d="m7 9 5-5 5 5"/><path d="M5 15v4h14v-4"/></svg>Seller
      </a>
    </div>
    <span class="account-name"><?= escape($user['nickname']) ?></span>
    <a href="profile.php">My profile</a>
    <?php if ($user['role'] === 'administrator'): ?><a href="admin.php">Admin</a><?php endif; ?>
    <form method="post" action="logout.php"><input type="hidden" name="csrf" value="<?= escape(csrfToken()) ?>"><button type="submit">Log out</button></form>
  </div>
</header>
<div class="announcement">HUI SHI Seller Center <span> / </span> Publish second-hand items and let good things find a new owner</div>
<main class="seller-main">
  <?php if ($flash !== ''): ?><p class="notice" role="status"><?= escape($flash) ?></p><?php endif; ?>

  <?php if ($tab === 'publish' || ($tab === 'edit' && $editProduct)): ?>
    <div class="pagehead"><span class="eyebrow"><?= $tab === 'edit' ? 'EDIT PRODUCT' : 'PASS IT ON' ?></span><h1><?= $tab === 'edit' ? 'Edit product' : 'Find a new owner for your item' ?></h1><p class="muted"><?= $tab === 'edit' ? 'Buyers will see your changes immediately.' : 'Clear photos and honest descriptions help your item find a new owner.' ?></p></div>
    <form class="panel" method="post" enctype="multipart/form-data" action="seller.php">
      <input type="hidden" name="csrf" value="<?= escape(csrfToken()) ?>">
      <input type="hidden" name="action" value="<?= $tab === 'edit' ? 'update' : 'create' ?>">
      <?php if ($editProduct): ?><input type="hidden" name="product_id" value="<?= (int) $editProduct['product_id'] ?>"><?php endif; ?>
      <div class="upload">
        <label>Product photos<input type="file" name="images[]" accept="image/jpeg,image/png,image/webp" multiple></label>
        <p class="formnote">JPG, PNG or WebP; up to 4 images, each 4 MB or smaller; the first image is the cover.<?= $editProduct ? ' Leave empty to keep the current images.' : '' ?></p>
      </div>
      <label>Product title<input name="title" required maxlength="100" value="<?= escape($editProduct['title'] ?? '') ?>" placeholder="e.g. Database course textbook"></label>
      <div class="formgrid">
        <label>Category<select name="category" required>
          <?php foreach ($categories as $category): ?>
            <option value="<?= (int) $category['category_id'] ?>" <?= (int) ($editProduct['category_id'] ?? 0) === (int) $category['category_id'] ? 'selected' : '' ?>><?= escape($category['name']) ?></option>
          <?php endforeach; ?>
        </select></label>
        <label>Price (CNY)<input name="price" type="number" min="0.01" max="999999.99" step="0.01" required value="<?= escape((string) ($editProduct['price'] ?? '')) ?>" placeholder="0.00"></label>
      </div>
      <label>Condition<select name="condition" required>
        <?php foreach (CONDITIONS as $value => $label): ?>
          <option value="<?= escape($value) ?>" <?= ($editProduct['item_condition'] ?? '') === $value ? 'selected' : '' ?>><?= escape($label) ?></option>
        <?php endforeach; ?>
      </select></label>
      <label>Description<textarea name="description" required maxlength="2000" placeholder="Describe how it was used, what is included, and any small flaws to note…"><?= escape($editProduct['description'] ?? '') ?></textarea></label>
      <fieldset>
        <legend>Delivery</legend>
        <div class="choices">
          <label class="choice"><input type="radio" name="delivery" value="meetup" <?= (int) ($editProduct['requires_shipping'] ?? 1) === 1 ? 'checked' : '' ?>><span>Meetup after delivery<small>After payment, the seller confirms delivery and you arrange a campus meetup.</small></span></label>
          <label class="choice"><input type="radio" name="delivery" value="none" <?= (int) ($editProduct['requires_shipping'] ?? 1) === 0 ? 'checked' : '' ?>><span>No delivery needed<small>The buyer confirms receipt after payment.</small></span></label>
        </div>
      </fieldset>
      <button type="submit"><?= $tab === 'edit' ? 'Save changes' : 'Publish product' ?></button>
      <?php if ($editProduct): ?><a href="<?= seller_tab_url('products') ?>" class="button secondary">Cancel</a><?php endif; ?>
    </form>

  <?php elseif ($tab === 'orders'): ?>
    <div class="pagehead"><span class="eyebrow">SELLER ORDERS</span><h1>Seller orders</h1><p class="muted">After a buyer pays, you can confirm delivery for meetup orders here.</p></div>
    <?php if (!$orders): ?>
      <div class="panel empty"><h2>No seller orders yet</h2><p class="muted">Buyer orders will appear here once you publish products.</p></div>
    <?php else: ?>
      <?php foreach ($orders as $order): ?>
        <article class="panel order-card">
          <div class="row"><span class="muted"><?= escape($order['order_no']) ?> · <?= escape((string) $order['created_at']) ?></span><span class="statuslabel"><?= escape(ORDER_LABELS[$order['status']] ?? $order['status']) ?></span></div>
          <div class="listitem">
            <div class="grow"><h3><?= escape($order['title']) ?></h3><p class="muted">Buyer <?= escape($order['buyer']) ?> · <?= (int) $order['requires_shipping'] === 0 ? 'No delivery needed' : 'Meetup after delivery' ?></p></div>
            <strong>¥<?= number_format((float) $order['unit_price'], 2) ?></strong>
          </div>
          <div class="row rule"><span class="muted"><?= (int) $order['requires_shipping'] === 0 ? 'Buyer confirms receipt after payment' : escape((string) ($order['meetup_place'] ?? '')) ?></span><a class="button secondary" href="<?= seller_tab_url('order', ['id' => $order['order_id']]) ?>">View order →</a></div>
        </article>
      <?php endforeach; ?>
    <?php endif; ?>

  <?php elseif ($tab === 'order' && $orderDetail): ?>
    <div class="pagehead"><span class="eyebrow">ORDER DETAILS</span><h1><?= escape(ORDER_LABELS[$orderDetail['status']] ?? $orderDetail['status']) ?></h1><p class="muted"><?= escape($orderDetail['order_no']) ?></p></div>
    <div class="split">
      <section class="panel">
        <div class="listitem"><div class="grow"><h2><?= escape($orderDetail['title']) ?></h2><span class="price">¥<?= number_format((float) $orderDetail['unit_price'], 2) ?></span></div></div>
        <dl>
          <div><dt>Buyer</dt><dd><?= escape($orderDetail['buyer']) ?></dd></div>
          <div><dt>Ordered at</dt><dd><?= escape((string) $orderDetail['created_at']) ?></dd></div>
          <div><dt>Delivery</dt><dd><?= (int) $orderDetail['requires_shipping'] === 0 ? 'No delivery needed' : 'Meetup after delivery' ?></dd></div>
          <?php if ((int) $orderDetail['requires_shipping'] === 1): ?><div><dt>Meetup location</dt><dd><?= escape((string) ($orderDetail['meetup_place'] ?? '')) ?></dd></div><?php endif; ?>
          <div><dt>Paid at</dt><dd><?= escape((string) ($orderDetail['paid_at'] ?? 'Not paid yet')) ?></dd></div>
          <div><dt>Completed at</dt><dd><?= escape((string) ($orderDetail['completed_at'] ?? 'Not completed yet')) ?></dd></div>
        </dl>
      </section>
      <aside class="panel">
        <h2>Manage order</h2>
        <?php if ($orderDetail['status'] === 'paid' && (int) $orderDetail['requires_shipping'] === 1): ?>
          <form method="post" action="seller.php" class="handover-form">
            <input type="hidden" name="csrf" value="<?= escape(csrfToken()) ?>">
            <input type="hidden" name="action" value="ship">
            <input type="hidden" name="order_id" value="<?= (int) $orderDetail['order_id'] ?>">
            <label class="field">Buyer handover code
              <input name="handover_code" inputmode="numeric" pattern="[0-9]{4}" maxlength="4" required placeholder="4 digits" autocomplete="one-time-code">
            </label>
            <p class="formnote">At the meetup, ask the buyer to open My orders and read out the 4-digit handover code. Delivery is confirmed only after it matches.</p>
            <button type="submit" class="wide">Verify and confirm delivery</button>
          </form>        <?php elseif ((int) $orderDetail['requires_shipping'] === 0): ?>
          <p class="muted">No delivery needed. Waiting for the buyer to confirm receipt.</p>
        <?php elseif ($orderDetail['status'] === 'awaiting_meetup'): ?>
          <p class="muted">Delivery confirmed. Waiting for the buyer to confirm receipt after the meetup.</p>
        <?php else: ?>
          <p class="muted">No seller action is needed for this status.</p>
        <?php endif; ?>
        <a href="<?= seller_tab_url('orders') ?>">Back to order list →</a>
      </aside>
    </div>

  <?php else: ?>
    <div class="pagehead"><span class="eyebrow">MY PRODUCTS</span><h1>My products</h1><p class="muted">Manage your published second-hand items; products with active orders cannot be edited or deleted.</p></div>
    <?php if (!$products): ?>
      <div class="panel empty"><h2>No products published yet</h2><p class="muted">Give your first second-hand item to HUI SHI.</p><a class="button" href="<?= seller_tab_url('publish') ?>">Publish product</a></div>
    <?php else: ?>
      <div class="grid seller-grid">
        <?php foreach ($products as $product): ?>
          <?php $active = (int) $product['active_orders'] > 0; $editable = $product['status'] === 'available' && !$active; $deletable = $product['status'] === 'available' && !$active; ?>
          <?php $underReview = (bool) $product['pending_report']; ?>
          <article class="card seller-card">
            <img src="<?= escape(seller_product_image($product)) ?>" alt="<?= escape($product['title']) ?>" loading="lazy">
            <div class="body">
              <div class="row"><span class="tag<?= $underReview ? ' tag-under-review' : '' ?>"><?= escape($underReview ? 'Reported, under review' : (PRODUCT_LABELS[$product['status']] ?? $product['status'])) ?></span><span class="muted"><?= (int) $product['requires_shipping'] === 0 ? 'No delivery needed' : 'Meetup after delivery' ?></span></div>
              <h3><?= escape($product['title']) ?></h3>
              <div class="row"><span class="price">¥<?= number_format((float) $product['price'], 2) ?></span><span class="muted"><?= escape((string) ($product['category_name'] ?? '')) ?></span></div>
              <div class="actions">
                <?php if ($editable): ?><a class="button secondary" href="<?= seller_tab_url('edit', ['id' => $product['product_id']]) ?>">Edit product</a><?php else: ?><button class="secondary" disabled>Editing unavailable</button><?php endif; ?>
                <?php if ($deletable): ?>
                  <form method="post" action="seller.php" onsubmit="return confirm('Delete this product?');"><input type="hidden" name="csrf" value="<?= escape(csrfToken()) ?>"><input type="hidden" name="action" value="delete"><input type="hidden" name="product_id" value="<?= (int) $product['product_id'] ?>"><button class="danger" type="submit">Delete</button></form>
                <?php endif; ?>
              </div>
              <?php if ($active): ?><p class="formnote">An active order is in progress, so this item cannot be edited or deleted.</p><?php endif; ?>
            </div>
          </article>
        <?php endforeach; ?>
      </div>
    <?php endif; ?>
  <?php endif; ?>

  <div class="timing-corner" role="status">
    <?= login_query_notice() ?>
    <?php if (is_array($previousSqlResult)): ?>
      <?php $actionLabels = ['create' => 'Publish product', 'update' => 'Edit product', 'delete' => 'Delete product', 'ship' => 'Confirm delivery', 'noop' => 'Action']; ?>
      <?= seller_timing_html($previousSqlResult['entries'], ($actionLabels[$previousSqlResult['action']] ?? 'Action') . ($previousSqlResult['success'] ? ' SQL total time' : 'Not saved · SQL total time'), $previousSqlResult['action'] === 'create' ? 1000.0 : 2000.0) ?>
    <?php endif; ?>
    <?= seller_timing_html($seller_sql_timings, 'Page query SQL total time') ?>
    <?= timing_badge(timing_ms($pageStarted), 2000.0, 'Seller page load time') ?>
  </div>
</main>
<script src="ui/seller/seller-motion.js" defer></script>
</body>
</html>



