<?php
// Preserve query parameters and the HTTP method when forwarding old links.
$query = $_SERVER['QUERY_STRING'] ?? '';
header('Location: ../register.php' . ($query === '' ? '' : '?' . $query), true, 307);
exit;
