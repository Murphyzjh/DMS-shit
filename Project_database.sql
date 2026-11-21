CREATE TABLE user (
    user_id INT AUTO_INCREMENT PRIMARY KEY,
    nickname VARCHAR(50) NOT NULL,
    email VARCHAR(100) NOT NULL UNIQUE,
    password VARCHAR(255) NOT NULL,
    status VARCHAR(20) NOT NULL,
    role VARCHAR(20) NOT NULL,
    CHECK(status IN ('active','banned') AND role IN('normal user','administrator'))
);

CREATE TABLE normal_user (
    user_id INT PRIMARY KEY,
    student_number VARCHAR(80) UNIQUE,
    created_at DATETIME NOT NULL,
    FOREIGN KEY (user_id) REFERENCES user(user_id) ON DELETE CASCADE
);


CREATE TABLE administrator (
    user_id INT PRIMARY KEY,
    FOREIGN KEY (user_id) REFERENCES user(user_id) ON DELETE CASCADE
);


CREATE TABLE category (
    category_id INT PRIMARY KEY AUTO_INCREMENT,
    name VARCHAR(50) NOT NULL UNIQUE
);


CREATE TABLE product (
    product_id INT PRIMARY KEY AUTO_INCREMENT,
    title VARCHAR(100) NOT NULL,
    price DECIMAL(10,2) NOT NULL,
    description TEXT,
    status VARCHAR(20) NOT NULL,
    deleted_at DATETIME NULL,
    requires_shipping BOOLEAN NOT NULL,
    category_id INT NOT NULL,
    user_id INT NOT NULL,
    item_condition VARCHAR(20) NOT NULL,
    FOREIGN KEY (category_id) REFERENCES category(category_id),
    FOREIGN KEY (user_id) REFERENCES user(user_id),
    CHECK(status IN ('available','removed','sold','reserved') and item_condition IN ('New','Like new','Good','Fair','Not applicable'))
);




CREATE TABLE product_image (
    image_id INT PRIMARY KEY AUTO_INCREMENT,
    product_id INT NOT NULL,
    sort_order INT NOT NULL DEFAULT 0,
    is_cover BOOLEAN NOT NULL DEFAULT 0,
    image_path MEDIUMBLOB NOT NULL,
    mime_type VARCHAR(100) NOT NULL,
    FOREIGN KEY (product_id) REFERENCES product(product_id) ON DELETE CASCADE
);


CREATE TABLE cart (
    cart_id INT PRIMARY KEY AUTO_INCREMENT,
    user_id INT NOT NULL UNIQUE,
    last_update DATETIME NOT NULL,

    FOREIGN KEY (user_id) REFERENCES user(user_id)
);


CREATE TABLE `order` (
    order_id INT PRIMARY KEY AUTO_INCREMENT,
    order_no VARCHAR(50) NOT NULL UNIQUE,
    contact_name VARCHAR(50) NOT NULL,
    contact_phone VARCHAR(20) NOT NULL,
    unit_price DECIMAL(10,2) NOT NULL,
    meetup_place VARCHAR(100) NULL,
    message VARCHAR(200) NULL,
    status VARCHAR(20) NOT NULL,
    created_at DATETIME NOT NULL,
    paid_at DATETIME NULL,
    completed_at DATETIME NULL,
    cancelled_at DATETIME NULL,
    deleted_at DATETIME NULL,
    user_id INT NOT NULL,
   
    product_id INT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES user(user_id),
    
    FOREIGN KEY (product_id) REFERENCES product(product_id),
    CHECK(status IN ('pending_payment','paid','awaiting_meetup','completed','cancelled'))
);




CREATE TABLE payment (
    payment_id INT PRIMARY KEY AUTO_INCREMENT,
    order_id INT NOT NULL,
    amount DECIMAL(10,2) NOT NULL,
    method VARCHAR(30) NOT NULL,
    status VARCHAR(20) NOT NULL,
    idempotency_key VARCHAR(100) NOT NULL UNIQUE,
    transaction_no VARCHAR(64) NULL UNIQUE,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    paid_at DATETIME NULL,
    FOREIGN KEY (order_id) REFERENCES `order`(order_id),
    CHECK(method IN ('wallet','qr') and status IN ('created','success','failed','cancelled'))
);



CREATE TABLE report (
    report_id INT PRIMARY KEY AUTO_INCREMENT,
    cid INT NOT NULL,
   
    product_id INT NOT NULL,
    created_at DATETIME NOT NULL,
    status VARCHAR(20) NOT NULL,
    reason TEXT NOT NULL,
    FOREIGN KEY (cid) REFERENCES normal_user(user_id),
    FOREIGN KEY (product_id) REFERENCES product(product_id),
    CHECK(status IN ('pending','approved','rejected'))
);


