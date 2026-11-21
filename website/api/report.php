<?php
declare(strict_types=1);

require __DIR__ . '/_purchase.php';

purchase_require_post();
purchase_require_csrf();
$user = purchase_user();
if ($user['role'] !== 'normal user') {
    purchase_fail('只有普通用户可以提交商品举报。', 403);
}
session_write_close();

$input = purchase_input();
$id = filter_var($input['product_id'] ?? null, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]);
$reasons = [
    'prohibited' => '违禁或危险物品',
    'fake' => '虚假描述或图片',
    'fraud' => '价格欺诈',
    'other' => '其他原因',
];
$key = $input['reason'] ?? null;
$detail = $input['detail'] ?? '';
if (!$id || !is_string($key) || !isset($reasons[$key]) || !is_string($detail) || mb_strlen($detail) > 200) {
    purchase_fail('商品编号或举报内容无效。', 422);
}
$reason = trim($detail) === '' ? $reasons[$key] : $reasons[$key] . ' · ' . trim($detail);
$pdo = db();
$pdo->beginTransaction();
try {
    [$productStmt, $productMs] = timed_query($pdo,
        'SELECT user_id, status, deleted_at FROM product WHERE product_id = ? FOR UPDATE', [$id]);
    $product = $productStmt->fetch();
    if (!$product || $product['deleted_at'] !== null || !in_array($product['status'], ['available', 'reserved'], true)) {
        throw new DomainException('商品已不可举报。');
    }
    if ((int) $product['user_id'] === (int) $user['user_id']) {
        throw new DomainException('不能举报自己发布的商品。');
    }
    [$existing, $existingMs] = timed_query($pdo,
        "SELECT report_id FROM report WHERE product_id = ? AND cid = ? AND status = 'pending' LIMIT 1",
        [$id, $user['user_id']]);
    if ($existing->fetchColumn()) {
        throw new DomainException('该商品已有你提交的待处理举报。');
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
