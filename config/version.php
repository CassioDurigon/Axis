<?php

define('AXIS_VERSION', '5.0');

$releaseNotes = [
    "Mais proteção contra conteúdo malicioso em nomes, tarefas, participantes, agenda, links e cores;",
    "Exclusão de conta pelo perfil, com confirmação antes de remover seus dados e participações;",
    "Endereço do site ajustado;",
    "Melhorias para que o navegador carregue as versões atualizadas das telas;",
    "Login com Google disponibilizado para mais pessoas;",
    "Página de política de privacidade atualizada;",
    "Correção na exibição da agenda quando não há eventos no dia;",
    "Login com Google mais protegido, com confirmação do e-mail e bloqueio de tentativas de acesso inválidas ou repetidas;",
    "Compartilhamento de tarefas restrito a pessoas da mesma organização, respeitando as permissões de cada participante;",
    "Mais proteção para impedir alterações em tarefas, etiquetas, lembretes e registros de tempo sem permissão;",
    "O tempo de cada pessoa permanece separado, e mudar a prioridade não apaga o tempo já registrado;",
    "Proteção contra alterações na sua conta provocadas por outros sites;",
    "Acesso encerrado após 24 horas sem uso ou sete dias desde o login, exigindo uma nova entrada;",
    "Limites para envios excessivos e proteção contra registros de tempo inválidos;",
    "Se houver uma falha ao salvar um conjunto de alterações, ele é desfeito para evitar dados incompletos;",
    "Mensagens de erro sem exposição de informações internas do sistema."
];

define('AXIS_NOTES', json_encode($releaseNotes));
?>
