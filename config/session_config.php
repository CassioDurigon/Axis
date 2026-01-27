<?php
// session_config.php

// Define a duração para 7 dias
$dias = 7;
$segundos = $dias * 24 * 60 * 60;

// 1. DEFINE UM CAMINHO PRIVADO PARA AS SESSÕES
// Isso evita que o "lixeiro" padrão do servidor apague sua sessão a cada 24min.
$sessPath = dirname(__DIR__) . '/sessions';
if (!is_dir($sessPath)) {
    mkdir($sessPath, 0777, true);
}
session_save_path($sessPath);

// 2. Configurações do Garbage Collector (Limpeza)
ini_set('session.gc_probability', 1);
ini_set('session.gc_divisor', 100); // 1% de chance de limpar a cada request
ini_set('session.gc_maxlifetime', $segundos);

// 3. Configura o Cookie
session_set_cookie_params([
    'lifetime' => $segundos,
    'path' => '/',
    'domain' => '',
    'secure' => false, // Mude para true se usar HTTPS
    'httponly' => true,
    'samesite' => 'Lax'
]);

session_start();

// Renovação automática: Se a sessão for antiga (> 1 dia), regenera o ID para segurança
if (isset($_SESSION['CREATED'])) {
    if (time() - $_SESSION['CREATED'] > 86400) { // 1 dia
        session_regenerate_id(true);
        $_SESSION['CREATED'] = time();
    }
} else {
    $_SESSION['CREATED'] = time();
}
?>