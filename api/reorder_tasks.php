<?php
require '../config/db_connect.php';
require '../config/session_config.php';
require_once '../core/task_order.php';
header('Content-Type: application/json');
axisGuard(['POST']);
$data = axisJson();
try {
    $priorities = axisReorderTasks($pdo, (int) $_SESSION['user_id'], $data['ids'] ?? null);
    echo json_encode(['status' => 'success', 'prioridades' => $priorities]);
} catch (Throwable $e) { axisError($e); }
