<?php
declare(strict_types=1);

// Associate the submitted report with the listing and its reporter.
require __DIR__ . '/../../purchase/api/_purchase.php';

purchase_require_post();
purchase_require_csrf();
$user = purchase_user();
if ($user['role'] !== 'normal user') {
    purchase_fail('Only normal users can submit product reports.', 403);
}
session_write_close();

$input = purchase_input();
$id = filter_var($input['product_id'] ?? null, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]);
$reasons = [
    'prohibited' => 'Prohibited or dangerous item',
    'fake' => 'False description or images',
    'fraud' => 'Price fraud',
    'other' => 'Other reason',
];
$key = $input['reason'] ?? null;
$detail = $input['detail'] ?? '';
if (!$id || !is_string($key) || !isset($reasons[$key]) || !is_string($detail) || mb_strlen($detail) > 200) {
    purchase_fail('The product ID or report details are invalid.', 422);
}
$reason = trim($detail) === '' ? $reasons[$key] : $reasons[$key] . ' · ' . trim($detail);
$pdo = db();
// Check the listing and save the report within the same transaction.
$pdo->beginTransaction();
try {
    [$productStmt, $productMs] = timed_query($pdo,
        'SELECT user_id, status, deleted_at FROM product WHERE product_id = ? FOR UPDATE', [$id]);
    $product = $productStmt->fetch();
    if (!$product || $product['deleted_at'] !== null || !in_array($product['status'], ['available', 'reserved'], true)) {
        throw new DomainException('This product can no longer be reported.');
    }
    if ((int) $product['user_id'] === (int) $user['user_id']) {
        throw new DomainException('You cannot report your own product.');
    }
    [$existing, $existingMs] = timed_query($pdo,
        "SELECT report_id FROM report WHERE product_id = ? AND cid = ? AND status = 'pending' LIMIT 1",
        [$id, $user['user_id']]);
    if ($existing->fetchColumn()) {
        throw new DomainException('You already have a pending report for this product.');
    }
    [, $insertMs] = timed_query($pdo,
        "INSERT INTO report (cid, product_id, created_at, status, reason) VALUES (?, ?, NOW(), 'pending', ?)",
        [$user['user_id'], $id, $reason]);
    $pdo->commit();
    purchase_out(['ok' => true, 'ms' => round($productMs + $existingMs + $insertMs, 2)]);
} catch (DomainException $error) {
    $pdo->rollBack();
    purchase_fail($error->getMessage(), 409);
} catch (Throwable $error) {
    if ($pdo->inTransaction()) {
        $pdo->rollBack();
    }
    throw $error;
}
