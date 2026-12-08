<?php
declare(strict_types=1);

/**
 * Handover code
 *
 * A four-digit code derived from order_no, so it needs no extra column. The
 * buyer sees it on the order page; the seller has to type it before an in-person
 * order can move to awaiting_meetup.
 *
 * This is not a cryptographic secret (both sides can derive it); it is a ritual
 * for the handover: the seller must have actually met the buyer to know the code.
 */
function handover_code(string $orderNo): string
{
    $hash = crc32($orderNo . '|huishi-handover');
    return (string) (1000 + ($hash % 9000));
}

// Verify the submitted handover code against the order.
function handover_code_matches(string $orderNo, string $input): bool
{
    $input = trim($input);
    if (preg_match('/\A[0-9]{4}\z/', $input) !== 1) {
        return false;
    }
    return hash_equals(handover_code($orderNo), $input);
}