CREATE TABLE reviewed_by (
    report_id INT NOT NULL,
    reviewed_admin_id INT NOT NULL,
    reviewed_at DATETIME NOT NULL,

    PRIMARY KEY (report_id, reviewed_admin_id),
    FOREIGN KEY (report_id) REFERENCES report(report_id),
    FOREIGN KEY (reviewed_admin_id) REFERENCES administrator(user_id)
);

CREATE TABLE in_cart(
    cart_id INT NOT NULL,
    product_id INT NOT NULL ,
    status VARCHAR(20) NOT NULL,
    added_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    price_at_add DECIMAL(10,2) NULL,
    PRIMARY KEY(cart_id,product_id),
    FOREIGN KEY(cart_id) REFERENCES cart(cart_id),
    FOREIGN KEY(product_id) REFERENCES product(product_id),
    CHECK(status IN ('sold','removed','available','reserved'))
);


DELIMITER |
CREATE TRIGGER trg_order_fill_defaults
BEFORE INSERT ON `order`
FOR EACH ROW
BEGIN
    IF EXISTS (SELECT 1 FROM product WHERE product_id = NEW.product_id AND (status IN ('removed','sold') OR deleted_at IS NOT NULL))
       OR (SELECT product_id FROM product WHERE product_id = NEW.product_id) IS NULL THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'The product is not exists, sold or removed can not be placed into an order';
    END IF;
    IF EXISTS (
        SELECT 1 FROM product p JOIN `user` u ON u.user_id = p.user_id
        WHERE p.product_id = NEW.product_id AND u.status = 'banned'
    ) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'The seller is banned; this product cannot be ordered';
    END IF;
    SET NEW.unit_price = (SELECT price FROM product WHERE product_id = NEW.product_id);
    IF NEW.order_no IS NULL OR NEW.order_no = '' THEN
        SET NEW.order_no = CONCAT('ORD_', UNIX_TIMESTAMP(), '_', FLOOR(RAND()*10000));
    END IF;
END |
DELIMITER ;

DELIMITER |
CREATE TRIGGER trg_order_block_self_purchase
BEFORE INSERT ON `order`
FOR EACH ROW
BEGIN
    IF EXISTS (
        SELECT 1 FROM product
        WHERE product_id = NEW.product_id
        AND user_id = NEW.user_id
    ) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Cannot buy a product that is published by yourself';
    END IF;
END |
DELIMITER ;

DELIMITER |
CREATE TRIGGER trg_order_block_duplicate_active
BEFORE INSERT ON `order`
FOR EACH ROW
BEGIN
    IF EXISTS (
        SELECT 1 FROM `order`
        WHERE product_id = NEW.product_id
        AND status IN ('pending_payment', 'paid', 'awaiting_meetup')
    ) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'The product already has an order that is pending,paid or awaiting so it cannot be placed into an order';
    END IF;
END |
DELIMITER ;

DELIMITER |
CREATE TRIGGER trg_order_guard_status
BEFORE UPDATE ON `order`
FOR EACH ROW
BEGIN
  
    IF OLD.status = 'completed' AND NEW.status <> 'completed' THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Completed order cannot change status';
    END IF;

    IF OLD.status = 'cancelled' AND NEW.status <> 'cancelled' THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Cancelled order cannot change status';
    END IF;

    IF NEW.status = 'completed' AND OLD.status NOT IN ('paid', 'awaiting_meetup') THEN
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

    IF NEW.status = 'completed' AND OLD.status <> 'completed' THEN
        SET NEW.completed_at = NOW();
    END IF;
    
    
    IF NEW.status = 'awaiting_meetup' AND (SELECT requires_shipping FROM product WHERE product_id = NEW.product_id) = 1 THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'This product requires shipping and cannot be handed over in person';
    END IF;
END |
DELIMITER ;


DELIMITER |
CREATE TRIGGER trg_product_guard_status
BEFORE UPDATE ON product
FOR EACH ROW
BEGIN
    IF OLD.status = 'sold' AND NEW.status <> 'sold' THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Sold product cannot change status';
    END IF;

    IF OLD.status = 'available' AND NEW.status NOT IN ('available', 'reserved', 'removed') THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Available product can only turn to reserved or removed';
    END IF;

    IF OLD.status = 'reserved' AND NEW.status NOT IN ('reserved', 'available', 'sold', 'removed') THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Reserved product can turn to available, sold or removed';
    END IF;

    IF OLD.status = 'removed' AND NEW.status NOT IN ('removed', 'available') THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Removed product can only turn back to available';
    END IF;
