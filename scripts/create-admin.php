<?php
declare(strict_types=1);

if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}
require __DIR__ . '/../website/auth.php';

// Validate the command-line account details before creating an administrator.
if ($argc !== 4) {
    fwrite(STDERR, "Usage: php scripts/create-admin.php ID EMAIL NICKNAME\n");
    exit(1);
}
[, $id, $email, $nickname] = $argv;
$email = strtolower(trim($email));
$nickname = trim($nickname);
if (!validAccountId($id) || strlen($email) > 100 || !filter_var($email, FILTER_VALIDATE_EMAIL)
    || $nickname === '' || mb_strlen($nickname) > 50) {
    fwrite(STDERR, "Invalid ID, email or nickname.\n");
    exit(1);
}
fwrite(STDERR, "Enter an admin password via standard input (8–72 bytes): ");
$password = rtrim((string) fgets(STDIN), "\r\n");
if (!validNewPassword($password)) {
    fwrite(STDERR, "Invalid password.\n");
    exit(1);
}
try {
    createAccount((int) $id, $nickname, $email, $password, 'administrator');
    fwrite(STDOUT, "Administrator created.\n");
} catch (PDOException $exception) {
    fwrite(STDERR, "Could not create administrator: " . $exception->getMessage() . "\n");
    exit(1);
}
