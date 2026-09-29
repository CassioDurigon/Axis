<?php
/** Shared request policy. Never log request bodies, credentials or exception arguments. */
class AxisRequestError extends RuntimeException {
    public function __construct(public int $httpStatus, public string $errorCode) { parent::__construct($errorCode); }
}
function axisFail(int $status, string $code): never { throw new AxisRequestError($status, $code); }
function axisError(Throwable $error, ?string $publicCode = null): never {
    global $pdo;
    if ($pdo instanceof PDO && $pdo->inTransaction()) $pdo->rollBack();
    $status = $error instanceof AxisRequestError ? $error->httpStatus : 500;
    $code = $error instanceof AxisRequestError ? $error->errorCode : ($publicCode ?? 'INTERNAL_ERROR');
    $id = bin2hex(random_bytes(8));
    if ($status >= 500) axisLogError($error, $id);
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    $statusMessages = [
        'INVALID_STATUS_COLOR'=>'Selecione uma das cores disponíveis para o status.',
        'STATUS_IN_USE'=>'Este status está em uso por tarefas e não pode ser excluído.',
        'STATUS_OPEN_REQUIRED'=>'Mantenha pelo menos um status aberto.',
        'DUPLICATE_STATUS_NAME'=>'Use nomes diferentes para cada status.',
        'INVALID_STATUS_NAME'=>'Informe um nome de status válido, sem caracteres de controle.',
        'INVALID_TASK_STATUS'=>'Este status não está disponível para a tarefa. Recarregue a página.',
        'INVALID_STATUS_ID'=>'Status inválido ou pertencente a outro usuário.'
    ];
    $message = $status >= 500 ? 'Não foi possível concluir a operação. Tente novamente.' : ($statusMessages[$code] ?? 'Requisição inválida ou não permitida.');
    exit(json_encode(['status'=>'error', 'code'=>$code, 'error'=>$message, 'message'=>$message, 'request_id'=>$id]));
}
function axisLogError(Throwable $error, ?string $id = null): void {
    error_log(json_encode(['axis_error'=>$id ?? bin2hex(random_bytes(8)), 'type'=>get_class($error),
        'code'=>(string)$error->getCode(), 'file'=>basename($error->getFile()), 'line'=>$error->getLine()]));
}
ini_set('display_errors', '0');
ini_set('zend.exception_ignore_args', '1');
if (PHP_SAPI !== 'cli') set_exception_handler('axisError');

