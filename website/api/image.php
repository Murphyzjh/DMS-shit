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

$stmt = db()->prepare('SELECT image_path, mime_type FROM product_image WHERE image_id = ?');
$stmt->execute([$id]);
$row = $stmt->fetch();
if (!$row || $row['image_path'] === null || $row['image_path'] === '') {
    http_response_code(404);
    exit;
}

$mime = (string) ($row['mime_type'] ?? 'image/jpeg');
if ($mime === '') {
    $mime = 'image/jpeg';
}
$path = (string) $row['image_path'];
if (preg_match('~^[A-Za-z0-9_./-]+$~', $path) === 1) {
    header('Location: ' . $path, true, 302);
    exit;
}
header('Content-Type: ' . $mime);
header('Cache-Control: public, max-age=86400');
header('Content-Length: ' . (string) strlen($path));
echo $path;
exit;
