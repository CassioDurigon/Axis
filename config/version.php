<?php
// Defina a versão atual
define('AXIS_VERSION', '2.2.8');

$releaseNotes = [
    "Corrigido bug de não abrir tarefas",
    "Corrigido bug de dia errado no calendário se não recarregar a página"
];

define('AXIS_NOTES', json_encode($releaseNotes));
?>