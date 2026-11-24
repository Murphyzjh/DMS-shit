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
    ['英文诗集 · Milk and Honey', 58, '英文诗集，书页保存完好，支持校内面交。', 'Books & Textbooks', '小林的书架', 'lin', 'Good', 1, 'demo-book-1.png'],
    ['英文诗歌选集', 42, '英文诗歌选集，适合课余阅读，封面有轻微使用痕迹。', 'Books & Textbooks', '小林的书架', 'lin', 'Good', 1, 'demo-book-2.png'],
    ['英文口袋诗集', 28, '便携口袋诗集，适合随身阅读。', 'Books & Textbooks', '阿澄同学', 'cheng', 'Good', 1, 'demo-book-3.png'],
    ['英文文学读物', 36, '英文文学入门读物，书页完整。', 'Books & Textbooks', '周末慢一点', 'weekend', 'Good', 1, 'demo-book-4.png'],
    ['英文散文小册', 22, '英文散文小册，适合睡前阅读。', 'Books & Textbooks', '小林的书架', 'lin', 'Fair', 1, 'demo-book-5.png'],
    ['英文阅读练习册', 30, '英文阅读练习册，部分页码有铅笔答案。', 'Books & Textbooks', '阿澄同学', 'cheng', 'Fair', 1, 'demo-book-6.png'],
    ['英文短篇故事集', 32, '英文短篇故事集，适合作为阅读练习。', 'Books & Textbooks', '周末慢一点', 'weekend', 'Good', 1, 'demo-book-7.png'],
    ['头戴式无线耳机', 680, '头戴式无线耳机，见面时可检查耳罩、按键与连接功能。', 'Digital & Electronics', '阿澄同学', 'cheng', 'Like new', 1, 'demo-headphones-1.png'],
    ['无线降噪耳机', 520, '无线降噪耳机，充电和连接正常，附收纳袋。', 'Digital & Electronics', '阿澄同学', 'cheng', 'Good', 1, 'demo-headphones-2.png'],
    ['学习头戴耳机', 180, '适合自习使用的头戴耳机，耳罩无明显磨损。', 'Digital & Electronics', '小林的书架', 'lin', 'Good', 1, 'demo-headphones-3.png'],
    ['通勤头戴耳机', 240, '通勤用头戴耳机，可当面试听。', 'Digital & Electronics', '周末慢一点', 'weekend', 'Like new', 1, 'demo-headphones-4.png'],
    ['黑色头戴耳机', 300, '黑色头戴耳机，配件齐全。', 'Digital & Electronics', '阿澄同学', 'cheng', 'Good', 1, 'demo-headphones-5.png'],
    ['灰色可调节阅读台灯', 85, '灰色阅读台灯，可调节角度，面交时可通电检查。', 'Dorm Supplies', '周末慢一点', 'weekend', 'Like new', 1, 'demo-lamp-1.png'],
    ['可调光书桌台灯', 70, '书桌台灯，亮度可调，适合宿舍学习。', 'Dorm Supplies', '小林的书架', 'lin', 'Good', 1, 'demo-lamp-2.png'],
    ['宿舍床头阅读灯', 45, '床头阅读灯，体积小巧，USB 供电。', 'Dorm Supplies', '周末慢一点', 'weekend', 'Good', 1, 'demo-lamp-3.png'],
    ['护眼阅读台灯', 95, '护眼阅读台灯，光线柔和，面交时可测试。', 'Dorm Supplies', '小林的书架', 'lin', 'Like new', 1, 'demo-lamp-4.png'],
    ['雅思口语题库 PDF', 15, '口语题库整理版，包含高频题与参考答案，线上交付。', 'Digital Materials', '阿澄同学', 'cheng', 'Not applicable', 0, 'demo-digital-1.svg'],
    ['雅思写作范文 PDF', 12, '写作常用句型和范文整理，付款后发下载链接。', 'Digital Materials', '阿澄同学', 'cheng', 'Not applicable', 0, 'demo-digital-2.svg'],
    ['视频会员月卡', 25, '30 天会员兑换码，适用条件与兑换方式请与卖家确认。', 'Digital Materials', '小林的书架', 'lin', 'Not applicable', 0, 'demo-digital-3.svg'],
    ['简历模板合集', 9, '中英文简历模板和排版说明，线上交付。', 'Digital Materials', '阿澄同学', 'cheng', 'Not applicable', 0, 'demo-digital-4.svg'],
    ['运动鞋', 180, '运动鞋，鞋底磨损轻微，可当面检查。', 'Sports & Outing', '阿澄同学', 'cheng', 'Good', 1, 'demo-shoe-1.png'],
    ['复古跑鞋', 220, '复古跑鞋，鞋带和鞋盒齐全。', 'Sports & Outing', '周末慢一点', 'weekend', 'Like new', 1, 'demo-shoe-2.png'],
    ['轻便休闲鞋', 160, '轻便休闲鞋，适合日常穿搭。', 'Sports & Outing', '小林的书架', 'lin', 'Good', 1, 'demo-shoe-3.png'],
    ['日常训练鞋', 140, '日常训练鞋，鞋面干净，可试穿。', 'Sports & Outing', '阿澄同学', 'cheng', 'Good', 1, 'demo-shoe-4.png'],
    ['白色针织开衫', 80, '白色针织开衫，柔软保暖，洗过一次，无破损。', 'Clothing & Accessories', '小林的书架', 'lin', 'Like new', 1, 'demo-clothing-1.png'],
    ['牛仔外套', 95, '经典蓝色牛仔外套，版型偏宽松，适合春秋。', 'Clothing & Accessories', '阿澄同学', 'cheng', 'Good', 1, 'demo-clothing-2.png'],
    ['基础款卫衣', 60, '灰色基础款卫衣，适合上课穿。', 'Clothing & Accessories', '小林的书架', 'lin', 'Good', 1, 'demo-clothing-3.png'],
    ['牛仔裤', 55, '深蓝色牛仔裤，版型修身，无明显破损。', 'Clothing & Accessories', '周末慢一点', 'weekend', 'Good', 1, 'demo-clothing-4.png'],
    ['秋冬穿搭套装', 120, '毛衣、牛仔裤和配饰组合，适合秋冬。', 'Clothing & Accessories', '阿澄同学', 'cheng', 'Like new', 1, 'demo-clothing-5.png'],
    ['日常搭配组合', 90, '日常基础款搭配组合，可当面挑选。', 'Clothing & Accessories', '周末慢一点', 'weekend', 'Good', 1, 'demo-clothing-6.png'],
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
        $extension = strtolower(pathinfo($image, PATHINFO_EXTENSION));
        $mime = match ($extension) {
            'svg' => 'image/svg+xml',
            'jpg', 'jpeg' => 'image/jpeg',
            default => 'image/png',
        };
        $createImage->execute([$productId, 'assets/' . $image, $mime]);
    }
    $pdo->commit();
    echo "Original demo catalogue imported.\n";
} catch (Throwable $exception) {
    $pdo->rollBack();
    fwrite(STDERR, $exception->getMessage() . PHP_EOL);
    exit(1);
}
