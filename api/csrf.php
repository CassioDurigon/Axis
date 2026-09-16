<?php
require '../config/session_config.php';
axisGuard(['GET']);
header('Content-Type: application/json; charset=utf-8');
echo json_encode(['csrf_token'=>axisCsrfToken()]);
