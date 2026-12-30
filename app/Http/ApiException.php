<?php

namespace App\Http;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use RuntimeException;
use Symfony\Component\HttpKernel\Exception\HttpExceptionInterface;
use Throwable;

final class ApiException extends RuntimeException
{
    public function __construct(
        public readonly int $status,
        string $code,
        public readonly array $headers = [],
    ) {
        parent::__construct($code);
    }

    public static function response(Throwable $error, Request $request): JsonResponse
    {
        $status = 500;
        $headers = [];
        if ($error instanceof self) {
            $status = $error->status;
            $headers = $error->headers;
        } elseif ($error instanceof HttpExceptionInterface) {
            $status = $error->getStatusCode();
            $headers = $error->getHeaders();
        }
        $code = $error instanceof self ? $error->getMessage() : match ($status) {
            404 => 'NOT_FOUND',
            405 => 'METHOD_NOT_ALLOWED',
            413 => 'PAYLOAD_TOO_LARGE',
            503 => 'SERVICE_UNAVAILABLE',
            default => $request->is('core/sync.php') ? 'SYNC_FAILED' : 'INTERNAL_ERROR',
        };
        $id = bin2hex(random_bytes(8));
        if ($status >= 500) {
            error_log(json_encode(['axis_error' => $id, 'type' => $error::class, 'code' => $error->getCode(),
                'file' => basename($error->getFile()), 'line' => $error->getLine()]));
        }
        $message = match ($code) {
            'TASK_CHANGED' => 'A tarefa ou o cronômetro mudou em outra tela. Confira os dados antes de salvar novamente.',
            'REDMINE_KEY' => 'Chave recusada pelo Redmine. Confira a chave no perfil.',
            'REDMINE_DISABLED' => 'Ative a integração com o Redmine no perfil.',
            'REDMINE_ACCOUNT' => 'Desvincule seus chamados antes de trocar de conta ou servidor.',
            'REDMINE_ACCESS' => 'Chamado ou projeto inexistente ou sem permissão de acesso.',
            'REDMINE_ACTIVITIES' => 'O projeto não retornou atividades disponíveis para lançamento.',
            'REDMINE_UNAVAILABLE' => 'Não foi possível consultar o Redmine. Tente novamente.',
            'REDMINE_PENDING' => 'Resolva os lançamentos pendentes antes de alterar o vínculo.',
            'REDMINE_CHANGED' => 'O cronômetro ou vínculo mudou. Atualize a tarefa e revise o saldo.',
            'REDMINE_REJECTED' => 'O Redmine recusou o lançamento. Confira a atividade, a data e as horas.',
            'REDMINE_MISMATCH' => 'Esse lançamento já foi vinculado ou não corresponde ao chamado, à conta, à data, à atividade e às horas.',
            'REDMINE_UNCERTAIN' => 'Envio sem confirmação. Reabra a revisão em 30 segundos para conferir.',
            'FEEDBACK_UNAVAILABLE' => 'O envio de feedback está indisponível nesta instalação.',
            'INVALID_STATUS_COLOR' => 'Selecione uma das cores disponíveis para o status.',
            'STATUS_IN_USE' => 'Este status está em uso por tarefas e não pode ser excluído.',
            'STATUS_OPEN_REQUIRED' => 'Mantenha pelo menos um status aberto.',
            'DUPLICATE_STATUS_NAME' => 'Use nomes diferentes para cada status.',
            'INVALID_STATUS_NAME' => 'Informe um nome de status válido, sem caracteres de controle.',
            'INVALID_TASK_STATUS' => 'Este status não está disponível para a tarefa. Recarregue a página.',
            'INVALID_STATUS_ID' => 'Status inválido ou pertencente a outro usuário.',
            'INVALID_PARTICIPANTS' => 'Participantes ou tarefa inválidos ou não permitidos.',
            'INVALID_URL' => 'Informe um link HTTP ou HTTPS válido.',
            'INVALID_COLOR' => 'Cor inválida. Use #RGB ou #RRGGBB.',
            'CONFIRMATION_REQUIRED' => 'Digite EXCLUIR para confirmar.',
            default => $status >= 500 ? 'Não foi possível concluir a operação. Tente novamente.' : 'Requisição inválida ou não permitida.',
        };

        return response()->json(['status' => 'error', 'code' => $code, 'error' => $message,
            'message' => $message, 'request_id' => $id], $status, ['Cache-Control' => 'no-store'] + $headers);
    }
}
