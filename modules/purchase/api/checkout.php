<?php
/**
 * Checkout API: create one order per selected product.
 *
 * POST /api/checkout.php
 * { ids: [1,2], contact_name, contact_phone, meetup_place, message }
 *
 * Orders are created as pending_payment; the existing triggers fill order_no
 * and unit_price, reserve the product and reject self-purchase / duplicate
 * active orders. Cart rows stay until payment succeeds so cancelling a payment
 * keeps the items in the cart.
 */
declare(strict_types=1);

// Validate the buyer's selection before creating orders.
require __DIR__ . '/_purchase.php';

$started = timing_start();
$user = purchase_user();
$pdo = db();
purchase_require_post();
purchase_require_csrf();

$input = purchase_input();
$ids = array_values(array_unique(array_filter(array_map('intval', (array) ($input['ids'] ?? [])))));
$contactName = trim((string) ($input['contact_name'] ?? ''));
$contactPhone = trim((string) ($input['contact_phone'] ?? ''));
$meetupPlace = trim((string) ($input['meetup_place'] ?? ''));

if (!$ids) {
    purchase_fail('Please select at least one product to check out.', 422);
}
if (count($ids) > 20) {
    purchase_fail('You can check out at most 20 products at a time.', 422);
}
if ($contactName === '' || $contactPhone === '') {
    purchase_fail('Please provide a contact name and phone number.', 422);
}
if (!preg_match('/\A[0-9 +()\-]{6,20}\z/', $contactPhone)) {
    purchase_fail('The phone number format is invalid.', 422);
}
if (mb_strlen($contactName) > 30 || mb_strlen($contactPhone) > 20 || mb_strlen($meetupPlace) > 100) {
    purchase_fail('The contact information is too long.', 422);
}

$buyerId = (int) $user['user_id'];
$orders = [];

try {
    // Keep the order writes together so a failed checkout leaves no partial order.
    $pdo->beginTransaction();

    $select = $pdo->prepare(
        'SELECT p.product_id, p.price, p.user_id AS seller_id, p.status, p.deleted_at,
                p.requires_shipping, s.status AS seller_status
           FROM product p
           JOIN `user` s ON s.user_id = p.user_id
          WHERE p.product_id = ? FOR UPDATE'
    );
    $blockingReport = $pdo->prepare(
        "SELECT report_id FROM report WHERE product_id = ? AND status IN ('pending', 'approved') LIMIT 1 FOR UPDATE"
    );
    $insert = $pdo->prepare(
        "INSERT INTO `order`
            (order_no, contact_name, contact_phone, unit_price, meetup_place,
             status, created_at, user_id, product_id)
         VALUES ('', ?, ?, 0, ?, 'pending_payment', NOW(), ?, ?)"
    );
    $fetchOrder = $pdo->prepare(
        'SELECT order_id, order_no, unit_price, product_id FROM `order` WHERE order_id = ?'
    );
    $productTitle = $pdo->prepare('SELECT title FROM product WHERE product_id = ?');

    foreach ($ids as $productId) {
        $select->execute([$productId]);
        $product = $select->fetch();
        if (!$product) {
            throw new RuntimeException('The product does not exist or has been deleted.');
        }
        if (!empty($product['deleted_at']) || (string) $product['status'] !== 'available') {
            throw new RuntimeException('The product has been removed, sold, or is already in a transaction and cannot be ordered.');
        }
        if ((int) $product['seller_id'] === $buyerId) {
            throw new RuntimeException('You cannot buy your own product.');
        }
        $blockingReport->execute([$productId]);
        if ($blockingReport->fetchColumn() !== false) {
            throw new RuntimeException('This product is not available for purchase right now.');
        }
        if ((string) ($product['seller_status'] ?? 'active') !== 'active') {
            throw new RuntimeException('The seller account is banned, so this product cannot be ordered.');
        }

        $requiresMeetup = (int) $product['requires_shipping'] === 1;
        if ($requiresMeetup && $meetupPlace === '') {
            throw new RuntimeException('A meetup location is required for meetup products.');
        }

        $insert->execute([
            $contactName,
            $contactPhone,
            $requiresMeetup ? $meetupPlace : null,
            $buyerId,
            $productId,
        ]);

        $orderId = (int) $pdo->lastInsertId();
        $fetchOrder->execute([$orderId]);
        $order = $fetchOrder->fetch();
        $productTitle->execute([$productId]);
        $title = (string) $productTitle->fetchColumn();

        $orders[] = [
            'order_id' => (int) $order['order_id'],
            'order_no' => (string) $order['order_no'],
            'product_id' => $productId,
            'product_name' => $title,
            'unit_price' => (float) $order['unit_price'],
        ];
    }

    $pdo->commit();
} catch (RuntimeException $error) {
    if ($pdo->inTransaction()) {
        $pdo->rollBack();
    }
    purchase_fail($error->getMessage(), 409);
} catch (PDOException $error) {
    if ($pdo->inTransaction()) {
        $pdo->rollBack();
    }
    $databaseMessage = (string) ($error->errorInfo[2] ?? '');
    purchase_fail($databaseMessage !== '' ? $databaseMessage : 'Failed to place the order. Please try again later.', 409);
}

purchase_out([
    'ok' => true,
    'orders' => $orders,
    'ms' => timing_ms($started),
]);
