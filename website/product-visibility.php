<?php
declare(strict_types=1);

/**
 * Visibility rules shared by the catalogue, profile and purchase pages.
 *
 * A listing is taken off the marketplace in two situations: the seller removes
 * it, or an administrator removes it after an approved report. Both cases set
 * `product.status = 'removed'` (an approved report follows the same state
 * machine), and a deleted listing must be invisible on both the buyer and the
 * seller side. Orders already attached to it stay readable so in-flight
 * transactions can still be updated.
 */

// Hold the listing out of public views while any report is pending.
const PRODUCT_UNDER_MODERATION_SQL = "EXISTS (
    SELECT 1 FROM report moderation_report
    WHERE moderation_report.product_id = p.product_id
      AND moderation_report.status = 'pending'
)";

// Approved reports keep a listing out of public views and purchase flows, even
// when an older cancellation trigger released it back to available.
const PRODUCT_HAS_APPROVED_REPORT_SQL = "EXISTS (
    SELECT 1 FROM report approved_report
    WHERE approved_report.product_id = p.product_id
      AND approved_report.status = 'approved'
)";

// A listing that still exists for its participants: not removed, not deleted.
const LIVE_PRODUCT_SQL = "p.status <> 'removed' AND p.deleted_at IS NULL";

const PRODUCT_VISIBLE_DURING_MODERATION_SQL = "NOT " . PRODUCT_UNDER_MODERATION_SQL
    . " AND NOT " . PRODUCT_HAS_APPROVED_REPORT_SQL;

// Buyers only ever see sellable listings.
const BUYER_VISIBLE_PRODUCT_SQL = "p.status = 'available' AND p.deleted_at IS NULL AND " . PRODUCT_VISIBLE_DURING_MODERATION_SQL;

// Sellers keep their own history (sold / reserved) but a removed listing is
// hidden from them as well, exactly like it is hidden from buyers.
const SELLER_VISIBLE_PRODUCT_SQL = LIVE_PRODUCT_SQL;

// Cart rows follow the listing: a deleted listing disappears from the cart.
const CART_VISIBLE_PRODUCT_SQL = LIVE_PRODUCT_SQL . " AND " . PRODUCT_VISIBLE_DURING_MODERATION_SQL;
