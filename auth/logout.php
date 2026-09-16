<?php
require '../config/session_config.php';
// GET never destroys state. Old bookmarks lead to the application/login.
if (($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'GET') {
    header('Location: '.(isset($_SESSION['user_id']) ? '../views/index.php' : 'login.php'));
    exit;
}
axisGuard(['POST']);
axisJson();
axisInvalidateSession();
header('Content-Type: application/json; charset=utf-8');
echo json_encode(['status'=>'success']);
