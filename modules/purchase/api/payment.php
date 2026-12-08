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

// Validate the payment request before updating its order.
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
    purchase_fail('Invalid order ID.', 422);
}
if (!in_array($method, ['wallet', 'qr'], true)) {
    purchase_fail('Unsupported payment method.', 422);
}
if (!in_array($outcome, ['success', 'failed'], true)) {
    purchase_fail('Unsupported payment outcome.', 422);
}

$buyerId = (int) $user['user_id'];
$paymentId = 0;
$order = null;

try {
    // Keep the payment result and order state consistent on retries.
    $pdo->beginTransaction();

    $orderStmt = $pdo->prepare(
        'SELECT o.order_id, o.order_no, oa.amount, o.status, o.product_id,
                s.status AS seller_status
           FROM `order` o
           JOIN order_amount oa ON oa.order_id = o.order_id
           JOIN product p ON p.product_id = o.product_id
           JOIN `user` s ON s.user_id = p.user_id
          WHERE o.order_id = ? AND o.user_id = ? FOR UPDATE'
    );
    $orderStmt->execute([$orderId, $buyerId]);
    $order = $orderStmt->fetch();
    if (!$order) {
        throw new RuntimeException('Order not found.');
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
                'amount' => (float) $order['amount'],
                'method' => (string) $paid['method'],
                'ms' => timing_ms($started),
            ]);
        }
    }
    if ((string) $order['status'] !== 'pending_payment') {
        throw new RuntimeException('Only orders pending payment can be paid.');
    }
    if ((string) ($order['seller_status'] ?? 'active') !== 'active') {
        throw new RuntimeException('The seller account is banned, so payment cannot continue.');
    }

    $idempotency = bin2hex(random_bytes(16));
    $pdo->prepare(
        "INSERT INTO payment (order_id, method, status, idempotency_key)
         VALUES (?, ?, 'created', ?)"
    )->execute([$orderId, $method, $idempotency]);
    $paymentId = (int) $pdo->lastInsertId();

    $pdo->prepare('UPDATE payment SET status = ? WHERE payment_id = ?')
        ->execute([$outcome, $paymentId]);

    if ($outcome === 'success') {
        $pdo->prepare(
            'UPDATE `order` SET paid_at = NOW() WHERE order_id = ?'
        )->execute([$orderId]);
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
    purchase_fail($databaseMessage !== '' ? $databaseMessage : 'Payment failed. Please try again later.', 409);
}

purchase_out([
    'ok' => true,
    'payment_id' => $paymentId,
    'order_id' => $orderId,
    'order_no' => (string) $order['order_no'],
    'payment_status' => $outcome,
    'order_status' => $orderStatus,
    'amount' => (float) $order['amount'],
    'method' => $method,
    'ms' => timing_ms($started),
]);
