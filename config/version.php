<?php

define('AXIS_VERSION', '6.3.1');

$releaseNotes = [
    "Proteção do login e da agenda e ajuste no reenvio de tarefas.",
    "Visual refatorado!",
    "Ajustado a forma de login, para não pedir autorização do google mais de uma vez;",
    "Ajustado o visual das telas de login cancelado e exclusão de conta."
];

define('AXIS_NOTES', json_encode($releaseNotes));
?>