END |
DELIMITER ;

DELIMITER |
CREATE TRIGGER trg_order_freeze_amount
BEFORE UPDATE ON `order`
FOR EACH ROW
BEGIN
    IF OLD.status = 'paid' THEN
        IF NEW.unit_price <> OLD.unit_price OR NEW.product_id <> OLD.product_id
           OR NEW.user_id <> OLD.user_id THEN
            SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'If an order is paid user cannot change its unit price, product and buyer';
        END IF;
    END IF;
END |
DELIMITER ;

DELIMITER |
CREATE TRIGGER trg_order_block_hard_delete
BEFORE DELETE ON `order`
FOR EACH ROW
BEGIN
    IF EXISTS (SELECT 1 FROM payment WHERE order_id = OLD.order_id) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'If there is a payment record of a specific order, then it can not be delete directly. Please use soft deletion';
    END IF;
END |
DELIMITER ;


DELIMITER |
CREATE TRIGGER trg_payment_sync_order
AFTER UPDATE ON payment
FOR EACH ROW
BEGIN
    IF NEW.status = 'success' AND OLD.status <> 'success' THEN
        UPDATE `order` SET status = 'paid', paid_at = NOW()
        WHERE order_id = NEW.order_id 
        AND status = 'pending_payment';
END IF;

END |
DELIMITER ;


DELIMITER |
CREATE TRIGGER trg_product_offline_clean_cart
AFTER UPDATE ON product
FOR EACH ROW
BEGIN
    IF NEW.status IN ('removed','sold') AND OLD.status NOT IN ('removed','sold') THEN
        UPDATE in_cart set status='removed' WHERE product_id = NEW.product_id;
    END IF;
END |
DELIMITER ;

DELIMITER |
CREATE TRIGGER trg_cart_validate
BEFORE INSERT ON in_cart
FOR EACH ROW
BEGIN
    IF (SELECT status FROM product WHERE product_id = NEW.product_id) <> 'available' THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'The product is not available cannot be added into shopping cart';
    END IF;

    IF EXISTS (
        SELECT 1 FROM product p JOIN `user` u ON u.user_id = p.user_id
        WHERE p.product_id = NEW.product_id AND u.status = 'banned'
    ) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'The seller is banned; this product cannot be added';
    END IF;

    SET NEW.price_at_add = (SELECT price FROM product WHERE product_id = NEW.product_id);

    IF EXISTS (
        SELECT 1 FROM in_cart
        WHERE cart_id = NEW.cart_id AND product_id = NEW.product_id
    ) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'This product is already in your shopping cart';
    END IF;

    IF EXISTS (
        SELECT 1 FROM cart c
        JOIN product p ON p.product_id = NEW.product_id
        WHERE c.cart_id = NEW.cart_id AND c.user_id = p.user_id
    ) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'You cannot add your own product to cart';
    END IF;
END |
DELIMITER ;

DELIMITER |
CREATE TRIGGER trg_product_reserved_guard
BEFORE UPDATE ON product
FOR EACH ROW
BEGIN
    IF OLD.status = 'reserved' AND NEW.status = 'available' AND EXISTS (
        SELECT 1 FROM `order`
        WHERE product_id = OLD.product_id AND status IN ('pending_payment','paid','awaiting_meetup')
    ) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'This product has active order cannot set to available';
    END IF;
END |
DELIMITER ;

DELIMITER |
CREATE TRIGGER trg_product_lock_trading
BEFORE UPDATE ON product
FOR EACH ROW
BEGIN
    IF EXISTS (
        SELECT 1 FROM `order`
        WHERE product_id = OLD.product_id
        AND status IN ('pending_payment','paid','awaiting_meetup')
    ) THEN
        IF NEW.price <> OLD.price
           OR NEW.description <> OLD.description
           OR NEW.requires_shipping <> OLD.requires_shipping
           OR NEW.title <> OLD.title THEN
            SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'This product is in an active order so its information cannot be changed';
        END IF;
    END IF;
END |
DELIMITER ;

DELIMITER |
CREATE TRIGGER trg_product_block_remove_with_order
BEFORE UPDATE ON product
FOR EACH ROW
BEGIN
    IF (NEW.status = 'removed' OR NEW.deleted_at IS NOT NULL) AND EXISTS (
        SELECT 1 FROM `order`
        WHERE product_id = OLD.product_id
        AND status IN ('pending_payment','paid','awaiting_meetup')
    ) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'This product is in an active order so cannot be removed';
    END IF;
END |
DELIMITER ;

