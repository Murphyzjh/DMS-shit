<?php
declare(strict_types=1);

require __DIR__ . '/auth.php';
require __DIR__ . '/timing.php';
require __DIR__ . '/product-visibility.php';
startAuth();
header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');
header('Pragma: no-cache');
header('Expires: 0');
try {
    $user = currentUser();
} catch (PDOException $exception) {
    error_log($exception->getMessage());
    http_response_code(503);
    exit('Account service is temporarily unavailable. Please try again later.');
}

/**
 * Bootstrap data for the browser: the server-side cart lets app.js render the
 * correct count immediately, and the CSRF token authorises the cart / order
 * APIs. Guests get api=false and are redirected by app.js when needed.
 */
$boot = [
    'api' => false,
    'csrf' => csrfToken(),
    'cart' => [],
    'products' => [],
];

if ($user) {
    $boot['api'] = true;
    try {
        $pdo = db();
        $cartStmt = $pdo->prepare('SELECT cart_id FROM cart WHERE user_id = ?');
        $cartStmt->execute([(int) $user['user_id']]);
        $cartId = $cartStmt->fetchColumn();
        if ($cartId !== false && $cartId !== null) {
            $itemsStmt = $pdo->prepare(
                'SELECT ic.product_id, p.title, p.price, p.description, ps.status,
                        p.item_condition, p.requires_shipping, p.deleted_at,
                        u.nickname, c.name AS category_name
                   FROM in_cart ic
                   JOIN product p ON p.product_id = ic.product_id
                   JOIN product_status ps ON ps.product_id = p.product_id
                   JOIN `user` u ON u.user_id = p.user_id
                   LEFT JOIN category c ON c.category_id = p.category_id
                  WHERE ic.cart_id = ? AND ' . CART_VISIBLE_PRODUCT_SQL . '
                  ORDER BY ic.product_id ASC'
            );
            $itemsStmt->execute([(int) $cartId]);
            foreach ($itemsStmt->fetchAll() as $row) {
                $boot['cart'][] = (int) $row['product_id'];
                $boot['products'][] = [
                    'id' => (int) $row['product_id'],
                    'name' => (string) $row['title'],
                    'price' => (float) $row['price'],
                    'seller' => (string) $row['nickname'],
                    'place' => '',
                    'condition' => (string) ($row['item_condition'] ?? ''),
                    'description' => (string) ($row['description'] ?? ''),
                    'categoryName' => (string) ($row['category_name'] ?? 'Other'),
                    'type' => 'books',
                    // The catalogue API supplies real images; the cart can fall
                    // back to the neutral placeholder while loading.
                    'image' => 'assets/demo-placeholder.svg',
                    'status' => (string) ($row['status'] ?? 'available'),
                    'requiresShipping' => !empty($row['requires_shipping']),
                ];
            }
        }
    } catch (Throwable $exception) {
        error_log($exception->getMessage());
    }
}

$bootJson = json_encode(
    $boot,
    JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT | JSON_INVALID_UTF8_SUBSTITUTE
);
if ($bootJson === false) {
    $bootJson = '{"api":false,"csrf":"","cart":[],"products":[]}';
}

ob_start();
?>
<div class="account-menu">
  <div class="mode-switch" role="group" aria-label="Switch between Buyer and Seller">
    <a class="mode-link is-active" href="index.php" aria-current="page" title="Buyer market">
      <svg viewBox="0 0 24 24" fill="none" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 8h14l-1.4 12H6.4L5 8Z"/><path d="M9 9V6a3 3 0 0 1 6 0v3"/></svg>Buyer
    </a>
    <a class="mode-link" href="seller.php" title="Seller Center">
      <svg viewBox="0 0 24 24" fill="none" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 16V4"/><path d="m7 9 5-5 5 5"/><path d="M5 15v4h14v-4"/></svg>Seller
    </a>
  </div>
<?php if ($user): ?>
  <span class="account-name"><?= escape($user['nickname']) ?></span>
  <a href="profile.php">My profile</a>
  <?php if ($user['role'] === 'administrator'): ?><a href="admin.php">Admin</a><?php endif; ?>
  <form method="post" action="logout.php"><input type="hidden" name="csrf" value="<?= escape(csrfToken()) ?>"><button type="submit">Log out</button></form>
<?php else: ?>
  <span class="account-name">Guest</span>
  <a href="login.php">Log in</a><a href="register.php">Register</a>
<?php endif; ?>
</div>
<?php
$menu = ob_get_clean();
$page = str_replace(
    ['</head>', '<body>', '<span class="avatar" title="Offline demo, no account">Demo</span>', '<script src="app.js"></script>', '<div class="timing-corner" role="status"></div>'],
    [
        '<link rel="stylesheet" href="role-switch.css"><link rel="stylesheet" href="auth.css"></head>',
        '<body data-account="' . ($user ? (int) $user['user_id'] : 'guest') . '" data-account-role="' . escape($user['role'] ?? 'guest') . '">',
        $menu,
        '<script>window.HUISHI_BOOT=' . $bootJson . ';</script><script src="app.js"></script>',
        '<div class="timing-corner" role="status">' . login_query_notice() . '</div>',
    ],
    file_get_contents(__DIR__ . '/offline.html')
);

// Request a fresh URL whenever a storefront asset changes.
echo preg_replace_callback(
    '/\b(src|href)="([a-z][a-z0-9-]*\.(?:css|js))"/',
    static fn (array $match): string => $match[1] . '="' . $match[2]
        . '?v=' . filemtime(__DIR__ . '/' . $match[2]) . '"',
    $page
);
