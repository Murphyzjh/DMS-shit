<?php
declare(strict_types=1);

require __DIR__ . '/../../core/api/bootstrap.php';

startAuth();
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
$queries = [];

function admin_query(PDO $pdo, string $label, string $sql, array $params = []): PDOStatement
{
    global $queries;
    $started = timing_start();
    try {
        $stmt = $pdo->prepare($sql);
        $stmt->execute($params);
        return $stmt;
    } finally {
        $queries[] = ['label' => $label, 'ms' => timing_ms($started)];
    }
}

function admin_response(array $payload, int $status = 200): never
{
    global $queries;
    send_json($payload + [
        'ms' => round(array_sum(array_column($queries, 'ms')), 2),
        'queries' => $queries,
    ], $status);
}

function admin_error(string $message, int $status): never
{
    admin_response(['ok' => false, 'error' => $message], $status);
}

function admin_sections(): array
{
    $approved = "(SELECT COUNT(DISTINCT r2.product_id) FROM report r2
                  JOIN product p2 ON p2.product_id = r2.product_id
                  WHERE r2.status = 'approved' AND p2.user_id = ";
    $cover = '(SELECT pi.image_id FROM product_image pi WHERE pi.product_id = p.product_id
               ORDER BY pi.is_cover DESC, pi.sort_order ASC, pi.image_id ASC LIMIT 1) AS imageId';
    $orderStatus = "CASE WHEN o.status IN ('completed', 'cancelled') THEN o.status ELSE 'unfinished' END";
    $productStatus = "CASE WHEN p.deleted_at IS NOT NULL AND p.status <> 'sold' THEN 'removed' ELSE p.status END";
    return [
        'users' => [
            'label' => 'User',
            'from' => 'normal_user n JOIN `user` u ON u.user_id = n.user_id',
            'id' => 'u.user_id',
            'status' => 'u.status',
            'states' => ['active', 'banned'],
            'search' => ['u.nickname', 'u.email', 'CAST(u.user_id AS CHAR)'],
            'select' => "u.user_id AS id, u.nickname AS name, u.email, u.status,
                         {$approved}u.user_id) AS confirmedCount",
        ],
        'products' => [
            'label' => 'Product',
            'from' => 'product p JOIN `user` s ON s.user_id = p.user_id',
            'id' => 'p.product_id',
            'status' => $productStatus,
            'states' => ['available', 'reserved', 'sold', 'removed'],
            'search' => ['p.title', 's.nickname', 'CAST(p.product_id AS CHAR)'],
            'select' => "p.product_id AS id, p.title, p.price, $productStatus AS status,
                         s.nickname AS seller, $cover",
        ],
        'reports' => [
            'label' => 'Report',
            'from' => 'report r JOIN product p ON p.product_id = r.product_id
                       JOIN `user` reporter ON reporter.user_id = r.cid
                       JOIN `user` s ON s.user_id = p.user_id',
            'id' => 'r.report_id',
            'status' => 'r.status',
            'states' => ['pending', 'approved', 'rejected'],
            'search' => ['p.title', 'reporter.nickname', 'CAST(r.report_id AS CHAR)'],
            'select' => "r.report_id AS id, r.status, r.created_at AS date, p.title, $cover",
            'detail' => "r.report_id AS id, r.status, r.created_at AS date, r.reason, p.title,
                         p.product_id AS productId, $productStatus AS productStatus,
                         reporter.nickname AS reporter, s.nickname AS seller, $cover,
                         {$approved}s.user_id) AS confirmedCount",
        ],
        'orders' => [
            'label' => 'Order',
            'from' => '`order` o JOIN product p ON p.product_id = o.product_id
                       JOIN `user` b ON b.user_id = o.user_id
                       JOIN `user` s ON s.user_id = p.user_id',
            'id' => 'o.order_id',
            'status' => $orderStatus,
            'states' => ['completed', 'unfinished', 'cancelled'],
            'search' => ['o.order_no', 'p.title', 'b.nickname'],
            'select' => "o.order_id AS id, o.order_no AS orderNo, o.unit_price AS amount,
                         $orderStatus AS status, p.title, b.nickname AS buyer, $cover",
            'detail' => "o.order_id AS id, o.order_no AS orderNo, o.unit_price AS amount,
                         $orderStatus AS status, o.created_at AS date, o.meetup_place AS delivery,
                         o.completed_at AS completedAt, p.title, p.product_id AS productId,
                         b.nickname AS buyer, s.nickname AS seller, $cover",
        ],
    ];
}

