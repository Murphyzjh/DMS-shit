<?php
declare(strict_types=1);

require __DIR__ . '/bootstrap.php';

$pdo = db();
$id = int_param('id');
if ($id === null || $id <= 0) {
    fail('缺少商品编号。', 400);
}

$conditionColumn = column_exists($pdo, 'product', 'condition')
    ? 'condition'
    : (column_exists($pdo, 'product', 'item_condition') ? 'item_condition' : null);

$has = [
    'item_type' => column_exists($pdo, 'product', 'item_type'),
    'fulfillment' => column_exists($pdo, 'product', 'fulfillment'),
    'condition' => $conditionColumn !== null,
    'stock' => column_exists($pdo, 'product', 'stock'),
    'meetup_area' => column_exists($pdo, 'product', 'meetup_area'),
    'deleted_at' => column_exists($pdo, 'product', 'deleted_at'),
];

$where = ["p.product_id = ?", "p.status IN ('available','reserved')"];
$params = [$id];
if ($has['deleted_at']) {
    $where[] = 'p.deleted_at IS NULL';
}
$where[] = "NOT EXISTS (SELECT 1 FROM report r2 WHERE r2.product_id = p.product_id AND r2.status = 'approved')";

$sql = 'SELECT p.*, c.name AS category_name, u.nickname AS seller_name,
        (SELECT COUNT(*) FROM report r
          WHERE r.product_id = p.product_id AND r.status = \'pending\') AS pending_reports
        FROM product p
        LEFT JOIN category c ON c.category_id = p.category_id
        LEFT JOIN `user` u ON u.user_id = p.user_id
        WHERE ' . implode(' AND ', $where) . ' LIMIT 1';
$stmt = $pdo->prepare($sql);
$stmt->execute($params);
$row = $stmt->fetch();

if (!$row) {
    fail('商品不存在或已下架。', 404);
}

$imgStmt = $pdo->prepare('SELECT image_id, image_path, mime_type, is_cover, sort_order FROM product_image WHERE product_id = ? ORDER BY is_cover DESC, sort_order ASC');
$imgStmt->execute([$id]);
$images = array_map(static function (array $img): array {
    $raw = (string) ($img['image_path'] ?? '');
    $isPath = $raw !== '' && preg_match('~^[A-Za-z0-9_./-]+$~', $raw) === 1;
    return [
        'path' => $isPath
            ? $raw
            : ((int) ($img['image_id'] ?? 0) > 0
                ? 'api/image.php?id=' . (int) $img['image_id']
                : image_value($raw, (string) ($img['mime_type'] ?? 'image/jpeg'))),
        'isCover' => !empty($img['is_cover']),
        'sortOrder' => (int) $img['sort_order'],
    ];
}, $imgStmt->fetchAll());

$pending = (int) ($row['pending_reports'] ?? 0);
send_json([
    'ok' => true,
    'item' => [
        'id' => (int) $row['product_id'],
        'name' => (string) $row['title'],
        'price' => (float) $row['price'],
        'description' => (string) ($row['description'] ?? ''),
        'status' => (string) $row['status'],
        'categoryId' => (int) $row['category_id'],
        'categoryName' => (string) ($row['category_name'] ?? '其他'),
        'seller' => (string) ($row['seller_name'] ?? '卖家'),
        'itemType' => $has['item_type'] ? (string) ($row['item_type'] ?? 'physical') : 'physical',
        'fulfillment' => $has['fulfillment']
            ? (string) ($row['fulfillment'] ?? 'meetup')
            : (!empty($row['requires_shipping']) ? 'shipping' : 'meetup'),
        'condition' => $has['condition'] ? (string) ($row[$conditionColumn] ?? '') : '',
        'stock' => $has['stock'] ? max(0, (int) $row['stock']) : 1,
        'place' => $has['meetup_area'] ? (string) ($row['meetup_area'] ?? '') : '',
        'reportStatus' => $pending > 0 ? 'pending' : 'none',
        'image' => $images[0]['path'] ?? '',
        'images' => $images,
    ],
]);
