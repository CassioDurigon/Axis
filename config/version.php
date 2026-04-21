<?php

define('AXIS_VERSION', '4.7.0');

$releaseNotes = [
    "Corrigido problema de ordenação logo após salvar tarefas",
    "Resolvido problema de ficar recarregando as tarefas a cada 30 segundos desnecessariamente",
    "Corrigido alguns bugs visuais no tema dark",
    "Melhorado o salvamento de filtros aplicados em tarefas, ao recarregar a página os filtros agora permanecem aplicados",
    "Corrigido o problema ao enviar um feedback"
];

define('AXIS_NOTES', json_encode($releaseNotes));
?>
