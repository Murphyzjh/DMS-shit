<?php
declare(strict_types=1);

// Public catalogue queries join product as p.
const PRODUCT_UNDER_MODERATION_SQL = "EXISTS (
    SELECT 1 FROM report moderation_report
    WHERE moderation_report.product_id = p.product_id
      AND moderation_report.status IN ('pending', 'approved')
)";

const BUYER_VISIBLE_PRODUCT_SQL = "p.status = 'available' AND p.deleted_at IS NULL
    AND NOT " . PRODUCT_UNDER_MODERATION_SQL;
