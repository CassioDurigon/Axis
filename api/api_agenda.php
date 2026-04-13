<?php
// api/api_agenda.php - Versão Corrigida Final
ini_set('display_errors', 0);
header('Content-Type: application/json');
set_time_limit(45);

date_default_timezone_set('America/Sao_Paulo');

require '../config/db_connect.php';
require '../config/session_config.php';
if (file_exists('../config/config_google.php')) {
    include_once '../config/config_google.php';
}

if (!isset($_SESSION['user_id'])) {
    http_response_code(401);
    echo json_encode(['error' => 'SessaoExpirada']);
    exit;
}

$userId = $_SESSION['user_id'];
$eventosCombinados = [];

// ==========================================
// 1. DEFINIÇÃO DE DATAS
// ==========================================
try {
    $startStr = $_GET['start'] ?? 'today midnight';
    $endStr = $_GET['end'] ?? 'tomorrow midnight';
    $startDateTime = new DateTime($startStr);
    $endDateTime = new DateTime($endStr);
} catch (Exception $e) {
    $startDateTime = new DateTime('today midnight');
    $endDateTime = new DateTime('tomorrow midnight');
}

// ==========================================
// 2. BUSCA TAREFAS LOCAIS (AXIS)
// ==========================================
try {
    $sqlAxis = "
        SELECT t.id, t.titulo, t.data_prazo, t.status,
               COALESCE(tp.prioridade_pessoal, t.prioridade) as prioridade_efetiva
        FROM tarefas t
        LEFT JOIN tarefa_participantes tp ON t.id = tp.tarefa_id AND tp.usuario_id = ?
        WHERE (t.usuario_id = ? OR tp.usuario_id IS NOT NULL)
        AND t.data_prazo BETWEEN ? AND ?
        AND t.status != 'Concluída'
    ";

    $stmt = $pdo->prepare($sqlAxis);
    $stmt->execute([
        $userId,
        $userId,
        $startDateTime->format('Y-m-d H:i:s'),
        $endDateTime->format('Y-m-d H:i:s')
    ]);

    $tarefasLocais = $stmt->fetchAll(PDO::FETCH_ASSOC);

    foreach ($tarefasLocais as $t) {
        $dt = new DateTime($t['data_prazo']);
        $inicio = $dt->getTimestamp();

        // Simula duração de 1h para tarefas
        $dtFim = clone $dt;
        $dtFim->modify('+1 hour');
        $fim = $dtFim->getTimestamp();

        // Cores baseadas na Prioridade
        $prio = (int) $t['prioridade_efetiva'];
        $cor = '#4f46e5';
        if ($prio === 1)
            $cor = '#ef4444';
        if ($prio === 2)
            $cor = '#f59e0b';

        // Cálculo de Minutos Restantes (Local)
        $agoraTs = time();
        $minutosRestantes = floor(($inicio - $agoraTs) / 60);

        // Estado
        if ($agoraTs > $fim) {
            $estado = 'encerrado';
        } else if ($agoraTs >= $inicio && $agoraTs <= $fim) {
            $estado = 'ocorrendo';
        } else {
            $estado = 'futuro';
        }

        $eventosCombinados[] = [
            'id' => 'local_' . $t['id'], // ID único para não conflitar
            'titulo' => $t['titulo'],
            'inicio' => $dt->format('H:i'),
            'fim' => $dtFim->format('H:i'),
            'timestamp' => $inicio,
            'data_iso' => $dt->format('Y-m-d'),
            'is_all_day' => false,
            'minutos_restantes' => (int) $minutosRestantes,
            'estado' => $estado,
            'link' => '#',
            'origem' => 'Tarefas',
            'cor' => $cor
        ];
    }
} catch (Exception $e) {
}

// ==========================================
// 3. BUSCA GOOGLE CALENDAR
// ==========================================
$stmtToken = $pdo->prepare("SELECT google_access_token, google_refresh_token, token_expires_in FROM usuarios WHERE id = ?");
$stmtToken->execute([$userId]);
$tokens = $stmtToken->fetch(PDO::FETCH_ASSOC);

