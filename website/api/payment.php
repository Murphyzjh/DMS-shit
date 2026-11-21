<?php
/**
 * Simulated payment API.
 *
 * POST /api/payment.php
 * { order_id: 12, method: "wallet"|"qr", outcome: "success"|"failed" }
 *
 * A payment row is first inserted as "created" and then updated, because the
 * existing trg_payment_sync_order trigger fires on UPDATE and moves the order
 * to paid. A successful payment removes only the purchased product from the
 * buyer's cart; a failed attempt keeps the order pending for a retry.
 */
declare(strict_types=1);

require __DIR__ . '/_purchase.php';

$started = timing_start();
$user = purchase_user();
$pdo = db();
purchase_require_post();
purchase_require_csrf();

$input = purchase_input();
$orderId = (int) ($input['order_id'] ?? 0);
$method = (string) ($input['method'] ?? 'wallet');
$outcome = (string) ($input['outcome'] ?? 'success');

if ($orderId <= 0) {
    purchase_fail('订单编号不正确。', 422);
}
if (!in_array($method, ['wallet', 'qr'], true)) {
    purchase_fail('不支持的支付方式。', 422);
}
if (!in_array($outcome, ['success', 'failed'], true)) {
    purchase_fail('不支持的支付结果。', 422);
}

$buyerId = (int) $user['user_id'];
$paymentId = 0;
$order = null;

try {
    $pdo->beginTransaction();

    $orderStmt = $pdo->prepare(
        'SELECT o.order_id, o.order_no, o.unit_price, o.status, o.product_id,
                s.status AS seller_status
           FROM `order` o
           JOIN product p ON p.product_id = o.product_id
           JOIN `user` s ON s.user_id = p.user_id
          WHERE o.order_id = ? AND o.user_id = ? FOR UPDATE'
    );
    $orderStmt->execute([$orderId, $buyerId]);
    $order = $orderStmt->fetch();
    if (!$order) {
        throw new RuntimeException('订单不存在。');
    }
    if ($outcome === 'success' && in_array($order['status'], ['paid', 'awaiting_meetup', 'completed'], true)) {
        $previous = $pdo->prepare("SELECT payment_id, method FROM payment WHERE order_id = ? AND status = 'success'");
        $previous->execute([$orderId]);
        $paid = $previous->fetch();
        if ($paid) {
            $pdo->commit();
            purchase_out([
                'ok' => true,
                'payment_id' => (int) $paid['payment_id'],
                'order_id' => $orderId,
                'order_no' => (string) $order['order_no'],
                'payment_status' => 'success',
                'order_status' => (string) $order['status'],
                'amount' => (float) $order['unit_price'],
                'method' => (string) $paid['method'],
                'ms' => timing_ms($started),
            ]);
        }
    }
    if ((string) $order['status'] !== 'pending_payment') {
        throw new RuntimeException('只有待支付的订单可以继续支付。');
    }
    if ((string) ($order['seller_status'] ?? 'active') !== 'active') {
        throw new RuntimeException('卖家账号已被封禁，无法继续支付。');
    }

    $idempotency = bin2hex(random_bytes(16));
    $pdo->prepare(
        "INSERT INTO payment (order_id, amount, method, status, idempotency_key, created_at)
         VALUES (?, ?, ?, 'created', ?, NOW())"
    )->execute([$orderId, (float) $order['unit_price'], $method, $idempotency]);
    $paymentId = (int) $pdo->lastInsertId();

    $transactionNo = 'SIM' . date('YmdHis') . random_int(1000, 9999);

    if ($outcome === 'success') {
        $pdo->prepare(
            'UPDATE payment SET status = ?, paid_at = NOW(), transaction_no = ? WHERE payment_id = ?'
        )->execute([$outcome, $transactionNo, $paymentId]);
        $pdo->prepare(
            'UPDATE `order` SET paid_at = (SELECT paid_at FROM payment WHERE payment_id = ?) WHERE order_id = ?'
        )->execute([$paymentId, $orderId]);
    } else {
        $pdo->prepare(
            'UPDATE payment SET status = ?, paid_at = NULL, transaction_no = ? WHERE payment_id = ?'
        )->execute([$outcome, $transactionNo, $paymentId]);
    }

    if ($outcome === 'success') {
        $pdo->prepare(
            'DELETE ic FROM in_cart ic
               JOIN cart c ON c.cart_id = ic.cart_id
              WHERE c.user_id = ? AND ic.product_id = ?'
        )->execute([$buyerId, (int) $order['product_id']]);
    }

    $freshOrder = $pdo->prepare('SELECT status FROM `order` WHERE order_id = ?');
    $freshOrder->execute([$orderId]);
    $orderStatus = (string) $freshOrder->fetchColumn();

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
    purchase_fail($databaseMessage !== '' ? $databaseMessage : '支付失败，请稍后重试。', 409);
}

purchase_out([
    'ok' => true,
    'payment_id' => $paymentId,
    'order_id' => $orderId,
    'order_no' => (string) $order['order_no'],
    'payment_status' => $outcome,
    'order_status' => $orderStatus,
    'amount' => (float) $order['unit_price'],
    'method' => $method,
    'ms' => timing_ms($started),
]);
