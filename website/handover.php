<?php
declare(strict_types=1);

/**
 * 面交码（Handover code）
 *
 * 4 位数字，直接由 order_no 推导，不占用任何字段。买家在「我的订单」看到它，
 * 卖家在确认交付时必须输入；输错就无法把订单推进到 awaiting_meetup。
 *
 * 这不是密码学的安全凭据（双方都能算出来），而是一个当面交接的仪式：
 * 卖家必须真的见到买家、真的拿到码，才能点下「确认交付」。
 */
function handover_code(string $orderNo): string
{
    $hash = crc32($orderNo . '|huishi-handover');
    return (string) (1000 + ($hash % 9000));
}

function handover_code_matches(string $orderNo, string $input): bool
{
    $input = trim($input);
    if (preg_match('/\A[0-9]{4}\z/', $input) !== 1) {
        return false;
    }
    return hash_equals(handover_code($orderNo), $input);
}
