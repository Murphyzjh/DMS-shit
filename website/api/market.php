<?php
/**
 * Read-only market context for the comparison tray.
 *
 * GET /api/market.php?ids=12001,12002,12003
 *
 * Returns, for two or three listings, everything the compare table needs:
 * the listing itself, how many carts currently hold it, the seller's completed
 * sales and approved reports, and the price distribution of its category
 * (available quartiles + completed-order range).
 *
 * No table is written and no schema is required.
 */
declare(strict_types=1);

require __DIR__ . '/bootstrap.php';

$pdo = db();
$started = timing_start();

$raw = param('ids');
$ids = [];
foreach (explode(',', $raw) as $piece) {
    $id = (int) trim($piece);
    if ($id > 0 && !in_array($id, $ids, true)) {
        $ids[] = $id;
    }
}
if (count($ids) < 1 || count($ids) > 3) {
    fail('一次可以对比 1 至 3 件商品。', 422);
}

$placeholders = implode(',', array_fill(0, count($ids), '?'));

$stmt = $pdo->prepare(
    "SELECT p.product_id, p.title, p.price, p.item_condition, p.requires_shipping,
            p.status, p.category_id, c.name AS category_name, p.user_id,
            u.nickname AS seller,
            (SELECT COUNT(*) FROM in_cart ic WHERE ic.product_id = p.product_id) AS cart_count,
            (SELECT COUNT(*) FROM `order` o
               JOIN product sold ON sold.product_id = o.product_id
              WHERE sold.user_id = p.user_id AND o.status = 'completed') AS seller_sales,
            (SELECT COUNT(*) FROM report r
               JOIN product reported ON reported.product_id = r.product_id
              WHERE reported.user_id = p.user_id AND r.status = 'approved') AS seller_reports,
            (SELECT DATEDIFF(NOW(), n.created_at) FROM normal_user n WHERE n.user_id = p.user_id) AS seller_days,
            (SELECT pi.image_id FROM product_image pi
              WHERE pi.product_id = p.product_id
              ORDER BY pi.is_cover DESC, pi.sort_order ASC, pi.image_id ASC LIMIT 1) AS cover_id
       FROM product p
       JOIN category c ON c.category_id = p.category_id
       JOIN `user` u ON u.user_id = p.user_id
      WHERE p.product_id IN ($placeholders)
        AND p.status <> 'removed'
        AND p.deleted_at IS NULL"
);
$stmt->execute($ids);
$rows = [];
foreach ($stmt->fetchAll() as $row) {
    $rows[(int) $row['product_id']] = $row;
}
if (!$rows) {
    fail('这些商品已下架。', 404);
}

/** Nearest-rank percentile over an ascending price list. */
$percentile = static function (array $sorted, float $ratio): float {
    $count = count($sorted);
    if ($count === 0) {
        return 0.0;
    }
    $index = (int) floor(($count - 1) * $ratio);
    return (float) $sorted[$index];
};

$markets = [];
$items = [];
foreach ($ids as $id) {
    if (!isset($rows[$id])) {
        continue;
    }
    $row = $rows[$id];
    $categoryId = (int) $row['category_id'];

    if (!isset($markets[$categoryId])) {
        $pricesStmt = $pdo->prepare(
            "SELECT price FROM product
              WHERE category_id = ? AND status = 'available' AND deleted_at IS NULL
              ORDER BY price ASC"
        );
        $pricesStmt->execute([$categoryId]);
        $prices = array_map('floatval', $pricesStmt->fetchAll(PDO::FETCH_COLUMN));

        $soldStmt = $pdo->prepare(
            "SELECT COUNT(*) AS n, MIN(o.unit_price) AS low, AVG(o.unit_price) AS avg, MAX(o.unit_price) AS high
               FROM `order` o
               JOIN product p2 ON p2.product_id = o.product_id
              WHERE p2.category_id = ? AND o.status = 'completed'"
        );
        $soldStmt->execute([$categoryId]);
        $sold = $soldStmt->fetch() ?: ['n' => 0, 'low' => null, 'avg' => null, 'high' => null];

        $markets[$categoryId] = [
            'categoryId' => $categoryId,
            'categoryName' => (string) $row['category_name'],
            'available' => count($prices),
            'p25' => round($percentile($prices, 0.25), 2),
            'p50' => round($percentile($prices, 0.50), 2),
            'p75' => round($percentile($prices, 0.75), 2),
            'soldCount' => (int) $sold['n'],
            'soldLow' => $sold['low'] !== null ? round((float) $sold['low'], 2) : null,
            'soldAvg' => $sold['avg'] !== null ? round((float) $sold['avg'], 2) : null,
            'soldHigh' => $sold['high'] !== null ? round((float) $sold['high'], 2) : null,
        ];
        $markets[$categoryId]['_prices'] = $prices;
    }

    $prices = $markets[$categoryId]['_prices'];
    $price = (float) $row['price'];
    $below = 0;
    foreach ($prices as $candidate) {
        if ($candidate <= $price) {
            $below++;
        }
    }
    $position = count($prices) > 0 ? round($below / count($prices) * 100) : 0;

    $items[] = [
        'id' => (int) $row['product_id'],
        'name' => (string) $row['title'],
        'price' => $price,
        'condition' => (string) $row['item_condition'],
        'requiresShipping' => (int) $row['requires_shipping'] === 1,
        'status' => (string) $row['status'],
        'categoryId' => $categoryId,
        'categoryName' => (string) $row['category_name'],
        'seller' => (string) $row['seller'],
        'sellerId' => (int) $row['user_id'],
        'sellerSales' => (int) $row['seller_sales'],
        'sellerReports' => (int) $row['seller_reports'],
        'sellerDays' => $row['seller_days'] !== null ? (int) $row['seller_days'] : null,
        'cartCount' => (int) $row['cart_count'],
        'position' => $position,
        'image' => (int) $row['cover_id'] > 0
            ? 'api/image.php?id=' . (int) $row['cover_id'] . '&v=3'
            : 'assets/photo-placeholder.png',
    ];
}

foreach ($markets as &$market) {
    unset($market['_prices']);
}
unset($market);

send_json([
    'ok' => true,
    'ms' => timing_ms($started),
    'items' => $items,
    'markets' => array_values($markets),
]);
