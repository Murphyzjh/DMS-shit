-- Use the project database before sourcing this file.
DELIMITER $$

DROP TRIGGER IF EXISTS `trg_order_after_cancel_release`$$
CREATE TRIGGER `trg_order_after_cancel_release` AFTER UPDATE ON `order` FOR EACH ROW BEGIN
    IF NEW.status = 'cancelled' AND OLD.status <> 'cancelled' THEN
        IF NOT EXISTS (
            SELECT 1 FROM `order`
            WHERE product_id = NEW.product_id
              AND status IN ('pending_payment', 'paid', 'awaiting_meetup')
              AND order_id <> NEW.order_id
        ) THEN
            UPDATE product p
               SET p.status = CASE WHEN EXISTS (
                   SELECT 1 FROM report r
                   WHERE r.product_id = p.product_id AND r.status = 'approved'
               ) THEN 'removed' ELSE 'available' END
             WHERE p.product_id = NEW.product_id
               AND p.status = 'reserved' AND p.deleted_at IS NULL;
        END IF;
    END IF;
END$$

DELIMITER ;
