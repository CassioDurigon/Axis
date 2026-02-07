<?php
// Defina a versão atual
define('AXIS_VERSION', '3.0.0');

$releaseNotes = [
    "Separado as permissões de edição e leitura de tarefas",
    "Prioridade individual, mesmo para tarefas compartilhadas",
    "tempo gasto individual, mesmo para tarefas compartilhadas",
    "Ajustado várias funções para a colaboração entre tarefas ser mais intuitiva e individual.",
    "Aplicado o novo ícone do sistema",
    "Corrigido diversos bugs internos"
];

define('AXIS_NOTES', json_encode($releaseNotes));
?>