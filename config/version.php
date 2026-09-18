<?php

define('AXIS_VERSION', '5.1.0');

$releaseNotes = [
    "Exclusão de conta pelo perfil, com confirmação antes de remover seus dados e participações;",
    "Endereço do site ajustado;",
    "Ajustado para funcionar em dispositivos móveis;",
    "Correções técnicas de segurança;",
    "Login com Google disponibilizado para qualquer usuário;",
    "Página de política de privacidade atualizada;",
    "Correção na exibição da agenda quando não há eventos no dia;",
    "Mensagens de erro sem exposição de informações internas do sistema."
];

define('AXIS_NOTES', json_encode($releaseNotes));
?>
