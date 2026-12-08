<?php
/**
 * GET /api/reports.php
 *
 * Reports filed by the current user, with the outcome after admin review.
 * Read-only; the data comes from report and reviewed_by.
 */
declare(strict_types=1);

// Read the reports submitted by the signed-in user.
require __DIR__ . '/../../purchase/api/_purchase.php';

$started = timing_start();
$user = purchase_user();
$pdo = db();

$stmt = $pdo->prepare(
    "SELECT r.report_id, r.status, r.created_at, r.reason,
            p.product_id, p.title, p.status AS product_status,
            (SELECT rb.reviewed_at FROM reviewed_by rb
              WHERE rb.report_id = r.report_id
              ORDER BY rb.reviewed_at DESC, rb.reviewed_admin_id DESC LIMIT 1) AS reviewed_at,
            (SELECT a.nickname FROM reviewed_by rb
               JOIN `user` a ON a.user_id = rb.reviewed_admin_id
              WHERE rb.report_id = r.report_id
              ORDER BY rb.reviewed_at DESC, rb.reviewed_admin_id DESC LIMIT 1) AS reviewer
       FROM report r
       JOIN product p ON p.product_id = r.product_id
      WHERE r.cid = ?
      ORDER BY r.created_at DESC, r.report_id DESC
      LIMIT 100"
);
$stmt->execute([(int) $user['user_id']]);

$counts = ['pending' => 0, 'approved' => 0, 'rejected' => 0];
$reports = [];
foreach ($stmt->fetchAll() as $row) {
    $status = (string) $row['status'];
    if (isset($counts[$status])) {
        $counts[$status]++;
    }
    $reports[] = [
        'report_id' => (int) $row['report_id'],
        'status' => $status,
        'created_at' => $row['created_at'],
        'reason' => (string) ($row['reason'] ?? ''),
        'product_id' => (int) $row['product_id'],
        'product_name' => (string) $row['title'],
        'product_status' => (string) $row['product_status'],
        'reviewed_at' => $row['reviewed_at'],
        'reviewer' => $row['reviewer'] !== null ? (string) $row['reviewer'] : null,
    ];
}

purchase_out([
    'ok' => true,
    'ms' => timing_ms($started),
    'reports' => $reports,
    'counts' => $counts,
]);
