-- Fix for huishi_v4 `trg_order_guard_status`.
--
-- Symptom: after an order reaches `completed`, every UPDATE on that row fails:
--     ERROR 1644: Order can turn into completed only when its original status
--                 is paid or awaiting_meetup
-- The guard checks `NEW.status = 'completed'` without excluding the case where
-- OLD.status is already 'completed', so writing `deleted_at` (soft delete of a
-- finished order), or any other bookkeeping column, is rejected.
--
-- The patch keeps every other rule identical and only limits the "arrived at
-- completed" check to real transitions.
--
-- Apply with:
--   mysql -u root -p --default-character-set=utf8mb4 huishi_v4 < migrations/005-fix-completed-order-trigger.sql

DELIMITER $$

DROP TRIGGER IF EXISTS `trg_order_guard_status`$$

CREATE TRIGGER `trg_order_guard_status` BEFORE UPDATE ON `order` FOR EACH ROW BEGIN

    IF NEW.status = 'cancelled' AND EXISTS(
        SELECT 1 FROM payment WHERE order_id = OLD.order_id AND status='success'
    ) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Order with successful payment cannot be cancelled';
    END IF;


    IF NEW.status = 'completed' AND OLD.status <> 'completed' AND NOT EXISTS (
        SELECT 1 FROM payment WHERE order_id = OLD.order_id AND status = 'success'
    ) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Cannot complete order without successful payment record';
    END IF;

    IF OLD.status = 'completed' AND NEW.status <> 'completed' THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Completed order cannot change status';
    END IF;

    IF OLD.status = 'cancelled' AND NEW.status <> 'cancelled' THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Cancelled order cannot change status';
    END IF;

    IF NEW.status = 'completed' AND OLD.status <> 'completed' AND OLD.status NOT IN ('paid', 'awaiting_meetup') THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Order can turn into completed only when its original status is paid or awaiting_meetup';
    END IF;

    IF OLD.status = 'pending_payment' AND NEW.status NOT IN ('pending_payment', 'paid', 'cancelled') THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Pending order can only turn to paid or cancelled';
    END IF;

    IF OLD.status = 'paid' AND NEW.status NOT IN ('paid', 'awaiting_meetup', 'cancelled', 'completed') THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Paid order can only turn to awaiting_meetup, cancelled or completed';
    END IF;

    IF OLD.status = 'awaiting_meetup' AND NEW.status NOT IN ('awaiting_meetup', 'completed', 'cancelled') THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Awaiting meetup order can only turn to completed or cancelled';
    END IF;

    IF NEW.status = 'awaiting_meetup' THEN
        SET @shipping = (SELECT requires_shipping FROM product WHERE product_id = NEW.product_id);
        IF @shipping = 0 THEN
            SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'This product do not need hand delivery';
        END IF;
        IF @shipping = 1 AND (NEW.meetup_place IS NULL OR TRIM(NEW.meetup_place) = '') THEN
            SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'This product requires hand delivery, meeting place must be specified';
        END IF;
    END IF;

    IF NEW.status = 'completed' AND OLD.status <> 'completed' THEN
        SET NEW.completed_at = NOW();
    END IF;

    IF NEW.status = 'cancelled' AND OLD.status <> 'cancelled' THEN
        SET NEW.cancelled_at = NOW();
    END IF;
END$$

DELIMITER ;