DELIMITER |
CREATE TRIGGER trg_product_block_physical_delete
BEFORE DELETE ON product
FOR EACH ROW
BEGIN
    IF EXISTS (
        SELECT 1 FROM `order`
        WHERE product_id = OLD.product_id
        AND status IN ('pending_payment','paid','awaiting_meetup')
    ) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'This product is in an active order so cannot be deleted directly';
    END IF;
END |
DELIMITER ;

DELIMITER |
CREATE TRIGGER trg_order_check_delivery
BEFORE INSERT ON `order`
FOR EACH ROW
BEGIN
    IF (SELECT requires_shipping FROM product WHERE product_id = NEW.product_id) = 0
       AND (NEW.meetup_place IS NULL OR NEW.meetup_place = '') THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'This product using hand delivery meeting place must be specified';
    END IF;
END |
DELIMITER ;

DELIMITER |
CREATE TRIGGER trg_order_check_delivery_update
BEFORE UPDATE ON `order`
FOR EACH ROW
BEGIN
    IF (SELECT requires_shipping FROM product WHERE product_id = NEW.product_id) = 0
       AND (NEW.meetup_place IS NULL OR NEW.meetup_place = '') THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'This product using hand delivery meeting place must be specified';
    END IF;
END |
DELIMITER ;

DELIMITER |
CREATE TRIGGER trg_order_complete_sync_product
AFTER UPDATE ON `order`
FOR EACH ROW
BEGIN
    IF NEW.status = 'completed' AND OLD.status <> 'completed' THEN
        UPDATE product SET status = 'sold' WHERE product_id = NEW.product_id;
    END IF;
END |
DELIMITER ;

DELIMITER |
CREATE TRIGGER trg_report_approved
AFTER UPDATE ON report
FOR EACH ROW
BEGIN
    IF OLD.status = 'pending' AND NEW.status = 'approved' THEN
        UPDATE product SET status = 'removed' WHERE product_id = NEW.product_id;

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
END |
DELIMITER ;

DELIMITER |
CREATE TRIGGER trg_order_after_insert_reserve
AFTER INSERT ON `order`
FOR EACH ROW
BEGIN
    IF NEW.status = 'pending_payment' THEN
        UPDATE product
           SET status = 'reserved'
         WHERE product_id = NEW.product_id AND status = 'available';
    END IF;
END |
DELIMITER ;

DELIMITER |
CREATE TRIGGER trg_order_after_cancel_release
AFTER UPDATE ON `order`
FOR EACH ROW
BEGIN
    IF NEW.status = 'cancelled' AND OLD.status <> 'cancelled' THEN
        IF NOT EXISTS (
            SELECT 1 FROM `order`
            WHERE product_id = NEW.product_id
              AND status IN ('pending_payment','paid','awaiting_meetup')
              AND order_id <> NEW.order_id
        ) THEN
            UPDATE product
               SET status = 'available'
             WHERE product_id = NEW.product_id AND status = 'reserved';
        END IF;
    END IF;
END |
DELIMITER ;

DELIMITER |
CREATE TRIGGER trg_payment_before_insert
BEFORE INSERT ON payment
FOR EACH ROW
BEGIN
    IF NEW.status = 'success'
       AND EXISTS (SELECT 1 FROM payment
                   WHERE order_id = NEW.order_id AND status = 'success') THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'There is already a successful payment for this order';
    END IF;

    IF EXISTS (
        SELECT 1 FROM `order` o
        JOIN product p ON o.product_id = p.product_id
        WHERE o.order_id = NEW.order_id AND p.status IN ('removed','sold')
    ) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'The product is sold or removed; payment is not allowed';
    END IF;

    IF EXISTS (
        SELECT 1 FROM `order` o
        JOIN product p ON o.product_id = p.product_id
        JOIN `user` u ON u.user_id = p.user_id
        WHERE o.order_id = NEW.order_id AND u.status = 'banned'
    ) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'The seller is banned; payment is not allowed';
    END IF;

    IF EXISTS (SELECT 1 FROM `order`
               WHERE order_id = NEW.order_id AND status IN ('cancelled','completed')) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Cannot pay for a cancelled or completed order';
    END IF;
END |
DELIMITER ;

DELIMITER |
CREATE TRIGGER trg_payment_before_update
BEFORE UPDATE ON payment
FOR EACH ROW
BEGIN
    IF NEW.status = 'success' AND OLD.status <> 'success'
       AND EXISTS (SELECT 1 FROM payment
                   WHERE order_id = NEW.order_id AND status = 'success'
                     AND payment_id <> NEW.payment_id) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'There is already a successful payment for this order';
    END IF;
END |
DELIMITER ;