<?php
// Defina a versão atual
define('AXIS_VERSION', '2.2.8');

$releaseNotes = [
    "Adicionado a página de política de privacidade;",
    "Ajustado as funções de calendário, garantindo melhor performance e correção de bugs relacionados a hora.",
    "Ajustado o tamanho do modal de atualização"
];

define('AXIS_NOTES', json_encode($releaseNotes));
?>