// Apply the selected section's filters and page limits to the list query.
function admin_list(PDO $pdo, string $section, array $config): never
{
    $filter = param('status', 'all');
    if ($filter !== 'all' && !in_array($filter, $config['states'], true)) {
        admin_error('Invalid status filter.', 422);
    }
    $page = max(1, int_param('page', 1) ?? 1);
    $pageSize = 30;
    $keyword = mb_substr(trim(param('q')), 0, 100);
    $where = '1 = 1';
    $params = [];
    if ($keyword !== '') {
        $terms = array_map(static fn (string $column): string => "$column LIKE ? ESCAPE '!'", $config['search']);
        $where = '(' . implode(' OR ', $terms) . ')';
        $like = '%' . strtr($keyword, ['!' => '!!', '%' => '!%', '_' => '!_']) . '%';
        $params = array_fill(0, count($terms), $like);
    }

    $from = $config['from'];
    $status = $config['status'];
    $label = $config['label'];
    $counts = ['all' => 0] + array_fill_keys($config['states'], 0);
    $groups = admin_query($pdo, $label . ' status summary',
        "SELECT $status AS rowStatus, COUNT(*) AS total FROM $from WHERE $where GROUP BY $status",
        $params)->fetchAll();
    foreach ($groups as $group) {
        $count = (int) $group['total'];
        $counts[$group['rowStatus']] = $count;
        $counts['all'] += $count;
    }

    if ($filter !== 'all') {
        $where .= " AND $status = ?";
        $params[] = $filter;
    }
    $pages = max(1, (int) ceil($counts[$filter] / $pageSize));
    $page = min($pages, $page);
    $offset = ($page - 1) * $pageSize;
    $rows = admin_query($pdo, $label . ' list query',
        "SELECT {$config['select']} FROM $from WHERE $where
         ORDER BY {$config['id']} DESC LIMIT $pageSize OFFSET $offset", $params)->fetchAll();

    $pending = ($section === 'reports' && $keyword === '')
        ? $counts['pending']
        : (int) admin_query($pdo, 'Pending reports summary',
            "SELECT COUNT(*) FROM report WHERE status = 'pending'")->fetchColumn();
    admin_response(['ok' => true, 'rows' => $rows, 'counts' => $counts, 'page' => $page,
        'pages' => $pages, 'total' => $counts[$filter], 'pending' => $pending]);
}

function admin_detail(PDO $pdo, string $section, array $config, int $id): never
{
    if (!isset($config['detail'])) {
        admin_error('This section has no separate detail view.', 422);
    }
    $row = admin_query($pdo, $config['label'] . ' detail query',
        "SELECT {$config['detail']} FROM {$config['from']} WHERE {$config['id']} = ?", [$id])->fetch();
    if (!$row) {
        admin_error('Record not found.', 404);
    }
    if ($section === 'reports') {
        $review = admin_query($pdo, 'Review log query',
            'SELECT rb.reviewed_at AS reviewedAt, a.nickname AS reviewer
               FROM reviewed_by rb JOIN `user` a ON a.user_id = rb.reviewed_admin_id
              WHERE rb.report_id = ? ORDER BY rb.reviewed_at DESC, rb.reviewed_admin_id DESC LIMIT 1',
            [$id])->fetch();
        if ($review) {
            $row += $review;
        }
    }
    admin_response(['ok' => true, 'row' => $row]);
}

// Record the review decision and its audit trail together.
function admin_review(PDO $pdo, int $adminId, int $reportId, bool $approve): string
{
    $report = admin_query($pdo, 'Lock pending report',
        'SELECT r.status, p.product_id AS productId, p.user_id AS sellerId
           FROM report r JOIN product p ON p.product_id = r.product_id
          WHERE r.report_id = ? FOR UPDATE', [$reportId])->fetch();
    if (!$report || $report['status'] !== 'pending') {
        throw new DomainException('This report has already been reviewed or does not exist. Please refresh the list.');
    }
    $previousStatus = $approve
        ? admin_query($pdo, 'Lock and read seller status',
            'SELECT status FROM `user` WHERE user_id = ? FOR UPDATE', [$report['sellerId']])->fetchColumn()
        : null;

    // The database accepts an audit record while the report is still pending.
    admin_query($pdo, 'Save review record',
        'INSERT INTO reviewed_by (report_id, reviewed_admin_id, reviewed_at) VALUES (?, ?, NOW())',
        [$reportId, $adminId]);
    admin_query($pdo, 'Save review result and run database cascade',
        'UPDATE report SET status = ? WHERE report_id = ?',
        [$approve ? 'approved' : 'rejected', $reportId]);

    if (!$approve) {
        return 'Report rejected.';
    }
    $newStatus = admin_query($pdo, 'Read seller status after cascade',
        'SELECT status FROM `user` WHERE user_id = ?', [$report['sellerId']])->fetchColumn();
    $productStatus = admin_query($pdo, 'Read product status after cascade',
        'SELECT status FROM product WHERE product_id = ?', [$report['productId']])->fetchColumn();
    $message = match ($productStatus) {
        'removed' => 'Report confirmed: the product has been removed.',
        'reserved' => 'Report confirmed: the product keeps its in-transaction status.',
        'sold' => 'Report confirmed: the product stays marked as sold.',
        default => 'Report confirmed: the product status was kept.',
    };
    return $message . ($previousStatus !== 'banned' && $newStatus === 'banned' ? ' The seller account has been banned.' : '');
}

function admin_write(PDO $pdo, int $adminId): never
{
    $token = (string) ($_SERVER['HTTP_X_CSRF'] ?? '');
    if (!isset($_SESSION['csrf']) || !hash_equals($_SESSION['csrf'], $token)) {
        admin_error('This page has expired. Please refresh and try again.', 403);
    }
    session_write_close();

    $input = json_decode(file_get_contents('php://input') ?: '', true);
    $id = filter_var($input['id'] ?? null, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]);
    $action = $input['action'] ?? '';
    if (!$id || !in_array($action, ['approve', 'reject', 'suspend', 'reinstate', 'remove'], true)) {
        admin_error('Invalid action or record ID.', 422);
    }

    try {
        $pdo->beginTransaction();
        if ($action === 'approve' || $action === 'reject') {
            $message = admin_review($pdo, $adminId, $id, $action === 'approve');
        } elseif ($action === 'remove') {
            $updated = admin_query($pdo, 'Update product status',
                "UPDATE product SET status = 'removed', deleted_at = COALESCE(deleted_at, NOW())
                  WHERE product_id = ? AND status = 'available' AND deleted_at IS NULL",
                [$id])->rowCount();
            if (!$updated) {
                throw new DomainException('The product is removed, sold, in a transaction, or does not exist.');
            }
            $message = 'The product has been removed.';
        } else {
            $suspend = $action === 'suspend';
            $updated = admin_query($pdo, 'Update account status',
                "UPDATE `user` u JOIN normal_user n ON n.user_id = u.user_id
                    SET u.status = ? WHERE u.user_id = ? AND u.status = ? AND u.role = 'normal user'",
                [$suspend ? 'banned' : 'active', $id, $suspend ? 'active' : 'banned'])->rowCount();
            if (!$updated) {
                throw new DomainException('The account status has changed or the account does not exist. Please refresh the list.');
            }
            $message = $suspend ? 'The account has been banned.' : 'The account has been reinstated.';
        }
        $pdo->commit();
        admin_response(['ok' => true, 'message' => $message]);
    } catch (DomainException $error) {
        $pdo->rollBack();
        admin_error($error->getMessage(), 409);
    } catch (PDOException $error) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        if ((string) $error->getCode() === '45000') {
            if ($action === 'approve' || $action === 'reject') {
                admin_error('A database rule blocked this review, so the review result was not saved.', 409);
            }
            admin_error('A database rule blocked this operation, so the change was not saved.', 409);
        }
        if (in_array((int) ($error->errorInfo[1] ?? 0), [1205, 1213], true)) {
            admin_error('The record is being processed. Please refresh and try again.', 409);
        }
        throw $error;
    }
}

