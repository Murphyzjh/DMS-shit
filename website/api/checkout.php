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
$message = trim((string) ($input['message'] ?? ''));

if (!$ids) {
    purchase_fail('请先选择要结算的商品。', 422);
}
if (count($ids) > 20) {
    purchase_fail('一次最多结算 20 件商品。', 422);
}
if ($contactName === '' || $contactPhone === '') {
    purchase_fail('请填写联系人和联系电话。', 422);
}
if (!preg_match('/\A[0-9 +()\-]{6,20}\z/', $contactPhone)) {
    purchase_fail('联系电话格式不正确。', 422);
}
if (mb_strlen($contactName) > 30 || mb_strlen($contactPhone) > 20 || mb_strlen($meetupPlace) > 100 || mb_strlen($message) > 200) {
    purchase_fail('联系信息过长。', 422);
}

$buyerId = (int) $user['user_id'];
$orders = [];

try {
    $pdo->beginTransaction();

    $select = $pdo->prepare(
        'SELECT p.product_id, p.price, p.user_id AS seller_id, p.status, p.deleted_at,
                p.requires_shipping, s.status AS seller_status,
                (' . PRODUCT_UNDER_MODERATION_SQL . ') AS under_moderation
           FROM product p
           JOIN `user` s ON s.user_id = p.user_id
          WHERE p.product_id = ? FOR UPDATE'
    );
    $insert = $pdo->prepare(
        "INSERT INTO `order`
            (order_no, contact_name, contact_phone, unit_price, meetup_place,
             status, created_at, user_id, product_id, message)
         VALUES ('', ?, ?, 0, ?, 'pending_payment', NOW(), ?, ?, ?)"
    );
    $fetchOrder = $pdo->prepare(
        'SELECT order_id, order_no, unit_price, product_id FROM `order` WHERE order_id = ?'
    );
    $productTitle = $pdo->prepare('SELECT title FROM product WHERE product_id = ?');

    foreach ($ids as $productId) {
        $select->execute([$productId]);
        $product = $select->fetch();
        if (!$product) {
            throw new RuntimeException('商品不存在或已被删除。');
        }
        if ($product['under_moderation']) {
            throw new RuntimeException('商品正在审核，暂时无法下单。');
        }
        if (!empty($product['deleted_at']) || (string) $product['status'] !== 'available') {
            throw new RuntimeException('商品已下架、已售出或正在交易中，无法下单。');
        }
        if ((int) $product['seller_id'] === $buyerId) {
            throw new RuntimeException('不能购买自己发布的商品。');
        }
        if ((string) ($product['seller_status'] ?? 'active') !== 'active') {
            throw new RuntimeException('卖家账号已被封禁，该商品无法下单。');
        }

        $requiresMeetup = (int) $product['requires_shipping'] === 1;
        if ($requiresMeetup && $meetupPlace === '') {
            throw new RuntimeException('面交商品需要填写面交地点。');
        }

        $insert->execute([
            $contactName,
            $contactPhone,
            $requiresMeetup ? $meetupPlace : null,
            $buyerId,
            $productId,
            $message !== '' ? $message : null,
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
    purchase_fail($databaseMessage !== '' ? $databaseMessage : '下单失败，请稍后重试。', 409);
}

purchase_out([
    'ok' => true,
    'orders' => $orders,
    'ms' => timing_ms($started),
]);