if ($tokens && !empty($tokens['google_access_token']) && defined('GOOGLE_CLIENT_ID')) {
    $accessToken = $tokens['google_access_token'];

    // Refresh Token
    if (strtotime($tokens['token_expires_in']) < time() + 60) {
        if (!empty($tokens['google_refresh_token'])) {
            $ch = curl_init('https://oauth2.googleapis.com/token');
            curl_setopt($ch, CURLOPT_POST, 1);
            curl_setopt($ch, CURLOPT_POSTFIELDS, http_build_query([
                'client_id' => GOOGLE_CLIENT_ID,
                'client_secret' => GOOGLE_CLIENT_SECRET,
                'refresh_token' => $tokens['google_refresh_token'],
                'grant_type' => 'refresh_token'
            ]));
            curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
            $response = json_decode(curl_exec($ch), true);
            curl_close($ch);

            if (isset($response['access_token'])) {
                $accessToken = $response['access_token'];
                $newExpiry = date('Y-m-d H:i:s', time() + $response['expires_in']);
                $pdo->prepare("UPDATE usuarios SET google_access_token = ?, token_expires_in = ? WHERE id = ?")
                    ->execute([$accessToken, $newExpiry, $userId]);
            }
        }
    }

    // Busca Lista de Calendários
    $chList = curl_init('https://www.googleapis.com/calendar/v3/users/me/calendarList?minAccessRole=reader');
    curl_setopt($chList, CURLOPT_HTTPHEADER, ['Authorization: Bearer ' . $accessToken]);
    curl_setopt($chList, CURLOPT_RETURNTRANSFER, true);
    $respList = curl_exec($chList);
    $httpCode = curl_getinfo($chList, CURLINFO_HTTP_CODE);
    curl_close($chList);

    $calendars = [];
if ($httpCode === 401) {
        $_SESSION = array();
        session_destroy();
        http_response_code(401);
        echo json_encode(['error' => 'TokenExpired']);
        exit;
    }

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
        $calendars[] = ['id' => 'primary', 'color' => '#4f46e5', 'summary' => 'Google'];
    }

    // Busca Eventos
    $mh = curl_multi_init();
    $curlHandles = [];
    $timeMin = $startDateTime->format('c');
    $timeMax = $endDateTime->format('c');

    foreach ($calendars as $cal) {
        $url = "https://www.googleapis.com/calendar/v3/calendars/" . urlencode($cal['id']) . "/events?" . http_build_query([
            'timeMin' => $timeMin,
            'timeMax' => $timeMax,
            'singleEvents' => 'true',
            'orderBy' => 'startTime'
        ]);

        $ch = curl_init($url);
        curl_setopt($ch, CURLOPT_HTTPHEADER, ['Authorization: Bearer ' . $accessToken]);
        curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
        curl_multi_add_handle($mh, $ch);
        $curlHandles[] = ['handle' => $ch, 'meta' => $cal];
    }

    $active = null;
    do {
        $mrc = curl_multi_exec($mh, $active);
    } while ($active > 0);

    foreach ($curlHandles as $item) {
        $ch = $item['handle'];
        $calMeta = $item['meta'];
        if (curl_getinfo($ch, CURLINFO_HTTP_CODE) === 200) {
            $data = json_decode(curl_multi_getcontent($ch), true);
            if (isset($data['items']) && is_array($data['items'])) {
                foreach ($data['items'] as $event) {
                    if (isset($event['status']) && $event['status'] === 'cancelled')
                        continue;

                    $isAllDay = !isset($event['start']['dateTime']);
                    $agoraTs = time();

                    if ($isAllDay) {
                        $inicio = strtotime($event['start']['date']);
                        $fim = strtotime($event['end']['date']) - 1;
                        $horaFormatada = 'Dia todo';
                        $horaFimFormatada = '';
                        // Para dia todo, consideramos 'agora' apenas se for o dia exato
                        $minutosRestantes = floor(($inicio - $agoraTs) / 60);
                    } else {
                        $dtInicio = new DateTime($event['start']['dateTime']);
                        $dtFim = isset($event['end']['dateTime']) ? new DateTime($event['end']['dateTime']) : clone $dtInicio;
                        if (!isset($event['end']['dateTime']))
                            $dtFim->modify('+1 hour');

                        $inicio = $dtInicio->getTimestamp();
                        $fim = $dtFim->getTimestamp();
                        $horaFormatada = $dtInicio->format('H:i');
                        $horaFimFormatada = $dtFim->format('H:i');

                        // CÁLCULO DE MINUTOS REAIS DO GOOGLE
                        $minutosRestantes = floor(($inicio - $agoraTs) / 60);
                    }

                    // Define estado
                    if ($agoraTs > $fim) {
                        $estado = 'encerrado';
                    } else if ($agoraTs >= $inicio && $agoraTs <= $fim) {
                        $estado = 'ocorrendo';
                    } else {
                        $estado = 'futuro';
                    }

                    $eventosCombinados[] = [
                        'id' => $event['id'],
                        'titulo' => $event['summary'] ?? '(Sem título)',
                        'inicio' => $horaFormatada,
                        'fim' => $horaFimFormatada,
                        'timestamp' => $inicio,
                        'data_iso' => date('Y-m-d', $inicio),
                        'is_all_day' => $isAllDay,

                        // CORREÇÃO APLICADA AQUI: Envia o cálculo real
                        'minutos_restantes' => (int) $minutosRestantes,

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
}

// ==========================================
// 4. ORDENAÇÃO E SAÍDA
// ==========================================
usort($eventosCombinados, function ($a, $b) {
    return $a['timestamp'] <=> $b['timestamp'];
});

echo json_encode($eventosCombinados);
?>