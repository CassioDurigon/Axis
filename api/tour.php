<?php
require '../config/session_config.php';
header('Content-Type: application/json');
axisGuard(['POST']);
if (!isset($_SESSION['user_id'])) axisFail(401, 'UNAUTHORIZED');
$_SESSION['axis_tour_pending'] = false;
echo json_encode(['status' => 'success']);
