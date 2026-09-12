<?php

define('AXIS_VERSION', '4.8.0');

$releaseNotes = [
    "Ajustado o domínio;",
    "Correções técnicas para controle de cache;",
    "Publicado em produção no google, para permitir que qualquer um faça login."
];

define('AXIS_NOTES', json_encode($releaseNotes));
?>
