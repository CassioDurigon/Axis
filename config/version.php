<?php
// Defina a versão atual
define('AXIS_VERSION', '2.2.6');

$releaseNotes = [
    "Novo sistema de notificações de atualizações do sistema;",
    "Filtro para busca de tarefas;",
    "Melhorias na interface do modal de tarefas;",
    "Calendário completo na aba de calendário;",
    "Movido a aba de lembretes para o perfil do usuário;",
    "Reformulado o visual da aba de usuário;",
    "Possibilidade de configurar quantos minutos antes de um evento o sistema deve notificar.",
    "Ajuste para não fechar a seleção de prioridade se o sistema estiver sincronizando tarefas;"
];

define('AXIS_NOTES', json_encode($releaseNotes));
?>