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
    ['无线蓝牙耳机', 260, '无线蓝牙耳机，充电盒和说明书齐全。', 'Digital & Electronics', '小林的书架', 'lin', 'Good', 1, 'demo-web-headphones-2.jpg'],
    ['黑色头戴耳机', 300, '黑色头戴耳机，耳罩无破损，配件齐全。', 'Digital & Electronics', '阿澄同学', 'cheng', 'Good', 1, 'demo-web-headphones-3.jpg'],
    ['白色头戴耳机', 420, '白色头戴耳机，外观干净，连接正常。', 'Digital & Electronics', '周末慢一点', 'weekend', 'Like new', 1, 'demo-web-headphones-4.jpg'],
    ['通勤降噪耳机', 520, '通勤降噪耳机，续航正常，附收纳袋。', 'Digital & Electronics', '小林的书架', 'lin', 'Good', 1, 'demo-web-headphones-5.jpg'],
    ['金属阅读台灯', 85, '金属阅读台灯，角度可调，面交可通电测试。', 'Dorm Supplies', '周末慢一点', 'weekend', 'Like new', 1, 'demo-web-lamp-1.jpg'],
    ['复古玻璃台灯', 120, '复古玻璃台灯，暖光效果，适合宿舍桌面。', 'Dorm Supplies', '小林的书架', 'lin', 'Good', 1, 'demo-web-lamp-2.jpg'],
    ['书桌护眼台灯', 95, '书桌护眼台灯，亮度可调，适合自习。', 'Dorm Supplies', '阿澄同学', 'cheng', 'Like new', 1, 'demo-web-lamp-3.jpg'],
    ['极简吊灯台灯', 70, '极简造型台灯，适合书桌和床头。', 'Dorm Supplies', '周末慢一点', 'weekend', 'Good', 1, 'demo-web-lamp-4.jpg'],
    ['复古台灯摆件', 60, '复古造型台灯摆件，可正常点亮。', 'Dorm Supplies', '小林的书架', 'lin', 'Good', 1, 'demo-web-lamp-5.jpg'],
    ['雅思口语题库 PDF', 15, '口语题库整理版，包含高频题与参考答案。', 'Digital Materials', '阿澄同学', 'cheng', 'Not applicable', 0, 'demo-digital-1.svg'],
    ['雅思写作范文 PDF', 12, '写作常用句型和范文整理，付款后发下载链接。', 'Digital Materials', '阿澄同学', 'cheng', 'Not applicable', 0, 'demo-digital-2.svg'],
    ['视频会员月卡', 25, '30 天会员兑换码，兑换方式请与卖家确认。', 'Digital Materials', '小林的书架', 'lin', 'Not applicable', 0, 'demo-digital-3.svg'],
    ['简历模板合集', 9, '中英文简历模板和排版说明，线上交付。', 'Digital Materials', '阿澄同学', 'cheng', 'Not applicable', 0, 'demo-digital-4.svg'],
    ['课程复习资料包', 18, '课程重点、习题和复习清单打包，线上交付。', 'Digital Materials', '周末慢一点', 'weekend', 'Not applicable', 0, 'demo-digital-5.svg'],
    ['白色运动鞋', 180, '白色运动鞋，鞋底磨损轻微，可当面检查。', 'Sports & Outing', '阿澄同学', 'cheng', 'Good', 1, 'demo-web-shoe-1.jpg'],
    ['轻便跑鞋', 220, '轻便跑鞋，鞋面干净，适合日常跑步。', 'Sports & Outing', '周末慢一点', 'weekend', 'Like new', 1, 'demo-web-shoe-2.jpg'],
    ['复古篮球鞋', 260, '复古篮球鞋，鞋盒和备用鞋带齐全。', 'Sports & Outing', '阿澄同学', 'cheng', 'Good', 1, 'demo-web-shoe-3.jpg'],
    ['高帮运动鞋', 190, '高帮运动鞋，保护脚踝，适合秋冬。', 'Sports & Outing', '小林的书架', 'lin', 'Good', 1, 'demo-web-shoe-4.jpg'],
    ['白色休闲鞋', 160, '白色休闲鞋，百搭耐穿，可试穿。', 'Sports & Outing', '小林的书架', 'lin', 'Like new', 1, 'demo-web-shoe-5.jpg'],
    ['针织开衫与皮包', 80, '针织开衫搭配小皮包，适合秋冬日常。', 'Clothing & Accessories', '小林的书架', 'lin', 'Good', 1, 'demo-web-clothing-1.jpg'],
    ['秋冬穿搭套装', 90, '秋冬针织穿搭参考，可单件询问。', 'Clothing & Accessories', '周末慢一点', 'weekend', 'Like new', 1, 'demo-web-clothing-2.jpg'],
    ['蓝色针织套装', 75, '蓝色针织上衣和配饰组合，颜色清爽。', 'Clothing & Accessories', '阿澄同学', 'cheng', 'Good', 1, 'demo-web-clothing-3.jpg'],
    ['牛仔外套', 95, '经典蓝色牛仔外套，版型宽松。', 'Clothing & Accessories', '阿澄同学', 'cheng', 'Good', 1, 'demo-web-clothing-4.jpg'],
    ['秋冬毛衣组合', 120, '几件基础色毛衣组合，适合秋冬叠穿。', 'Clothing & Accessories', '周末慢一点', 'weekend', 'Like new', 1, 'demo-web-clothing-5.jpg'],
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
