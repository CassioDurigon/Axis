<?php
// Defina a versão atual
define('AXIS_VERSION', '3.3.2');

$releaseNotes = [
    "Ajustado e melhorado o sistema de notificações",
    "Corrigido vários bugs",
    "Melhorado o visual da aba de agenda e corrigido a exibição dos eventos",
    "Adicionado tags para tarefas, configuráveis no perfil do usuário"
];

define('AXIS_NOTES', json_encode($releaseNotes));
?>