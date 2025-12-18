<?php
// Define a duração para 7 dias (em segundos)
$dias = 7;
$segundos = $dias * 24 * 60 * 60;

// 1. Configura o tempo de vida do Cookie no navegador
// Isso faz o login persistir mesmo se fechar o navegador
session_set_cookie_params([
    'lifetime' => $segundos,
    'path' => '/',
    'domain' => '', // Automático
    'secure' => false, // Mude para true se implementar HTTPS/SSL no futuro
    'httponly' => true, // Segurança contra XSS
    'samesite' => 'Lax'
]);

// 2. Tenta aumentar o tempo de vida da sessão no servidor
ini_set('session.gc_maxlifetime', $segundos);

// 3. Inicia a sessão
session_start();
?>