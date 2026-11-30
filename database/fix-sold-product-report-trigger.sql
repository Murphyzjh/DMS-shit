-- Run against an existing project database to update report approvals.
DROP TRIGGER IF EXISTS `trg_report_approved`;

DELIMITER $$
CREATE TRIGGER `trg_report_approved` AFTER UPDATE ON `report` FOR EACH ROW BEGIN
    IF OLD.status = 'pending' AND NEW.status = 'approved' THEN
        -- Only delist eligible products. Confirmed reports still count for all product states.
        IF NOT EXISTS (
            SELECT 1 FROM `order`
            WHERE product_id = NEW.product_id AND status IN ('pending_payment','paid','awaiting_meetup')
        ) THEN
            UPDATE product SET status = 'removed'
            WHERE product_id = NEW.product_id AND status IN ('available','reserved');
        END IF;

        UPDATE user u
        SET u.status = 'banned'
        WHERE u.user_id = (SELECT p.user_id FROM product p WHERE p.product_id = NEW.product_id)
          AND u.status <> 'banned'
          AND (
              SELECT COUNT(DISTINCT r.product_id)
              FROM report r
              JOIN product p2 ON r.product_id = p2.product_id
              WHERE r.status = 'approved'
                AND p2.user_id = (SELECT p.user_id FROM product p WHERE p.product_id = NEW.product_id)
          ) >= 3;
    END IF;
END
$$
DELIMITER ;
