<?php

define('AXIS_VERSION', '6.3.0');

$releaseNotes = [
    "Visual refatorado!",
    "Ajustado a forma de login, para não pedir autorização do google mais de uma vez;",
    "Ajustado o visual das telas de login cancelado e exclusão de conta."
];

define('AXIS_NOTES', json_encode($releaseNotes));
?>