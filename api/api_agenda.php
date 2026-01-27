<?php
// api_agenda.php - Com verificação de término de evento
ini_set('display_errors', 0);
header('Content-Type: application/json');
set_time_limit(45);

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

// Janela: Hoje 00:00 até Amanhã 00:00
$startOfDay = new DateTime('today midnight');
$endOfDay = new DateTime('tomorrow midnight');

$timeMin = $startOfDay->format('c');
$timeMax = $endOfDay->format('c');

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
    $httpCodeEvent = curl_getinfo($ch, CURLINFO_HTTP_CODE);

    if ($httpCodeEvent === 200) {
        $data = json_decode($response, true);
        if (isset($data['items']) && is_array($data['items'])) {
            foreach ($data['items'] as $event) {
                if (isset($event['status']) && $event['status'] === 'cancelled')
                    continue;

                // Ignora se for dia todo (sem hora definida)
                if (!isset($event['start']['dateTime']))
                    continue;

                $inicio = strtotime($event['start']['dateTime']);
                // Captura o fim para saber se já acabou
                $fim = isset($event['end']['dateTime']) ? strtotime($event['end']['dateTime']) : ($inicio + 3600);

                $horaFormatada = date('H:i', $inicio);
                $agora = time();

                $diffMinutos = ($inicio - $agora) / 60;

                // Lógica de Estado
                $estado = 'futuro';
                if ($agora > $fim) {
                    $estado = 'encerrado';
                } elseif ($agora >= $inicio && $agora <= $fim) {
                    $estado = 'ocorrendo';
                }

                $eventosCombinados[] = [
                    'id' => $event['id'],
                    'titulo' => $event['summary'] ?? '(Sem título)',
                    'inicio' => $horaFormatada,
                    'timestamp' => $inicio,
                    'minutos_restantes' => floor($diffMinutos),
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