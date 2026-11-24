<?php
declare(strict_types=1);

require __DIR__ . '/bootstrap.php';

$pdo = db();
$started = timing_start();
[$typeSql, $fulfillmentSql] = catalogue_types($pdo);

$q = param('q');
$category = param('category', 'all');
$type = param('type', 'all');
$fulfill = param('fulfill', 'all');
$condition = param('condition', 'all');
$min = int_param('min');
$max = int_param('max');
$sort = param('sort', 'default');
$page = max(1, (int) int_param('page', 1));
$pageSize = min(48, max(1, (int) int_param('pageSize', 12)));

$conditionColumn = column_exists($pdo, 'product', 'condition')
    ? 'condition'
    : (column_exists($pdo, 'product', 'item_condition') ? 'item_condition' : null);

$has = [
    'condition' => $conditionColumn !== null,
    'stock' => column_exists($pdo, 'product', 'stock'),
    'meetup_area' => column_exists($pdo, 'product', 'meetup_area'),
    'created_at' => column_exists($pdo, 'product', 'created_at'),
    'deleted_at' => column_exists($pdo, 'product', 'deleted_at'),
];

/**
 * Build the shared WHERE clause. $skip lets facet queries ignore one dimension.
 */
$build = static function (array $skip = []) use ($has, $typeSql, $fulfillmentSql, $conditionColumn, $q, $category, $type, $fulfill, $condition, $min, $max): array {
    $where = ["p.status IN ('available','reserved')"];
    $params = [];

    if ($has['deleted_at']) {
        $where[] = 'p.deleted_at IS NULL';
    }
    $where[] = "NOT EXISTS (SELECT 1 FROM report r2 WHERE r2.product_id = p.product_id AND r2.status = 'approved')";

    if ($q !== '') {
        $where[] = '(p.title LIKE ? OR p.description LIKE ? OR u.nickname LIKE ?)';
        $like = '%' . $q . '%';
        array_push($params, $like, $like, $like);
    }
    if (empty($skip['category']) && $category !== '' && $category !== 'all') {
        $where[] = 'p.category_id = ?';
        $params[] = (int) $category;
    }
    if (empty($skip['type']) && ($type === 'physical' || $type === 'virtual')) {
        $where[] = "($typeSql) = ?";
        $params[] = $type;
    }
    if (empty($skip['fulfill']) && $fulfill !== '' && $fulfill !== 'all') {
        $where[] = "($fulfillmentSql) = ?";
        $params[] = $fulfill;
    }
    if (empty($skip['condition']) && $condition !== '' && $condition !== 'all') {
        if ($has['condition']) {
            $where[] = 'p.`' . $conditionColumn . '` = ?';
            $params[] = $condition;
        } else {
            $where[] = '1 = 0';
        }
    }
    if ($min !== null) {
        $where[] = 'p.price >= ?';
        $params[] = $min;
    }
    if ($max !== null) {
        $where[] = 'p.price <= ?';
        $params[] = $max;
    }

    return [implode(' AND ', $where), $params];
};

$bindAll = static function (PDOStatement $stmt, array $params): void {
    $i = 1;
    foreach ($params as $value) {
        $stmt->bindValue($i++, $value, is_int($value) ? PDO::PARAM_INT : PDO::PARAM_STR);
    }
};

[$whereSql, $whereParams] = $build();

$realImageSql = "(SELECT CASE
        WHEN pi.image_path LIKE 'assets/%' THEN 1
        WHEN LENGTH(pi.image_path) > 256 THEN 1
        ELSE 0 END
    FROM product_image pi
    WHERE pi.product_id = p.product_id
    ORDER BY pi.is_cover DESC, pi.sort_order ASC LIMIT 1)";

$featureCategoryOrder = "CASE p.category_id
        WHEN 3 THEN 4
        WHEN 2 THEN 3
        WHEN 1 THEN 2
        ELSE 1 END";

$order = "$realImageSql DESC, $featureCategoryOrder DESC, p.product_id DESC";
if ($sort === 'price_asc') {
    $order = "$realImageSql DESC, $featureCategoryOrder DESC, p.price ASC, p.product_id DESC";
} elseif ($sort === 'price_desc') {
    $order = "$realImageSql DESC, $featureCategoryOrder DESC, p.price DESC, p.product_id DESC";
} elseif ($sort === 'newest' && $has['created_at']) {
    $order = "$realImageSql DESC, $featureCategoryOrder DESC, p.created_at DESC, p.product_id DESC";
}

$joins = ' FROM product p
    LEFT JOIN category c ON c.category_id = p.category_id
    LEFT JOIN `user` u ON u.user_id = p.user_id';

$countStmt = $pdo->prepare('SELECT COUNT(*)' . $joins . ' WHERE ' . $whereSql);
$bindAll($countStmt, $whereParams);
$countStmt->execute();
$total = (int) $countStmt->fetchColumn();

