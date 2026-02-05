<?php
// api_agenda.php - Correção de Fuso e Cálculo de Tempo
ini_set('display_errors', 0);
header('Content-Type: application/json');
set_time_limit(45);

// [IMPORTANTE] Define Fuso Horário Brasil
date_default_timezone_set('America/Sao_Paulo');

require '../config/db_connect.php';
require '../config/session_config.php';
require '../config/config_google.php';

if (!isset($_SESSION['user_id'])) {
    echo json_encode([]);
    exit;
}

$userId = $_SESSION['user_id'];

// 1. Pega Tokens
$stmt = $pdo->prepare("SELECT google_access_token, google_refresh_token, token_expires_in FROM usuarios WHERE id = ?");
$stmt->execute([$userId]);
$tokens = $stmt->fetch(PDO::FETCH_ASSOC);

if (!$tokens || !$tokens['google_access_token']) {
    echo json_encode(['error' => 'no_token']);
    exit;
}

$accessToken = $tokens['google_access_token'];

// 2. Renova Token se precisar
if (strtotime($tokens['token_expires_in']) < time() + 60) {
    if (!$tokens['google_refresh_token']) {
        echo json_encode(['error' => 'token_expired']);
        exit;
    }

    $ch = curl_init('https://oauth2.googleapis.com/token');
    curl_setopt($ch, CURLOPT_POST, 1);
    curl_setopt($ch, CURLOPT_POSTFIELDS, http_build_query([
        'client_id' => GOOGLE_CLIENT_ID,
        'client_secret' => GOOGLE_CLIENT_SECRET,
        'refresh_token' => $tokens['google_refresh_token'],
        'grant_type' => 'refresh_token'
    ]));
    curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
    curl_setopt($ch, CURLOPT_SSL_VERIFYPEER, false);
    curl_setopt($ch, CURLOPT_SSL_VERIFYHOST, false);

    $response = json_decode(curl_exec($ch), true);
    curl_close($ch);

    if (isset($response['access_token'])) {
        $accessToken = $response['access_token'];
        $newExpiry = date('Y-m-d H:i:s', time() + $response['expires_in']);
        $pdo->prepare("UPDATE usuarios SET google_access_token = ?, token_expires_in = ? WHERE id = ?")
            ->execute([$accessToken, $newExpiry, $userId]);
    } else {
        echo json_encode(['error' => 'refresh_failed']);
        exit;
    }
}

// 3. Busca LISTA de Calendários
$chList = curl_init('https://www.googleapis.com/calendar/v3/users/me/calendarList?minAccessRole=reader');
curl_setopt($chList, CURLOPT_HTTPHEADER, ['Authorization: Bearer ' . $accessToken]);
curl_setopt($chList, CURLOPT_RETURNTRANSFER, true);
curl_setopt($chList, CURLOPT_SSL_VERIFYPEER, false);
curl_setopt($chList, CURLOPT_SSL_VERIFYHOST, false);

$respList = curl_exec($chList);
$httpCode = curl_getinfo($chList, CURLINFO_HTTP_CODE);
curl_close($chList);

$calendars = [];
if ($httpCode === 200) {
    $calendarsData = json_decode($respList, true);
    if (isset($calendarsData['items'])) {
        foreach ($calendarsData['items'] as $cal) {
            if (!empty($cal['selected']) || !empty($cal['primary'])) {
                $calendars[] = [
                    'id' => $cal['id'],
                    'color' => $cal['backgroundColor'] ?? '#4f46e5',
                    'summary' => $cal['summary']
                ];
            }
        }
    }
}

if (empty($calendars)) {
    $calendars[] = ['id' => 'primary', 'color' => '#4f46e5', 'summary' => 'Principal'];
}

// 4. Busca Eventos
$mh = curl_multi_init();
$curlHandles = [];
$eventosCombinados = [];

// Janela de Tempo (Recebe do JS ou Padrão)
try {
    if (isset($_GET['start']) && isset($_GET['end'])) {
        $startDateTime = new DateTime($_GET['start']);
        $endDateTime = new DateTime($_GET['end']);
    } else {
        $startDateTime = new DateTime('today midnight');
        $endDateTime = new DateTime('tomorrow midnight');
    }
} catch (Exception $e) {
    $startDateTime = new DateTime('today midnight');
    $endDateTime = new DateTime('tomorrow midnight');
}

