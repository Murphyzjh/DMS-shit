<?php
/**
 * Cart API.
 *
 * GET  /api/cart.php              -> current user's cart
 * POST /api/cart.php              { action: "add", product_id: 1 }
 *                                 { action: "remove", product_id: 1 }
 *                                 { action: "clear_invalid" }
 */
declare(strict_types=1);

// Resolve the signed-in buyer and dispatch the requested cart operation.
require __DIR__ . '/_purchase.php';

$started = timing_start();
$user = purchase_user();
$pdo = db();
$userId = (int) $user['user_id'];
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

$cartStmt = $pdo->prepare('SELECT cart_id FROM cart WHERE user_id = ?');
$cartStmt->execute([$userId]);
$cartId = $cartStmt->fetchColumn();
$cartId = $cartId !== false && $cartId !== null ? (int) $cartId : 0;

if ($method === 'GET') {
    purchase_out([
        'ok' => true,
        'items' => $cartId > 0 ? purchase_cart_items($pdo, $cartId) : [],
        'cartId' => $cartId,
        'ms' => timing_ms($started),
    ]);
}

purchase_require_post();
purchase_require_csrf();
$input = purchase_input();
$action = (string) ($input['action'] ?? '');
$productId = (int) ($input['product_id'] ?? 0);

if ($action === 'add') {
    if ($productId <= 0) {
        purchase_fail('Invalid product ID.', 422);
    }
    $cartId = purchase_ensure_cart($pdo, $userId);
    try {
        $add = $pdo->prepare(
            "INSERT INTO in_cart (cart_id, product_id)
             SELECT ?, p.product_id FROM product p
             WHERE p.product_id = ? AND " . BUYER_VISIBLE_PRODUCT_SQL
        );
        $add->execute([$cartId, $productId]);
        if ($add->rowCount() === 0) {
            purchase_fail('This product cannot be added to the cart right now.', 409);
        }
        purchase_touch_cart($pdo, $cartId);
    } catch (PDOException $error) {
        $message = (string) ($error->errorInfo[2] ?? $error->getMessage());
        purchase_fail($message !== '' ? $message : 'Could not add the product to the cart.', 409);
    }
} elseif ($action === 'remove') {
    if ($cartId <= 0) {
        purchase_fail('Cart not found.', 404);
    }
    $pdo->prepare('DELETE FROM in_cart WHERE cart_id = ? AND product_id = ?')->execute([$cartId, $productId]);
    purchase_touch_cart($pdo, $cartId);
} elseif ($action === 'clear_invalid') {
    if ($cartId <= 0) {
        purchase_fail('Cart not found.', 404);
    }
    $pdo->prepare(
        "DELETE ic FROM in_cart ic
           JOIN product p ON p.product_id = ic.product_id
          WHERE ic.cart_id = ?
            AND NOT (" . BUYER_VISIBLE_PRODUCT_SQL . ')'
    )->execute([$cartId]);
    purchase_touch_cart($pdo, $cartId);
} else {
    purchase_fail('Unknown action.', 422);
}

purchase_out([
    'ok' => true,
    'items' => $cartId > 0 ? purchase_cart_items($pdo, $cartId) : [],
    'cartId' => $cartId,
    'ms' => timing_ms($started),
]);
