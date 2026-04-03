<?php
// Defina a versão atual
define('AXIS_VERSION', '4.0.2');

$releaseNotes = [
    "Refatorado o sincronismo para salvar alterações de forma imediata (sem filas offline/localStorage)",
    "Implementado retry automático de sincronização com fila de retentativa em caso de falhas de rede",
    "Removido polling global abusivo de tarefas (redução de carga em banda e banco)",
    "Persistência de filtros de status no localStorage com restauração visual correta no reload",
    "Aprimorado o timer: play/pause confiável, status automático 'Em andamento' e pausa forçada ao concluir",
    "Bloqueio e validação de prioridade mínima (>= 1) com feedback visual de erro",
    "Tratamento de sessão expirada/token Google na Agenda com retorno 401 e redirecionamento no frontend",
    "Tela Sobre protegida para feedback apenas com usuário autenticado",
    "Dark Mode expandido para todas as views principais e secundárias (Index, Perfil, Sobre, Política, Onboarding)",
    "Dark Mode reforçado em modal de tarefas, dropdowns, filtros, badges, agenda e componentes de formulário",
    "Reorganizado Header: ações de tema e Sobre movidas para menu de perfil",
    "Toggle de tema com ícones Font Awesome dinâmicos (sol/lua) e persistência da preferência",
    "Correções de UI/UX: botão de timer circular com centro óptico do play, contraste e legibilidade em agenda/perfil"
];

define('AXIS_NOTES', json_encode($releaseNotes));
?>