function axisCsrfToken(): string {
    // Reuse the account-deletion token for every authenticated mutation.
    if (empty($_SESSION['excluir_conta_csrf'])) $_SESSION['excluir_conta_csrf'] = bin2hex(random_bytes(32));
    return $_SESSION['excluir_conta_csrf'];
}
function axisGuard(array $methods, bool $form = false): void {
    if (!isset($_SESSION['user_id'])) axisFail(401, 'UNAUTHORIZED');
    $method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
    header('Cache-Control: no-store');
    if (!in_array($method, $methods, true)) {
        header('Allow: '.implode(', ', $methods));
        axisFail(405, 'METHOD_NOT_ALLOWED');
    }
    if (in_array($method, ['GET','HEAD'], true)) return;
    if ((int)($_SERVER['CONTENT_LENGTH'] ?? 0) > 1048576) axisFail(413, 'PAYLOAD_TOO_LARGE');
    $type = strtolower(trim(explode(';', $_SERVER['CONTENT_TYPE'] ?? '')[0]));
    if ($type !== ($form ? 'application/x-www-form-urlencoded' : 'application/json')) axisFail(415, 'UNSUPPORTED_MEDIA_TYPE');
    $token = $_SERVER['HTTP_X_CSRF_TOKEN'] ?? ($form ? ($_POST['csrf_token'] ?? '') : '');
    if (!is_string($token) || empty($_SESSION['excluir_conta_csrf']) || !hash_equals($_SESSION['excluir_conta_csrf'], $token)) axisFail(403, 'CSRF_INVALID');
    if (isset($_SERVER['HTTP_ORIGIN'])) {
        $expected = getenv('APP_ORIGIN') ?: ((!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off' ? 'https' : 'http').'://'.($_SERVER['HTTP_HOST'] ?? ''));
        $origin = $_SERVER['HTTP_ORIGIN'];
        if (!preg_match('~\Ahttps?://[a-z0-9.\[\]:-]+\z~iD', $origin) || strtolower($origin) !== strtolower(rtrim($expected, '/'))) axisFail(403, 'ORIGIN_INVALID');
    } elseif (($_SERVER['HTTP_SEC_FETCH_SITE'] ?? '') === 'cross-site') axisFail(403, 'ORIGIN_INVALID');
}
function axisJson(): array {
    $raw = file_get_contents('php://input', false, null, 0, 1048577);
    if ($raw === false || strlen($raw) > 1048576) axisFail(413, 'PAYLOAD_TOO_LARGE');
    try { $value = json_decode($raw, true, 32, JSON_THROW_ON_ERROR); }
    catch (JsonException $e) { axisFail(400, 'INVALID_JSON'); }
    if (!is_array($value) || !str_starts_with(ltrim($raw), '{')) axisFail(400, 'INVALID_PAYLOAD');
    return $value;
}
function axisList($value, int $max): array {
    if (!is_array($value) || !array_is_list($value) || count($value) > $max) axisFail(422, 'INVALID_LIST');
    return $value;
}
function axisString($value, int $max, bool $empty = true): string {
    if (!is_string($value) || !preg_match('//u', $value) || preg_match_all('/./us', $value) > $max || (!$empty && trim($value) === '')) axisFail(422, 'INVALID_STRING');
    return $value;
}
function axisInt($value, int $min = 1, int $max = 2147483647): int {
    if ((!is_int($value) && !(is_string($value) && preg_match('/\A(?:0|[1-9][0-9]*)\z/D', $value))) || filter_var($value, FILTER_VALIDATE_INT) === false || (int)$value < $min || (int)$value > $max) axisFail(422, 'INVALID_NUMBER');
    return (int)$value;
}
function axisDate($value): ?string {
    if ($value === null || $value === '') return null;
    axisString($value, 19);
    $value = str_replace('T', ' ', $value);
    $format = strlen($value) === 10 ? 'Y-m-d' : (strlen($value) === 16 ? 'Y-m-d H:i' : 'Y-m-d H:i:s');
    $date = DateTimeImmutable::createFromFormat('!'.$format, $value);
    if (!$date || $date->format($format) !== $value) axisFail(422, 'INVALID_DATE');
    return $value;
}
function axisActor(array $data, int $uid): void {
    foreach (['usuario_id','user_id'] as $key) if (array_key_exists($key, $data) && axisInt($data[$key]) !== $uid) axisFail(403, 'FORGED_USER');
}
function axisTaskAccess(PDO $pdo, $id, int $uid): array {
    $id = axisInt($id);
    $stmt = $pdo->prepare('SELECT t.usuario_id AS dono_id, tp.permissao FROM tarefas t LEFT JOIN tarefa_participantes tp ON tp.tarefa_id=t.id AND tp.usuario_id=? WHERE t.id=? FOR UPDATE');
    $stmt->execute([$uid, $id]);
    $row = $stmt->fetch();
    if (!$row || ((int)$row['dono_id'] !== $uid && $row['permissao'] === null)) axisFail(403, 'TASK_FORBIDDEN');
    return $row;
}
function axisOwned(PDO $pdo, string $table, $id, int $uid): void {
    if (!in_array($table, ['tags','lembretes'], true)) throw new LogicException('Invalid table');
    $stmt = $pdo->prepare("SELECT id FROM $table WHERE id=? AND usuario_id=? FOR UPDATE");
    $stmt->execute([axisInt($id), $uid]);
    if (!$stmt->fetchColumn()) axisFail(403, 'RESOURCE_FORBIDDEN');
}
function axisReminder(array $row): void {
    axisString($row['titulo'] ?? null, 255, false);
    if (!in_array($row['tipo'] ?? null, ['minutos','horas','dias'], true)) axisFail(422, 'INVALID_FREQUENCY');
    axisInt($row['valor'] ?? null, 1, ['minutos'=>525600,'horas'=>8760,'dias'=>365][$row['tipo']]);
}
