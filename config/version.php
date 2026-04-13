<?php
// Defina a versão atual
define('AXIS_VERSION', '4.5.0');

$releaseNotes = [
    "Correção definitiva da tela piscando: sincronia inteligente entre Google OAuth e Sessão PHP.",
    "Agenda inteligente: limite de 5 eventos por dia e grid sem linhas vazias.",
    "Dashboard aprimorado: agora você vê os nomes das tarefas concluídas na semana. - Sugestão de Luciano Fiorentin",
    "Sistema de Feedback: reports agora geram tarefas para o administrador com prévia do assunto no título.",
    "Ajustes finos de UI: melhorias nas setas de seleção, rádio buttons e notificações em modo escuro.",
    "Performance: alguns ajustes técnicos que melhoram a navegação."
];

define('AXIS_NOTES', json_encode($releaseNotes));
?>
