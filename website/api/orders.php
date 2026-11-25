<?php
/**
 * Orders API.
 *
 * GET  /api/orders.php                     -> current user's orders
 * POST /api/orders.php { action: "cancel", order_id }
 * POST /api/orders.php { action: "delete", order_id }
 *
 * Cancel changes the status (and the existing trigger releases the reserved
 * product); delete is a soft delete of the order record, so payment history is
 * kept. Removing a paid order first cancels it in the same update.
 */
declare(strict_types=1);

require __DIR__ . '/_purchase.php';

$started = timing_start();
$user = purchase_user();
$pdo = db();
$userId = (int) $user['user_id'];
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

function purchase_order_row(array $row): array
{
    $status = (string) ($row['status'] ?? 'pending_payment');
    return [
        'order_id' => (int) $row['order_id'],
        'order_no' => (string) $row['order_no'],
        'product_id' => (int) $row['product_id'],
        'product_name' => (string) ($row['title'] ?? '商品'),
        'seller' => (string) ($row['seller'] ?? '卖家'),
        'condition' => (string) ($row['item_condition'] ?? ''),
        'unit_price' => (float) $row['unit_price'],
        'status' => $status,
        'meetup_place' => (string) ($row['meetup_place'] ?? ''),
        'contact_name' => (string) ($row['contact_name'] ?? ''),
        'contact_phone' => (string) ($row['contact_phone'] ?? ''),
        'message' => (string) ($row['message'] ?? ''),
        'requires_shipping' => !empty($row['requires_shipping']),
        'created_at' => $row['created_at'] ?? null,
        'paid_at' => $row['paid_at'] ?? null,
        'completed_at' => $row['completed_at'] ?? null,
        'cancelled_at' => $row['cancelled_at'] ?? null,
        'image' => purchase_image_value($row['cover_path'] ?? ''),
        'can_cancel' => in_array($status, ['pending_payment', 'paid'], true),
        'can_complete' => in_array($status, ['paid', 'awaiting_meetup'], true),
        'can_delete' => in_array($status, ['paid', 'cancelled', 'completed'], true),
    ];
}

function purchase_orders(PDO $pdo, int $userId): array
{
    $stmt = $pdo->prepare(
        "SELECT o.order_id, o.order_no, o.unit_price, o.status, o.created_at, o.paid_at,
                o.completed_at, o.cancelled_at, o.meetup_place, o.contact_name,
                o.contact_phone, o.message, o.product_id,
                p.title, p.item_condition, p.requires_shipping,
                u.nickname AS seller,
                (SELECT pi.image_path FROM product_image pi
                  WHERE pi.product_id = p.product_id
                  ORDER BY pi.is_cover DESC, pi.sort_order ASC, pi.image_id ASC LIMIT 1) AS cover_path
           FROM `order` o
           JOIN product p ON p.product_id = o.product_id
           JOIN `user` u ON u.user_id = p.user_id
          WHERE o.user_id = ? AND o.deleted_at IS NULL
          ORDER BY o.created_at DESC, o.order_id DESC"
    );
    $stmt->execute([$userId]);
    return array_map('purchase_order_row', $stmt->fetchAll());
}

if ($method === 'GET') {
    purchase_out([
        'ok' => true,
        'orders' => purchase_orders($pdo, $userId),
        'ms' => timing_ms($started),
    ]);
}

purchase_require_post();
purchase_require_csrf();
$input = purchase_input();
$action = (string) ($input['action'] ?? '');
$orderId = (int) ($input['order_id'] ?? 0);

if ($orderId <= 0) {
    purchase_fail('订单编号不正确。', 422);
}

$stmt = $pdo->prepare('SELECT order_id, status, deleted_at FROM `order` WHERE order_id = ? AND user_id = ?');
$stmt->execute([$orderId, $userId]);
$order = $stmt->fetch();
if (!$order) {
    purchase_fail('订单不存在。', 404);
}

try {
    $status = (string) $order['status'];
    if ($action === 'cancel') {
        if (!in_array($status, ['pending_payment', 'paid'], true)) {
            purchase_fail('只有待付款或已支付的订单可以取消。', 409);
        }
        $change = $pdo->prepare(
            "UPDATE `order` SET status = 'cancelled', cancelled_at = NOW()
              WHERE order_id = ? AND user_id = ? AND status = ? AND deleted_at IS NULL"
        );
        $change->execute([$orderId, $userId, $status]);
        if ($change->rowCount() === 0) {
            purchase_fail('订单状态已变化，请刷新后重试。', 409);
        }
    } elseif ($action === 'delete') {
        if (!in_array($status, ['paid', 'cancelled', 'completed'], true)) {
            purchase_fail('只有已支付、已取消或已完成的订单可以删除。', 409);
        }
        if ($order['deleted_at'] === null) {
            $fields = $status === 'paid'
                ? "status = 'cancelled', cancelled_at = NOW(), deleted_at = NOW()"
                : 'deleted_at = NOW()';
            $change = $pdo->prepare(
                "UPDATE `order` SET $fields
                  WHERE order_id = ? AND user_id = ? AND status = ? AND deleted_at IS NULL"
            );
            $change->execute([$orderId, $userId, $status]);
            if ($change->rowCount() === 0) {
                purchase_fail('订单状态已变化，请刷新后重试。', 409);
            }
        }
    } elseif ($action === 'complete') {
        if (!in_array((string) $order['status'], ['paid', 'awaiting_meetup'], true)) {
            purchase_fail('只有已支付的订单可以确认收货。', 409);
        }
        $change = $pdo->prepare(
            "UPDATE `order` SET status = 'completed', completed_at = NOW()
              WHERE order_id = ? AND user_id = ? AND status = ? AND deleted_at IS NULL"
        );
        $change->execute([$orderId, $userId, $status]);
        if ($change->rowCount() === 0) {
            purchase_fail('订单状态已变化，请刷新后重试。', 409);
        }
    } else {
        purchase_fail('未知操作。', 422);
    }
} catch (PDOException $error) {
    $databaseMessage = (string) ($error->errorInfo[2] ?? '');
    purchase_fail($databaseMessage !== '' ? $databaseMessage : '操作失败，请稍后重试。', 409);
}

purchase_out([
    'ok' => true,
    'order_id' => $orderId,
    'action' => $action,
    'orders' => purchase_orders($pdo, $userId),
    'ms' => timing_ms($started),
]);
