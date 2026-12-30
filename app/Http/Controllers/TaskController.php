<?php

namespace App\Http\Controllers;

use App\Domain\Input;
use App\Domain\Participants;
use App\Domain\TaskOrder;
use App\Http\ApiException;
use App\Services\Calendar;
use App\Services\Dashboard;
use App\Services\TaskList;
use App\Services\TaskSync;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\View\View;

final class TaskController
{
    public function index(Request $request, TaskList $list): View
    {
        $user = $request->user();
        $data = $list->forUser($user->id);
        foreach ($data['tarefas'] as &$task) {
            $task['prioridade'] = $task['prioridade_exibicao'];
            $task['minha_permissao'] = $task['sou_dono'] ? 'dono' : ($task['minha_permissao'] ?: 'leitor');
        }

        return view('index', [
            'userNome' => $user->nome,
            'userFoto' => Input::httpUrl($user->foto_url),
            'userInicial' => mb_strtoupper(mb_substr($user->nome, 0, 1)),
            'tarefasDoBanco' => $data['tarefas'],
            'redmine' => $data['redmine'],
            'statusesIniciais' => $data['statuses'],
            'tagsIniciais' => $data['user_tags'],
            'tourPending' => (bool) $request->session()->get('axis_tour_pending'),
            'userId' => (int) $user->id,
        ]);
    }

    public function tasks(Request $request, TaskList $list): JsonResponse
    {
        $response = response()->json($list->forUser($request->user()->id));
        $response->setPrivate()->setEtag(hash('sha256', $response->getContent()));
        $response->isNotModified($request);

        return $response;
    }

    public function sync(Request $request, TaskSync $sync): JsonResponse
    {
        return response()->json($sync->apply(
            $request->user()->id,
            $request->json()->all(),
            $request->header('Idempotency-Key'),
        ));
    }

    public function reorder(Request $request): JsonResponse
    {
        $priorities = TaskOrder::reorderTasks(DB::connection()->getPdo(), $request->user()->id, $request->json('ids'));

        return response()->json(['status' => 'success', 'prioridades' => $priorities]);
    }

    public function collaborators(Request $request): JsonResponse
    {
        $term = $request->query('q', '');
        if (! is_string($term)) {
            throw new ApiException(400, 'INVALID_QUERY');
        }
        if (strlen($term) > 150) {
            throw new ApiException(422, 'QUERY_TOO_LONG');
        }
        $domain = Participants::organizacao($request->user()->dominio_org);
        if (! $domain || strlen($term) < 2) {
            return response()->json([]);
        }

        $people = DB::table('usuarios')
            ->whereRaw('LOWER(TRIM(dominio_org)) = ?', [$domain])
            ->where('id', '<>', $request->user()->id)
            ->where(fn ($query) => $query->where('nome', 'like', "%$term%")->orWhere('email', 'like', "%$term%"))
            ->limit(5)->get(['id', 'nome', 'email', 'foto_url']);

        return response()->json($people);
    }

    public function dashboard(Request $request, Dashboard $dashboard): JsonResponse
    {
        return response()->json($dashboard->stats($request->user()->id));
    }

    public function agenda(Request $request, Calendar $calendar): JsonResponse
    {
        return response()->json($calendar->events($request->user()->id, $request->query()));
    }

    public function version(): JsonResponse
    {
        return response()->json(['version' => AXIS_VERSION, 'notes' => json_decode(AXIS_NOTES)], 200, ['Cache-Control' => 'no-store']);
    }
}