$timeMin = $startDateTime->format('c');
$timeMax = $endDateTime->format('c');

foreach ($calendars as $cal) {
    $calId = urlencode($cal['id']);
    $url = "https://www.googleapis.com/calendar/v3/calendars/$calId/events?" . http_build_query([
        'timeMin' => $timeMin,
        'timeMax' => $timeMax,
        'singleEvents' => 'true',
        'orderBy' => 'startTime'
    ]);

    $ch = curl_init($url);
    curl_setopt($ch, CURLOPT_HTTPHEADER, ['Authorization: Bearer ' . $accessToken]);
    curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
    curl_setopt($ch, CURLOPT_TIMEOUT, 15);
    curl_setopt($ch, CURLOPT_SSL_VERIFYPEER, false);
    curl_setopt($ch, CURLOPT_SSL_VERIFYHOST, false);

    curl_multi_add_handle($mh, $ch);
    $curlHandles[] = ['handle' => $ch, 'meta' => $cal];
}

$active = null;
do {
    $mrc = curl_multi_exec($mh, $active);
    if ($active)
        curl_multi_select($mh);
} while ($active && $mrc == CURLM_OK);

foreach ($curlHandles as $item) {
    $ch = $item['handle'];
    $calMeta = $item['meta'];
    $response = curl_multi_getcontent($ch);

    if (curl_getinfo($ch, CURLINFO_HTTP_CODE) === 200) {
        $data = json_decode($response, true);
        if (isset($data['items']) && is_array($data['items'])) {
            foreach ($data['items'] as $event) {
                if (isset($event['status']) && $event['status'] === 'cancelled')
                    continue;

                // [LÓGICA CORRIGIDA]
                // 1. Identifica se é Dia Todo
                $isAllDay = !isset($event['start']['dateTime']);

                $dtAgora = new DateTime(); // Agora (Servidor BR)
                $horaFimFormatada = null; // Inicializa variável de fim

                if ($isAllDay) {
                    $inicio = strtotime($event['start']['date']);
                    $horaFormatada = 'Dia todo';
                    $fim = strtotime($event['end']['date']) - 1; // Google exclusive date
                    $minutosRestantes = 0; // Irrelevante para dia todo
                } else {
                    // Evento com Hora Marcada
                    $dtInicio = new DateTime($event['start']['dateTime']);
                    $dtFim = isset($event['end']['dateTime']) ? new DateTime($event['end']['dateTime']) : clone $dtInicio;
                    if (!isset($event['end']['dateTime']))
                        $dtFim->modify('+1 hour');

                    $inicio = $dtInicio->getTimestamp();
                    $fim = $dtFim->getTimestamp();
                    $horaFormatada = $dtInicio->format('H:i');
                    $horaFimFormatada = $dtFim->format('H:i'); // [FIX] Formata hora fim

                    // Cálculo Exato de Minutos
                    $segundosDiff = $dtInicio->getTimestamp() - $dtAgora->getTimestamp();
                    $minutosRestantes = (int) floor($segundosDiff / 60);
                }

                $agoraTs = $dtAgora->getTimestamp();

                // Lógica de Estado
                $estado = 'futuro';
                if ($agoraTs > $fim) {
                    $estado = 'encerrado';
                } elseif ($agoraTs >= $inicio && $agoraTs <= $fim) {
                    $estado = 'ocorrendo';
                }

                $eventosCombinados[] = [
                    'id' => $event['id'],
                    'titulo' => $event['summary'] ?? '(Sem título)',
                    'inicio' => $horaFormatada,
                    'fim' => $horaFimFormatada, // [FIX] Retorna hora fim
                    'timestamp' => $inicio,
                    'data_iso' => date('Y-m-d', $inicio), // Para filtrar "Hoje"
                    'is_all_day' => $isAllDay,
                    'minutos_restantes' => $minutosRestantes, // Agora é INT garantido
                    'estado' => $estado,
                    'link' => $event['htmlLink'] ?? '#',
                    'origem' => $calMeta['summary'],
                    'cor' => $calMeta['color']
                ];
            }
        }
    }
    curl_multi_remove_handle($mh, $ch);
    curl_close($ch);
}
curl_multi_close($mh);

usort($eventosCombinados, function ($a, $b) {
    return $a['timestamp'] <=> $b['timestamp'];
});

echo json_encode($eventosCombinados);
?>