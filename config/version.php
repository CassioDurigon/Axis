<?php

define('AXIS_VERSION', '4.9.0');

$releaseNotes = [
    "Ajustado o domínio;",
    "Correções técnicas para controle de cache;",
    "Publicado em produção no google, para permitir que qualquer um faça login;",
    "Ajustada a página de política de privacidade;",
    "Ajustado bug visual quando não há agendas para o dia atual."
];

define('AXIS_NOTES', json_encode($releaseNotes));
?>
