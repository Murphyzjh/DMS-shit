<?php
/**
 * Serve one product image stored as MEDIUMBLOB.
 * GET /api/image.php?id=123
 */
declare(strict_types=1);

require __DIR__ . '/bootstrap.php';

$id = int_param('id');
if ($id === null || $id <= 0) {
    http_response_code(404);
    exit;
}

// 兼容两种图片存储：v4 是 MEDIUMBLOB(image_data)，另一版是路径(image_path)。
$imageColumn = column_exists(db(), 'product_image', 'image_data') ? 'image_data' : 'image_path';

$stmt = db()->prepare(
    "SELECT pi.`$imageColumn` AS image_value, pi.mime_type, c.name AS category_name, p.user_id,
            (" . LIVE_PRODUCT_SQL . " AND " . PRODUCT_VISIBLE_DURING_MODERATION_SQL . ") AS public_image
       FROM product_image pi
       JOIN product p ON p.product_id = pi.product_id
       LEFT JOIN category c ON c.category_id = p.category_id
      WHERE pi.image_id = ?"
);
$stmt->execute([$id]);
$row = $stmt->fetch();
header('Cache-Control: private, no-store');
if (!$row || $row['image_value'] === null || $row['image_value'] === '') {
    http_response_code(404);
    exit;
}
if (!$row['public_image']) {
    startAuth();
    $viewer = currentUser();
    session_write_close();
    if (!$viewer || ($viewer['role'] !== 'administrator' && (int) $viewer['user_id'] !== (int) $row['user_id'])) {
        http_response_code(404);
        exit;
    }
}

$data = (string) $row['image_value'];
$mime = (string) ($row['mime_type'] ?? 'image/jpeg');
if ($mime === '') {
    $mime = 'image/jpeg';
}

// 路径存储直接跳转到网站目录里的文件。
if (preg_match('~^[A-Za-z0-9_./-]+$~', $data) === 1) {
    header('Location: ' . (str_starts_with($data, 'assets/') ? '../' . $data : $data), true, 302);
    exit;
}

/* Bulk demo data uses a tiny generic PNG as a placeholder. Serve a category
   illustration instead of stretching that 24x24 blob across the UI. Real
   product photographs are much larger and are streamed below. */
if (strlen($data) < 256) {
    $category = strtolower((string) ($row['category_name'] ?? ''));
    $asset = 'photo-placeholder.png';
    if (str_contains($category, 'book') || str_contains($category, '书') || str_contains($category, '教材')) {
        $asset = 'books-cutout.png';
    } elseif (str_contains($category, 'digital materials') || str_contains($category, '虚拟')) {
        $asset = 'demo-digital-notes.svg';
    } elseif (str_contains($category, 'dorm') || str_contains($category, 'home') || str_contains($category, '生活')) {
        $asset = 'lamp-cutout.png';
    } elseif (str_contains($category, 'digital') || str_contains($category, 'electronic') || str_contains($category, 'audio') || str_contains($category, '数码')) {
        $asset = 'headphones-cutout.png';
    } elseif (str_contains($category, 'sport')) {
        $asset = 'photo-placeholder.png';
    } elseif (str_contains($category, 'cloth')) {
        $asset = 'photo-placeholder.png';
    }
    header('Cache-Control: no-store');
    header('Location: ../assets/' . $asset, true, 302);
    exit;
}

header('Content-Type: ' . $mime);
header('Content-Length: ' . (string) strlen($data));
echo $data;
exit;
