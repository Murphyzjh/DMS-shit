<?php
declare(strict_types=1);

// Load a listing and its gallery for the product detail page.
require __DIR__ . '/../../core/api/bootstrap.php';

$pdo = db();
$started = timing_start();
[$typeSql, $fulfillmentSql] = catalogue_types($pdo);
$id = int_param('id');
if ($id === null || $id <= 0) {
    fail('Missing product ID.', 400);
}

$conditionColumn = column_exists($pdo, 'product', 'condition')
    ? 'condition'
    : (column_exists($pdo, 'product', 'item_condition') ? 'item_condition' : null);

$has = [
    'condition' => $conditionColumn !== null,
    'stock' => column_exists($pdo, 'product', 'stock'),
    'meetup_area' => column_exists($pdo, 'product', 'meetup_area'),
];

$where = ['p.product_id = ?', BUYER_VISIBLE_PRODUCT_SQL];
$params = [$id];

$sql = "SELECT p.*, c.name AS category_name, u.nickname AS seller_name,
        $typeSql AS catalogue_type, $fulfillmentSql AS catalogue_fulfillment"
    . '
        FROM product p
        LEFT JOIN category c ON c.category_id = p.category_id
        LEFT JOIN `user` u ON u.user_id = p.user_id
        WHERE ' . implode(' AND ', $where) . ' LIMIT 1';
$stmt = $pdo->prepare($sql);
$stmt->execute($params);
$row = $stmt->fetch();

if (!$row) {
    fail('The product does not exist or has been removed.', 404);
}

$imgStmt = $pdo->prepare('SELECT image_id, mime_type, is_cover, sort_order FROM product_image WHERE product_id = ? ORDER BY is_cover DESC, sort_order ASC, image_id ASC');
$imgStmt->execute([$id]);
$images = array_map(static function (array $img): array {
    return [
        'path' => (int) $img['image_id'] > 0 ? 'api/image.php?id=' . (int) $img['image_id'] . '&v=3' : '',
        'isCover' => !empty($img['is_cover']),
        'sortOrder' => (int) $img['sort_order'],
        'mime' => (string) ($img['mime_type'] ?? 'image/jpeg'),
    ];
}, $imgStmt->fetchAll());

send_json([
    'ok' => true,
    'ms' => timing_ms($started),
    'item' => [
        'id' => (int) $row['product_id'],
        'name' => (string) $row['title'],
        'price' => (float) $row['price'],
        'description' => (string) ($row['description'] ?? ''),
        'status' => (string) $row['status'],
        'categoryId' => (int) $row['category_id'],
        'categoryName' => (string) ($row['category_name'] ?? 'Other'),
        'seller' => (string) ($row['seller_name'] ?? 'Seller'),
        'sellerId' => (int) $row['user_id'],
        'itemType' => $row['catalogue_type'],
        'fulfillment' => $row['catalogue_fulfillment'],
        'condition' => $has['condition'] ? (string) ($row[$conditionColumn] ?? '') : '',
        'stock' => $has['stock'] ? max(0, (int) $row['stock']) : 1,
        'place' => $has['meetup_area'] ? (string) ($row['meetup_area'] ?? '') : '',
        'reportStatus' => 'none',
        'image' => $images[0]['path'] ?? '',
        'images' => $images,
    ],
]);
