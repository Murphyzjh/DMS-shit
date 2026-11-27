<?php
/**
 * Seed a small, demo-ready slice of the catalogue.
 *
 * The shared `huishi_v4` database stores every product picture as a MEDIUMBLOB.
 * The generated bulk rows only carry a 95-byte placeholder, so the marketplace
 * opens on grey blocks. This script adds a handful of listings whose pictures
 * are real campus-market photographs taken from website/assets, one per
 * category and each matching the listing title.
 *
 * The catalogue orders listings by cover size (see api/products.php), so these
 * rows automatically appear first, which is what the demo needs.
 *
 * Usage: php scripts/seed-demo-catalogue.php
 *        php scripts/seed-demo-catalogue.php --dry-run
 */
declare(strict_types=1);

if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}

require __DIR__ . '/../website/auth.php';

$dryRun = in_array('--dry-run', $argv, true);
$assets = __DIR__ . '/../website/assets/';
$password = 'huishi2026';

/** Demo accounts; created once and then reused. */
$sellers = [
    ['id' => null, 'email' => 's279001@mail.bnbu.edu.cn', 'nickname' => '林小雨'],
    ['id' => null, 'email' => 's279002@mail.bnbu.edu.cn', 'nickname' => '陈子航'],
    ['id' => null, 'email' => 's279003@mail.bnbu.edu.cn', 'nickname' => '苏念'],
];
$buyer = ['email' => 's279100@mail.bnbu.edu.cn', 'nickname' => '演示买家'];

/**
 * One row per demo listing. `image` must exist in website/assets and must
 * actually show the listed object, so the picture and the title agree.
 */
$listings = [
    // Books & Textbooks
    ['《数据库系统概念》第 7 版', 45.00, 'Good', 1, 1, 'demo-web-book-1.jpg', '数据库课程教材，重点章节有少量铅笔标注，其余干净，图书馆门口面交。'],
    ['《经济学原理》微观分册', 38.00, 'Like new', 1, 1, 'demo-web-book-2.jpg', '大一通识课用书，只翻过前两章，无笔记，可当面检查。'],
    ['雅思写作真题与范文', 25.00, 'Good', 1, 1, 'demo-web-book-3.jpg', '备考雅思时买的真题集，写作部分写过几页，其余完好。'],
    ['英文原版小说 The Kite Runner', 30.00, 'Like new', 1, 1, 'demo-web-book-4.jpg', '原版小说，读完一遍，无划线，适合练阅读。'],
    // Digital & Electronics
    ['Sony WH-1000XM4 头戴降噪耳机', 480.00, 'Good', 1, 2, 'demo-web-headphones-2.jpg', '降噪和续航都正常，耳罩有轻微使用痕迹，附原装收纳盒。'],
    ['Keychron K2 机械键盘 茶轴', 260.00, 'Like new', 1, 2, 'demo-web-keyboard.jpg', '茶轴，宿舍自用半年，键帽无油光，送一套备用键帽。'],
    ['罗技 MX Master 3 无线鼠标', 230.00, 'Good', 1, 2, 'demo-web-mouse.jpg', '办公用鼠标，滚轮和侧键正常，电池健康，带接收器。'],
    ['JBL GO 3 便携蓝牙音箱', 120.00, 'Good', 1, 2, 'demo-web-speaker.jpg', '小体积大音量，蓝牙连接稳定，边角有一点磕碰不影响使用。'],
    // Dorm Supplies
    ['桌面收纳盒（三层）', 28.00, 'Like new', 1, 3, 'demo-web-organizer.jpg', '搬宿舍多出来的收纳盒，抽屉顺滑，尺寸适合标准书桌。'],
    ['折叠收纳箱 60L', 35.00, 'Good', 1, 3, 'demo-web-storage.jpg', '可折叠，装换季衣物很能装，箱体无破损。'],
    ['USB 桌面小风扇 静音款', 18.00, 'Good', 1, 3, 'demo-web-fan.jpg', '三档风速，USB 供电，宿舍断电时接充电宝也能用。'],
    ['LED 化妆镜 带补光', 55.00, 'Like new', 1, 3, 'demo-web-mirror.jpg', '三色补光，亮度可调，桌面立式，几乎全新。'],
    // Sports & Outing
    ['瑜伽垫 加厚防滑 183×61cm', 40.00, 'Like new', 1, 4, 'demo-web-yoga.jpg', '买来只练过几次，无破损，附收纳背带。'],
    ['运动水壶 750ml', 15.00, 'Good', 1, 4, 'demo-web-bottle.jpg', '密封良好不漏水，杯身有轻微使用痕迹，已清洗消毒。'],
    ['运动双肩包 20L', 60.00, 'Good', 1, 4, 'demo-web-backpack.jpg', '有独立鞋仓和电脑隔层，拉链顺滑，适合健身或短途出行。'],
    ['白色休闲运动鞋 42 码', 90.00, 'Good', 1, 4, 'demo-web-shoe-2.jpg', '穿过几次，鞋底磨损很轻，已清洗，鞋盒可一起给。'],
    // Clothing & Accessories
    ['蓝色针织开衫 M 码', 45.00, 'Like new', 1, 5, 'demo-web-clothing-1.jpg', '只穿过两次，无起球，尺码偏大，适合 165cm 左右。'],
    ['牛仔外套 L 码', 60.00, 'Good', 1, 5, 'demo-web-clothing-3.jpg', '经典水洗蓝，版型宽松，袖口有正常穿着痕迹。'],
    ['格纹羊毛围巾', 30.00, 'Like new', 1, 5, 'demo-web-clothing-4.jpg', '冬天买的，戴过一季，无勾丝，已干洗。'],
    ['直筒牛仔裤 30 码', 35.00, 'Good', 1, 5, 'demo-web-jeans.jpg', '腰围 30，裤长合适 175cm 左右，无破洞。'],
    // Digital Materials (no hand-over)
    ['雅思口语题库 PDF（2026 版）', 9.90, 'Not applicable', 0, 6, 'demo-digital-1.svg', '按话题整理的口语题库，含参考答案，付款后发送网盘链接。'],
    ['英文简历模板 + 求职指南', 5.00, 'Not applicable', 0, 6, 'demo-digital-2.svg', 'Word / Pages 双版本模板，附投递时间线，付款后邮件发送。'],
    ['高数期末复习资料包', 12.00, 'Not applicable', 0, 6, 'demo-digital-3.svg', '历年题分类整理 + 公式速查表，PDF 格式，付款后发送。'],
    ['在线课程会员卡（30 天）', 20.00, 'Not applicable', 0, 6, 'demo-digital-4.svg', '闲置的月度会员兑换码，未激活，付款后发送兑换方式。'],
];

