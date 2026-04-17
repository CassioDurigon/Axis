<?php
// Defina a versão atual
define('AXIS_VERSION', '4.6.0');

$releaseNotes = [
    "Dashboard em tempo real: métricas de produtividade, prazos e prioridades agora atualizam instantaneamente sem precisar recarregar a página.",
    "Histórico da semana: novo modal interativo no card de 'Concluídas' para visualizar todas as entregas, com filtro de ciclo semanal (ex: terça a terça) salvo automaticamente.",
    "Visão Geral otimizada: o card de tarefas concluídas agora exibe uma prévia limpa, revelando o restante da lista apenas quando você quiser.",
    "Dark Mode aprimorado: correção de legibilidade e melhoria de contraste no card de 'Prazos Imediatos', ganhando novas badges de status translúcidas.",
    "Performance: migração estratégica do processamento de dados do Dashboard para o cliente, deixando a navegação muito mais rápida e fluida."
];

define('AXIS_NOTES', json_encode($releaseNotes));
?>
