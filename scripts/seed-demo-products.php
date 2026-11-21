<?php
declare(strict_types=1);

if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}
if (!getenv('HUISHI_DB_DSN')) {
    fwrite(STDERR, "Set HUISHI_DB_DSN to the local demo database before importing products.\n");
    exit(1);
}

require __DIR__ . '/../website/auth.php';

$items = [
    ['头戴式无线耳机', 680, '头戴式无线耳机，见面时可检查耳罩、按键与连接功能。', '数码设备', '阿澄同学', 'cheng', 'Like new', 0, 'headphones-cutout.png'],
    ['英文诗集 · Milk and Honey', 58, '英文诗集，书页保存完好。支持快递，交付方式可与卖家确认。', '书籍教材', '小林的书架', 'lin', 'Good', 1, 'books-cutout.png'],
    ['灰色可调节阅读台灯', 85, '灰色阅读台灯，可调节角度，面交时可通电检查。', '生活用品', '周末慢一点', 'weekend', 'Like new', 0, 'lamp-cutout.png'],
    ['雅思口语题库 PDF', 15, '口语题库整理版，包含高频题与参考答案，线上交付。', '虚拟物品', '阿澄同学', 'cheng', 'Not applicable', 1, 'demo-digital-notes.svg'],
    ['视频会员月卡', 25, '30 天会员兑换码，适用条件与兑换方式请与卖家确认。', '虚拟物品', '小林的书架', 'lin', 'Not applicable', 1, 'demo-digital-card.svg'],
];

$pdo = db();
$pdo->beginTransaction();
try {
    $findSeller = $pdo->prepare('SELECT user_id FROM `user` WHERE email = ?');
    $createSeller = $pdo->prepare(
        "INSERT INTO `user` (nickname, email, password, status, role) VALUES (?, ?, ?, 'active', 'normal user')"
    );
    $createProfile = $pdo->prepare('INSERT INTO normal_user (user_id, created_at) VALUES (?, NOW())');
    $findCategory = $pdo->prepare('SELECT category_id FROM category WHERE name = ? ORDER BY category_id LIMIT 1');
    $createCategory = $pdo->prepare('INSERT INTO category (name) VALUES (?)');
    $findProduct = $pdo->prepare('SELECT product_id FROM product WHERE user_id = ? AND title = ?');
    $createProduct = $pdo->prepare(
        "INSERT INTO product (title, price, description, status, requires_shipping, category_id, user_id, item_condition)
         VALUES (?, ?, ?, 'available', ?, ?, ?, ?)"
    );
    $createImage = $pdo->prepare(
        'INSERT INTO product_image (product_id, image_path, mime_type, is_cover) VALUES (?, ?, ?, 1)'
    );

    foreach ($items as [$title, $price, $description, $category, $seller, $key, $condition, $shipping, $image]) {
        $email = 'demo-catalog-' . $key . '@example.invalid';
        $findSeller->execute([$email]);
        $sellerId = $findSeller->fetchColumn();
        if ($sellerId === false) {
            $createSeller->execute([$seller, $email, password_hash(bin2hex(random_bytes(24)), PASSWORD_DEFAULT)]);
            $sellerId = (int) $pdo->lastInsertId();
            $createProfile->execute([$sellerId]);
        }
        $findProduct->execute([$sellerId, $title]);
        if ($findProduct->fetchColumn() !== false) {
            continue;
        }

        $findCategory->execute([$category]);
        $categoryId = $findCategory->fetchColumn();
        if ($categoryId === false) {
            $createCategory->execute([$category]);
            $categoryId = (int) $pdo->lastInsertId();
        }
        $createProduct->execute([$title, $price, $description, $shipping, $categoryId, $sellerId, $condition]);
        $productId = (int) $pdo->lastInsertId();
        $mime = str_ends_with($image, '.svg') ? 'image/svg+xml' : 'image/png';
        $createImage->execute([$productId, 'assets/' . $image, $mime]);
    }
    $pdo->commit();
    echo "Original demo catalogue imported.\n";
} catch (Throwable $exception) {
    $pdo->rollBack();
    fwrite(STDERR, $exception->getMessage() . PHP_EOL);
    exit(1);
}