$sql = "SELECT p.*, c.name AS category_name, u.nickname AS seller_name,
        $typeSql AS catalogue_type, $fulfillmentSql AS catalogue_fulfillment,"
    . '
        (SELECT pi.image_id FROM product_image pi
          WHERE pi.product_id = p.product_id
          ORDER BY pi.is_cover DESC, pi.sort_order ASC LIMIT 1) AS cover_id,
        (SELECT pi.image_path FROM product_image pi
          WHERE pi.product_id = p.product_id
          ORDER BY pi.is_cover DESC, pi.sort_order ASC LIMIT 1) AS cover_path,
        (SELECT pi.mime_type FROM product_image pi
          WHERE pi.product_id = p.product_id
          ORDER BY pi.is_cover DESC, pi.sort_order ASC LIMIT 1) AS cover_mime,
        (SELECT COUNT(*) FROM report r
          WHERE r.product_id = p.product_id AND r.status = \'pending\') AS pending_reports'
    . $joins . ' WHERE ' . $whereSql . ' ORDER BY ' . $order . ' LIMIT ? OFFSET ?';
$stmt = $pdo->prepare($sql);
$bindAll($stmt, $whereParams);
$stmt->bindValue(count($whereParams) + 1, $pageSize, PDO::PARAM_INT);
$stmt->bindValue(count($whereParams) + 2, ($page - 1) * $pageSize, PDO::PARAM_INT);
$stmt->execute();
$rows = $stmt->fetchAll();

$items = array_map(static function (array $row) use ($has, $conditionColumn): array {
    $pending = (int) ($row['pending_reports'] ?? 0);
    return [
        'id' => (int) $row['product_id'],
        'name' => (string) $row['title'],
        'price' => (float) $row['price'],
        'description' => (string) ($row['description'] ?? ''),
        'status' => (string) $row['status'],
        'categoryId' => (int) $row['category_id'],
        'categoryName' => (string) ($row['category_name'] ?? '其他'),
        'seller' => (string) ($row['seller_name'] ?? '卖家'),
        'sellerId' => (int) $row['user_id'],
        'itemType' => $row['catalogue_type'],
        'fulfillment' => $row['catalogue_fulfillment'],
        'condition' => $has['condition'] ? (string) ($row[$conditionColumn] ?? '') : '',
        'stock' => $has['stock'] ? max(0, (int) $row['stock']) : 1,
        'place' => $has['meetup_area'] ? (string) ($row['meetup_area'] ?? '') : '',
        'reportStatus' => $pending > 0 ? 'pending' : 'none',
        'image' => (preg_match('~^[A-Za-z0-9_./-]+$~', (string) ($row['cover_path'] ?? '')) === 1 && ($row['cover_path'] ?? '') !== '')
            ? (string) $row['cover_path']
            : ((int) ($row['cover_id'] ?? 0) > 0
                ? 'api/image.php?id=' . (int) $row['cover_id'] . '&v=2'
                : image_value($row['cover_path'] ?? '', (string) ($row['cover_mime'] ?? 'image/jpeg'))),
        'createdAt' => $has['created_at'] ? ($row['created_at'] ?? null) : null,
    ];
}, $rows);

$runFacet = static function (string $sql, array $params) use ($pdo, $bindAll): array {
    $stmt = $pdo->prepare($sql);
    $bindAll($stmt, $params);
    $stmt->execute();
    return $stmt->fetchAll();
};

[$categoryWhere, $categoryParams] = $build(['category' => true]);
$categories = $runFacet(
    'SELECT c.category_id AS id, c.name, COUNT(*) AS count' . $joins
    . ' WHERE ' . $categoryWhere . ' GROUP BY c.category_id, c.name ORDER BY c.category_id',
    $categoryParams
);
$categories = array_map(static fn(array $row): array => [
    'id' => (int) $row['id'],
    'name' => (string) $row['name'],
    'count' => (int) $row['count'],
], $categories);

[$typeWhere, $typeParams] = $build(['type' => true]);
$types = $runFacet(
    "SELECT $typeSql AS value, COUNT(*) AS count" . $joins . " WHERE $typeWhere GROUP BY value",
    $typeParams
);
$types = array_map(static fn(array $row): array => ['value' => $row['value'], 'count' => (int) $row['count']], $types);

[$fulfillWhere, $fulfillParams] = $build(['fulfill' => true]);
$fulfillments = $runFacet(
    "SELECT $fulfillmentSql AS value, COUNT(*) AS count" . $joins . " WHERE $fulfillWhere GROUP BY value",
    $fulfillParams
);
$fulfillments = array_map(static fn(array $row): array => ['value' => $row['value'], 'count' => (int) $row['count']], $fulfillments);

if ($has['condition']) {
    [$conditionWhere, $conditionParams] = $build(['condition' => true]);
    $conditions = $runFacet(
        'SELECT p.`' . $conditionColumn . '` AS value, COUNT(*) AS count' . $joins
        . ' WHERE ' . $conditionWhere
        . ' AND p.`' . $conditionColumn . '` IS NOT NULL AND p.`' . $conditionColumn . "` <> ''"
        . ' GROUP BY p.`' . $conditionColumn . '`',
        $conditionParams
    );
    $conditions = array_map(static fn(array $row): array => ['value' => (string) $row['value'], 'count' => (int) $row['count']], $conditions);
} else {
    $conditions = [];
}

$priceRow = $runFacet('SELECT MIN(p.price) AS min, MAX(p.price) AS max' . $joins . ' WHERE ' . $whereSql, $whereParams)[0] ?? ['min' => 0, 'max' => 0];

send_json([
    'ok' => true,
    'ms' => timing_ms($started),
    'items' => $items,
    'total' => $total,
    'page' => $page,
    'pageSize' => $pageSize,
    'totalPages' => max(1, (int) ceil($total / $pageSize)),
    'facets' => [
        'categories' => $categories,
        'types' => $types,
        'fulfillments' => $fulfillments,
        'conditions' => $conditions,
        'price' => ['min' => (float) ($priceRow['min'] ?? 0), 'max' => (float) ($priceRow['max'] ?? 0)],
    ],
]);
