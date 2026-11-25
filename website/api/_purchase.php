<?php
/**
 * Shared JSON bootstrap for the purchase / cart / payment APIs.
 *
 * Uses the same session and database configuration as the account module so
 * a logged-in user from index.php is recognised without another login.
 */
declare(strict_types=1);

require_once __DIR__ . '/../auth.php';
require_once __DIR__ . '/../timing.php';
require_once __DIR__ . '/../product-visibility.php';

startAuth();
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

set_exception_handler(static function (Throwable $error): void {
    error_log($error->getMessage());
    http_response_code(500);
    echo json_encode([
        'ok' => false,
        'error' => '服务器处理请求时出错。',
    ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
});

function purchase_input(): array
{
    $raw = file_get_contents('php://input');
    if ($raw === false || $raw === '') {
        return [];
    }
    $data = json_decode($raw, true);
    return is_array($data) ? $data : [];
}

function purchase_out(array $data, int $status = 200): never
{
    http_response_code($status);
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_INVALID_UTF8_SUBSTITUTE);
    exit;
}

function purchase_fail(string $message, int $status = 400, array $extra = []): never
{
    purchase_out(array_merge(['ok' => false, 'error' => $message], $extra), $status);
}

function purchase_user(): array
{
    $user = currentUser();
    if (!$user) {
        purchase_fail('请先登录后继续。', 401);
    }
    return $user;
}

function purchase_require_post(): void
{
    if (($_SERVER['REQUEST_METHOD'] ?? 'GET') !== 'POST') {
        purchase_fail('请求方法不支持。', 405);
    }
}

function purchase_require_csrf(): void
{
    $token = (string) ($_SERVER['HTTP_X_CSRF'] ?? '');
    if (!isset($_SESSION['csrf']) || !hash_equals((string) $_SESSION['csrf'], $token)) {
        purchase_fail('页面已失效，请刷新后重试。', 403);
    }
}

function purchase_ensure_cart(PDO $pdo, int $userId): int
{
    $stmt = $pdo->prepare('SELECT cart_id FROM cart WHERE user_id = ?');
    $stmt->execute([$userId]);
    $cartId = $stmt->fetchColumn();
    if ($cartId !== false && $cartId !== null) {
        return (int) $cartId;
    }

    try {
        $pdo->prepare('INSERT INTO cart (user_id, last_update) VALUES (?, NOW())')->execute([$userId]);
    } catch (PDOException $error) {
        // A concurrent request may have created the same cart; the UNIQUE
        // constraint makes that safe to ignore.
        if ((string) $error->getCode() !== '23000') {
            throw $error;
        }
    }

    $stmt->execute([$userId]);
    return (int) $stmt->fetchColumn();
}

function purchase_touch_cart(PDO $pdo, int $cartId): void
{
    $pdo->prepare('UPDATE cart SET last_update = NOW() WHERE cart_id = ?')->execute([$cartId]);
}

function purchase_image_value(?string $path): string
{
    $path = trim((string) $path);
    if ($path === '') {
        return '';
    }
    // The schema stores image_path as MEDIUMBLOB. Existing fixtures usually
    // contain a relative path; a real blob is converted to a data URI so the
    // JSON response stays valid.
    if (preg_match('~^[A-Za-z0-9_./-]+$~', $path) === 1) {
        return $path;
    }
    return 'data:image/jpeg;base64,' . base64_encode($path);
}

/**
 * Normalise one in_cart row for the browser.
 */
function purchase_cart_row(array $row): array
{
    $productStatus = (string) ($row['product_status'] ?? 'available');
    $sellerStatus = (string) ($row['seller_status'] ?? 'active');
    $deleted = !empty($row['deleted_at']);
    $moderated = (bool) $row['under_moderation'];
    $available = !$deleted && !$moderated && $productStatus === 'available' && $sellerStatus === 'active';

    return [
        'id' => (int) $row['product_id'],
        'productId' => (int) $row['product_id'],
        'name' => (string) ($row['title'] ?? '商品'),
        'price' => (float) ($row['price'] ?? 0),
        'seller' => (string) ($row['seller'] ?? '卖家'),
        'place' => (string) ($row['place'] ?? ''),
        'condition' => (string) ($row['item_condition'] ?? ''),
        'description' => (string) ($row['description'] ?? ''),
        'categoryName' => (string) ($row['category_name'] ?? '其他'),
        'status' => $productStatus,
        'productStatus' => $productStatus,
        'cartStatus' => in_array($productStatus, ['removed', 'sold'], true) ? 'removed' : 'available',
        'available' => $available,
        'requiresShipping' => !empty($row['requires_shipping']),
        'priceAtAdd' => $row['price_at_add'] !== null ? (float) $row['price_at_add'] : null,
        'addedAt' => $row['added_at'] ?? null,
        'image' => $moderated ? 'assets/demo-placeholder.svg' : ((preg_match('~^[A-Za-z0-9_./-]+$~', (string) ($row['cover_path'] ?? '')) === 1 && ($row['cover_path'] ?? '') !== '')
            ? (string) $row['cover_path']
            : (!empty($row['cover_id'])
                ? 'api/image.php?id=' . (int) $row['cover_id'] . '&v=2'
                : purchase_image_value($row['cover_path'] ?? ''))),
    ];
}

/**
 * @return array<int, array<string, mixed>>
 */
function purchase_cart_items(PDO $pdo, int $cartId): array
{
    $stmt = $pdo->prepare(
        'SELECT ic.product_id, ic.price_at_add, ic.added_at,
                p.title, p.price, p.description, ps.status AS product_status, p.deleted_at,
                p.requires_shipping, p.item_condition,
                u.nickname AS seller,
                u.status AS seller_status,
                c.name AS category_name, (' . PRODUCT_UNDER_MODERATION_SQL . ') AS under_moderation,
                (SELECT pi.image_id FROM product_image pi
                  WHERE pi.product_id = p.product_id
                  ORDER BY pi.is_cover DESC, pi.sort_order ASC, pi.image_id ASC LIMIT 1) AS cover_id,
                (SELECT pi.image_path FROM product_image pi
                  WHERE pi.product_id = p.product_id
                  ORDER BY pi.is_cover DESC, pi.sort_order ASC, pi.image_id ASC LIMIT 1) AS cover_path
           FROM in_cart ic
           JOIN product p ON p.product_id = ic.product_id
           JOIN product_status ps ON ps.product_id = p.product_id
           JOIN `user` u ON u.user_id = p.user_id
           LEFT JOIN category c ON c.category_id = p.category_id
          WHERE ic.cart_id = ?
          ORDER BY ic.added_at DESC, ic.product_id ASC'
    );
    $stmt->execute([$cartId]);
    return array_map('purchase_cart_row', $stmt->fetchAll());
}
