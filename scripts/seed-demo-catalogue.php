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
    ['id' => null, 'email' => 's279001@mail.bnbu.edu.cn', 'nickname' => 'Lin Xiaoyu'],
    ['id' => null, 'email' => 's279002@mail.bnbu.edu.cn', 'nickname' => 'Chen Zihang'],
    ['id' => null, 'email' => 's279003@mail.bnbu.edu.cn', 'nickname' => 'Su Nian'],
];
$buyer = ['email' => 's279100@mail.bnbu.edu.cn', 'nickname' => 'Demo Buyer'];

/**
 * One row per demo listing. `image` must exist in website/assets and must
 * actually show the listed object, so the picture and the title agree.
 */
$listings = [
    // Books & Textbooks
    ['Database System Concepts (7th Edition)', 45.00, 'Good', 1, 1, 'demo-web-book-1.jpg', 'Course textbook, a few pencil notes in the key chapters; meet at the library entrance.'],
    ['Principles of Economics (Micro)', 38.00, 'Like new', 1, 1, 'demo-web-book-2.jpg', 'Used for one intro course, only the first two chapters opened, no notes.'],
    ['IELTS Writing Practice Tests', 25.00, 'Good', 1, 1, 'demo-web-book-3.jpg', 'Bought while preparing for IELTS; a few pages written in, the rest clean.'],
    ['The Kite Runner (English original)', 30.00, 'Like new', 1, 1, 'demo-web-book-4.jpg', 'Read once, no markings, good for reading practice.'],
    // Digital & Electronics
    ['Sony WH-1000XM4 Headphones', 480.00, 'Good', 1, 2, 'demo-web-headphones-2.jpg', 'Noise cancelling and battery both fine; light wear on the earpads, case included.'],
    ['Keychron K2 Mechanical Keyboard (Brown)', 260.00, 'Like new', 1, 2, 'demo-web-keyboard.jpg', 'Brown switches, used for one semester in the dorm, keycaps clean, spare set included.'],
    ['Logitech MX Master 3 Mouse', 230.00, 'Good', 1, 2, 'demo-web-mouse.jpg', 'Office mouse, wheel and side buttons work, good battery, receiver included.'],
    ['JBL GO 3 Bluetooth Speaker', 120.00, 'Good', 1, 2, 'demo-web-speaker.jpg', 'Small but loud, stable Bluetooth, one small dent on the corner.'],
    // Dorm Supplies
    ['Desktop Organiser (3 tiers)', 28.00, 'Like new', 1, 3, 'demo-web-organizer.jpg', 'Spare organiser from moving out; drawers slide smoothly, fits a standard desk.'],
    ['Folding Storage Box 60L', 35.00, 'Good', 1, 3, 'demo-web-storage.jpg', 'Folds flat, holds a full season of clothes, no cracks.'],
    ['USB Desk Fan (quiet)', 18.00, 'Good', 1, 3, 'demo-web-fan.jpg', 'Three speeds, USB powered, works from a power bank when the dorm power is off.'],
    ['LED Makeup Mirror with Light', 55.00, 'Like new', 1, 3, 'demo-web-mirror.jpg', 'Three light colours, adjustable brightness, desk stand, almost new.'],
    // Sports & Outing
    ['Yoga Mat 183x61cm', 40.00, 'Like new', 1, 4, 'demo-web-yoga.jpg', 'Used a few times, no damage, carry strap included.'],
    ['Sports Water Bottle 750ml', 15.00, 'Good', 1, 4, 'demo-web-bottle.jpg', 'Seals well, no leaks, light wear, cleaned and sanitised.'],
    ['Sports Backpack 20L', 60.00, 'Good', 1, 4, 'demo-web-backpack.jpg', 'Separate shoe compartment and laptop sleeve, smooth zips.'],
    ['White Sneakers (EU 42)', 90.00, 'Good', 1, 4, 'demo-web-shoe-2.jpg', 'Worn a few times, soles barely worn, cleaned, box included.'],
    // Clothing & Accessories
    ['Blue Knit Cardigan (M)', 45.00, 'Like new', 1, 5, 'demo-web-clothing-1.jpg', 'Worn twice, no pilling, runs slightly large, fits around 165cm.'],
    ['Denim Jacket (L)', 60.00, 'Good', 1, 5, 'demo-web-clothing-3.jpg', 'Classic washed blue, relaxed fit, normal wear on the cuffs.'],
    ['Plaid Wool Scarf', 30.00, 'Like new', 1, 5, 'demo-web-clothing-4.jpg', 'Bought last winter, worn one season, no snags, dry cleaned.'],
    ['Straight-leg Jeans (W30)', 35.00, 'Good', 1, 5, 'demo-web-jeans.jpg', 'Waist 30, length suits around 175cm, no rips.'],
    // Digital Materials
    ['IELTS Speaking Question Bank (PDF, 2026)', 9.90, 'Not applicable', 0, 6, 'demo-digital-1.svg', 'Topic-based speaking questions with sample answers; cloud link sent after payment.'],
    ['English CV Template + Job Guide', 5.00, 'Not applicable', 0, 6, 'demo-digital-2.svg', 'Word / Pages templates plus an application timeline; sent by email after payment.'],
    ['Calculus Final Revision Pack', 12.00, 'Not applicable', 0, 6, 'demo-digital-3.svg', 'Past papers sorted by topic plus a formula sheet, PDF, sent after payment.'],
    ['Online Course Membership (30 days)', 20.00, 'Not applicable', 0, 6, 'demo-digital-4.svg', 'Unused monthly membership code; activation details sent after payment.'],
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
    // Two image storages: huishi_v4 uses BLOB(image_data), the other 14-table schema uses an assets path.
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

