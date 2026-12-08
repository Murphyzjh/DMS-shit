<?php
/**
 * Orders API.
 *
 * GET  /api/orders.php                     -> current user's orders
 * POST /api/orders.php { action: "cancel", order_id }
 * POST /api/orders.php { action: "delete", order_id }
 *
 * Cancel changes the status of an unpaid order (and the existing trigger
 * releases the reserved product). A paid order cannot be cancelled because the
 * schema has no refund flow. Delete is a soft delete that is allowed only for
 * terminal orders, so the payment history is kept.
 */
declare(strict_types=1);

// Return order history or apply the requested order action.
require __DIR__ . '/_purchase.php';
require_once __DIR__ . '/../../core/handover.php';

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
        'product_name' => (string) ($row['title'] ?? 'Product'),
        'seller' => (string) ($row['seller'] ?? 'Seller'),
        'condition' => (string) ($row['item_condition'] ?? ''),
        'category_name' => (string) ($row['category_name'] ?? ''),
        'unit_price' => (float) $row['unit_price'],
        'status' => $status,
        'meetup_place' => (string) ($row['meetup_place'] ?? ''),
        'contact_name' => (string) ($row['contact_name'] ?? ''),
        'contact_phone' => (string) ($row['contact_phone'] ?? ''),
        'message' => '',
        'requires_shipping' => !empty($row['requires_shipping']),
        'meetup_code' => !empty($row['requires_shipping']) && in_array($status, ['paid', 'awaiting_meetup'], true)
            ? handover_code((string) $row['order_no'])
            : null,
        'created_at' => $row['created_at'] ?? null,
        'paid_at' => $row['paid_at'] ?? null,
        'completed_at' => $row['completed_at'] ?? null,
        'cancelled_at' => $row['cancelled_at'] ?? null,
        'image' => purchase_cover_url($row['cover_id'] ?? 0),
        'can_cancel' => $status === 'pending_payment',
        'can_complete' => in_array($status, ['paid', 'awaiting_meetup'], true),
        'can_delete' => in_array($status, ['cancelled', 'completed'], true),
    ];
}

function purchase_orders(PDO $pdo, int $userId): array
{
    $stmt = $pdo->prepare(
        "SELECT o.order_id, o.order_no, o.unit_price, o.status, o.created_at, o.paid_at,
                o.completed_at, o.cancelled_at, o.meetup_place, o.contact_name,
                o.contact_phone, o.product_id,
                p.title, p.item_condition, p.requires_shipping,
                c.name AS category_name,
                u.nickname AS seller,
                (SELECT pi.image_id FROM product_image pi
                  WHERE pi.product_id = p.product_id
                  ORDER BY pi.is_cover DESC, pi.sort_order ASC, pi.image_id ASC LIMIT 1) AS cover_id
           FROM `order` o
           JOIN product p ON p.product_id = o.product_id
           JOIN `user` u ON u.user_id = p.user_id
           LEFT JOIN category c ON c.category_id = p.category_id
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
    purchase_fail('Invalid order ID.', 422);
}

$stmt = $pdo->prepare('SELECT order_id, status, deleted_at FROM `order` WHERE order_id = ? AND user_id = ?');
$stmt->execute([$orderId, $userId]);
$order = $stmt->fetch();
if (!$order) {
    purchase_fail('Order not found.', 404);
}

try {
    $status = (string) $order['status'];
    if ($action === 'cancel') {
        // A successful payment cannot be reversed: there is no refund flow in
        // the shared schema, and trg_order_guard_status rejects the update.
        if ($status !== 'pending_payment') {
            purchase_fail('Only orders pending payment can be cancelled. Paid orders cannot be cancelled.', 409);
        }
        $change = $pdo->prepare(
            "UPDATE `order` SET status = 'cancelled', cancelled_at = NOW()
              WHERE order_id = ? AND user_id = ? AND status = ? AND deleted_at IS NULL"
        );
        $change->execute([$orderId, $userId, $status]);
        if ($change->rowCount() === 0) {
            purchase_fail('The order status has changed. Please refresh and try again.', 409);
        }
    } elseif ($action === 'delete') {
        if (!in_array($status, ['cancelled', 'completed'], true)) {
            purchase_fail('Only cancelled or completed orders can be deleted.', 409);
        }
        if ($order['deleted_at'] === null) {
            $change = $pdo->prepare(
                "UPDATE `order` SET deleted_at = NOW()
                  WHERE order_id = ? AND user_id = ? AND status = ? AND deleted_at IS NULL"
            );
            $change->execute([$orderId, $userId, $status]);
            if ($change->rowCount() === 0) {
                purchase_fail('The order status has changed. Please refresh and try again.', 409);
            }
        }
    } elseif ($action === 'complete') {
        if (!in_array((string) $order['status'], ['paid', 'awaiting_meetup'], true)) {
            purchase_fail('Only paid orders can be confirmed as received.', 409);
        }
        $change = $pdo->prepare(
            "UPDATE `order` SET status = 'completed', completed_at = NOW()
              WHERE order_id = ? AND user_id = ? AND status = ? AND deleted_at IS NULL"
        );
        $change->execute([$orderId, $userId, $status]);
        if ($change->rowCount() === 0) {
            purchase_fail('The order status has changed. Please refresh and try again.', 409);
        }
    } else {
        purchase_fail('Unknown action.', 422);
    }
} catch (PDOException $error) {
    $databaseMessage = (string) ($error->errorInfo[2] ?? '');
    purchase_fail($databaseMessage !== '' ? $databaseMessage : 'The operation failed. Please try again later.', 409);
}

purchase_out([
    'ok' => true,
    'order_id' => $orderId,
    'action' => $action,
    'orders' => purchase_orders($pdo, $userId),
    'ms' => timing_ms($started),
]);