try {
    if (!isset($_SESSION['user_id'], $_SESSION['user_email'])) {
        admin_error('Please sign in as an administrator first.', 401);
    }
    $pdo = db();
    $admin = admin_query($pdo, 'Verify administrator identity',
        "SELECT u.user_id FROM `user` u JOIN administrator a ON a.user_id = u.user_id
          WHERE u.user_id = ? AND u.email = ? AND u.status = 'active' AND u.role = 'administrator'",
        [$_SESSION['user_id'], $_SESSION['user_email']])->fetchColumn();
    if (!$admin) {
        admin_error('Only administrators can access the admin panel.', 403);
    }
    if ($method === 'POST') {
        admin_write($pdo, (int) $admin);
    }
    if ($method !== 'GET') {
        admin_error('Request method not allowed.', 405);
    }
    session_write_close();

    $section = param('section', 'reports');
    $sections = admin_sections();
    if (!isset($sections[$section])) {
        admin_error('Admin section not found.', 404);
    }
    $id = int_param('id');
    if ($id !== null) {
        if ($id < 1) {
            admin_error('Invalid record ID.', 422);
        }
        admin_detail($pdo, $section, $sections[$section], $id);
    }
    admin_list($pdo, $section, $sections[$section]);
} catch (Throwable $error) {
    error_log($error->getMessage());
    admin_error('The database operation failed. Please check the service or try again later.', 500);
}