function mime_for(string $file): string
{
    return match (strtolower(pathinfo($file, PATHINFO_EXTENSION))) {
        'jpg', 'jpeg' => 'image/jpeg',
        'png' => 'image/png',
        'svg' => 'image/svg+xml',
        'webp' => 'image/webp',
        default => 'application/octet-stream',
    };
}

$pdo = db();
try {
    $findUser = $pdo->prepare('SELECT user_id FROM `user` WHERE email = ?');
    $sellerIds = [];
    foreach ($sellers as $seller) {
        $findUser->execute([$seller['email']]);
        $found = $findUser->fetchColumn();
        if ($found !== false) {
            $sellerIds[] = (int) $found;
            fwrite(STDOUT, "seller exists: {$seller['email']} -> {$found}\n");
            continue;
        }
        if ($dryRun) {
            $sellerIds[] = 0;
            fwrite(STDOUT, "[dry-run] would create seller {$seller['email']}\n");
            continue;
        }
        createAccount(null, $seller['nickname'], $seller['email'], $password, 'normal user');
        $findUser->execute([$seller['email']]);
        $sellerIds[] = (int) $findUser->fetchColumn();
        fwrite(STDOUT, "seller created: {$seller['email']} -> {$sellerIds[count($sellerIds) - 1]}\n");
    }

    $findUser->execute([$buyer['email']]);
    if ($findUser->fetchColumn() === false && !$dryRun) {
        createAccount(null, $buyer['nickname'], $buyer['email'], $password, 'normal user');
        fwrite(STDOUT, "buyer created: {$buyer['email']}\n");
    }

    $exists = $pdo->prepare('SELECT product_id FROM product WHERE user_id = ? AND title = ? LIMIT 1');
    $insertProduct = $pdo->prepare(
        "INSERT INTO product (title, price, description, status, deleted_at, requires_shipping, category_id, user_id, item_condition)
         VALUES (?, ?, ?, 'available', NULL, ?, ?, ?, ?)"
    );
    // 两种图片存储：huishi_v4 用 BLOB(image_data)，另一版 14 表结构用 assets 路径。
    $hasPathColumn = (bool) $pdo->query(
        "SELECT COUNT(*) FROM information_schema.COLUMNS
          WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'product_image' AND COLUMN_NAME = 'image_path'"
    )->fetchColumn();
    $insertImage = $hasPathColumn
        ? $pdo->prepare('INSERT INTO product_image (product_id, sort_order, is_cover, image_path, mime_type) VALUES (?, 0, 1, ?, ?)')
        : $pdo->prepare('INSERT INTO product_image (product_id, sort_order, is_cover, image_data, mime_type) VALUES (?, 0, 1, ?, ?)');

    $created = 0;
    $skipped = 0;
    foreach ($listings as $index => $item) {
        [$title, $price, $condition, $requiresShipping, $categoryId, $imageFile, $description] = $item;
        $sellerId = $sellerIds[$index % count($sellerIds)];
        $exists->execute([$sellerId, $title]);
        if ($exists->fetchColumn() !== false) {
            $skipped++;
            continue;
        }
        $path = $assets . $imageFile;
        if (!is_file($path)) {
            throw new RuntimeException("Missing demo image: $imageFile");
        }
        if ($dryRun) {
            fwrite(STDOUT, "[dry-run] would add: $title ($imageFile)\n");
            continue;
        }
        $data = file_get_contents($path);
        if ($data === false || $data === '') {
            throw new RuntimeException("Could not read demo image: $imageFile");
        }
        $insertProduct->execute([$title, $price, $description, $requiresShipping, $categoryId, $sellerId, $condition]);
        $productId = (int) $pdo->lastInsertId();
        $insertImage->bindValue(1, $productId, PDO::PARAM_INT);
        if ($hasPathColumn) {
            $insertImage->bindValue(2, 'assets/' . $imageFile, PDO::PARAM_STR);
        } else {
            $insertImage->bindValue(2, $data, PDO::PARAM_LOB);
        }
        $insertImage->bindValue(3, mime_for($imageFile));
        $insertImage->execute();
        $created++;
    }

    fwrite(STDOUT, "\ncreated: $created, skipped (already present): $skipped\n");
    fwrite(STDOUT, "demo seller password: $password\n");
    fwrite(STDOUT, "demo buyer: {$buyer['email']} / $password\n");
} catch (Throwable $error) {
    fwrite(STDERR, 'Seed failed: ' . $error->getMessage() . "\n");
    exit(1);
}

