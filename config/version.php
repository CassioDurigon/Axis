<?php
// Defina a versão atual
define('AXIS_VERSION', '3.0.1');

$releaseNotes = [
    "Criado as permissões de edição e leitura de tarefas para colaboradores;",
    "Prioridade e tempo gasto passaram a ser individuais, mesmo para tarefas compartilhadas;",
    "Ajustado várias funções para a colaboração entre tarefas ser mais intuitiva e individual;",
    "Aplicado o novo ícone do sistema",
    "Implementado a dashboard de estatísticas pessoais;",
    "Melhorado o registro de tempo, para que salve quando o tempo é lançado e possa ser visualizado por dia, semana ou mês;",
    "Corrigido diversos bugs internos."
];

define('AXIS_NOTES', json_encode($releaseNotes));
?>