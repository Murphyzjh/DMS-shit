<?php
declare(strict_types=1);

// Validate the logout request before clearing the session and its cookie.
require __DIR__ . '/../core/auth.php';
if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    header('Allow: POST');
    http_response_code(405);
    exit;
}
startAuth();
requireCsrf();
$_SESSION = [];
$cookie = session_get_cookie_params();
unset($cookie['lifetime']);
setcookie(session_name(), '', ['expires' => time() - 3600] + $cookie);
session_destroy();
redirect('index.php');
