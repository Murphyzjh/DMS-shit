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
    ['英文诗集（二手）', 42, '英文诗集，书页完整，适合课余阅读。', 'Books & Textbooks', '小林的书架', 'lin', 'Good', 1, 'demo-web-book-1.jpg'],
    ['英文小说 · 文学读物', 36, '英文文学读物，封面有轻微使用痕迹。', 'Books & Textbooks', '小林的书架', 'lin', 'Good', 1, 'demo-web-book-2.jpg'],
    ['英文散文与短篇', 30, '英文散文和短篇故事合集，内页干净。', 'Books & Textbooks', '阿澄同学', 'cheng', 'Good', 1, 'demo-web-book-3.jpg'],
    ['二手教材一摞', 65, '几本公共课教材一起出，可单本询问。', 'Books & Textbooks', '周末慢一点', 'weekend', 'Fair', 1, 'demo-web-book-4.jpg'],
    ['英文阅读练习册', 28, '阅读练习册，部分页码有铅笔标记。', 'Books & Textbooks', '阿澄同学', 'cheng', 'Fair', 1, 'demo-web-book-5.jpg'],
    ['头戴式无线耳机', 680, '头戴式无线耳机，可当面试听和检查连接。', 'Digital & Electronics', '阿澄同学', 'cheng', 'Like new', 1, 'demo-web-headphones-1.jpg'],
    ['真无线蓝牙耳机', 260, '真无线蓝牙耳机，充电盒和说明书齐全。', 'Digital & Electronics', '小林的书架', 'lin', 'Good', 1, 'demo-web-headphones-2.jpg'],
    ['机械键盘', 199, '87 键机械键盘，键帽齐全，附连接线。', 'Digital & Electronics', '阿澄同学', 'cheng', 'Good', 1, 'demo-web-keyboard.jpg'],
    ['无线鼠标', 45, '静音无线鼠标，接收器和电池一起出。', 'Digital & Electronics', '周末慢一点', 'weekend', 'Like new', 1, 'demo-web-mouse.jpg'],
    ['便携蓝牙音箱', 150, '小体积蓝牙音箱，续航正常，适合宿舍。', 'Digital & Electronics', '小林的书架', 'lin', 'Good', 1, 'demo-web-speaker.jpg'],
    ['书桌护眼台灯', 95, '书桌护眼台灯，亮度可调，适合自习。', 'Dorm Supplies', '阿澄同学', 'cheng', 'Like new', 1, 'demo-web-lamp-3.jpg'],
    ['桌面收纳托盘', 25, '桌面收纳托盘，可放钥匙、首饰和小物。', 'Dorm Supplies', '周末慢一点', 'weekend', 'Good', 1, 'demo-web-mirror.jpg'],
    ['折叠收纳架', 55, '多层折叠收纳架，适合宿舍角落。', 'Dorm Supplies', '小林的书架', 'lin', 'Good', 1, 'demo-web-storage.jpg'],
    ['桌面散热风扇', 40, '桌面散热风扇，风力正常，USB 供电。', 'Dorm Supplies', '阿澄同学', 'cheng', 'Good', 1, 'demo-web-fan.jpg'],
    ['书桌整理架', 35, '桌面分层整理架，可放书和文具。', 'Dorm Supplies', '周末慢一点', 'weekend', 'Good', 1, 'demo-web-organizer.jpg'],
    ['雅思口语题库 PDF', 15, '口语题库整理版，包含高频题与参考答案。', 'Digital Materials', '阿澄同学', 'cheng', 'Not applicable', 0, 'demo-digital-1.svg'],
    ['雅思写作范文 PDF', 12, '写作常用句型和范文整理，付款后发下载链接。', 'Digital Materials', '阿澄同学', 'cheng', 'Not applicable', 0, 'demo-digital-2.svg'],
    ['视频会员月卡', 25, '30 天会员兑换码，兑换方式请与卖家确认。', 'Digital Materials', '小林的书架', 'lin', 'Not applicable', 0, 'demo-digital-3.svg'],
    ['简历模板合集', 9, '中英文简历模板和排版说明，线上交付。', 'Digital Materials', '阿澄同学', 'cheng', 'Not applicable', 0, 'demo-digital-4.svg'],
    ['课程复习资料包', 18, '课程重点、习题和复习清单打包，线上交付。', 'Digital Materials', '周末慢一点', 'weekend', 'Not applicable', 0, 'demo-digital-5.svg'],
    ['白色休闲鞋', 160, '白色休闲鞋，百搭耐穿，可试穿。', 'Sports & Outing', '小林的书架', 'lin', 'Like new', 1, 'demo-web-shoe-5.jpg'],
    ['轻便跑鞋', 220, '轻便跑鞋，鞋面干净，适合日常跑步。', 'Sports & Outing', '周末慢一点', 'weekend', 'Like new', 1, 'demo-web-shoe-2.jpg'],
    ['瑜伽垫', 45, '防滑瑜伽垫，使用次数少，附收纳带。', 'Sports & Outing', '阿澄同学', 'cheng', 'Good', 1, 'demo-web-yoga.jpg'],
    ['运动水壶', 25, '大容量运动水壶，密封正常，可当面检查。', 'Sports & Outing', '小林的书架', 'lin', 'Good', 1, 'demo-web-bottle.jpg'],
    ['运动双肩包', 85, '运动双肩包，容量大，肩带完好。', 'Sports & Outing', '周末慢一点', 'weekend', 'Good', 1, 'demo-web-backpack.jpg'],
    ['秋冬毛衣组合', 120, '几件基础色毛衣组合，适合秋冬叠穿。', 'Clothing & Accessories', '周末慢一点', 'weekend', 'Like new', 1, 'demo-web-clothing-5.jpg'],
    ['牛仔外套', 95, '经典蓝色牛仔外套，版型宽松。', 'Clothing & Accessories', '阿澄同学', 'cheng', 'Good', 1, 'demo-web-clothing-4.jpg'],
    ['牛仔裤', 55, '深蓝色牛仔裤，版型修身，无明显破损。', 'Clothing & Accessories', '周末慢一点', 'weekend', 'Good', 1, 'demo-web-jeans.jpg'],
    ['蓝色围巾', 35, '蓝色围巾，颜色清爽，适合春秋。', 'Clothing & Accessories', '小林的书架', 'lin', 'Good', 1, 'demo-web-clothing-3.jpg'],
    ['针织开衫与托特包', 80, '针织开衫搭配帆布托特包，日常百搭。', 'Clothing & Accessories', '小林的书架', 'lin', 'Good', 1, 'demo-web-clothing-1.jpg'],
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
