<?php
require_once '../config/version.php';

header('Content-Type: application/json');

$notasArray = json_decode(AXIS_NOTES);

echo json_encode([
    'version' => AXIS_VERSION,
    'notes'   => $notasArray
]);
?>