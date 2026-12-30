<?php

namespace App\Http\Controllers;

use App\Domain\Input;
use App\Domain\TaskStatus;
use App\Http\ApiException;
use App\Services\DailyReminders;
use App\Services\Feedback;
use App\Services\Profile;
use App\Services\Redmine;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

final class ProfileController
{
    public function show(Request $request, DailyReminders $daily): JsonResponse
    {
        $uid = $request->user()->id;
        $user = DB::table('usuarios')->find($uid, ['nome', 'foto_url', 'alertas_agenda']);
        $hours = DB::table('horarios_trabalho')->where('usuario_id', $uid)
            ->orderBy('dia_semana')->orderBy('horario_inicio')
            ->selectRaw("dia_semana, TIME_FORMAT(horario_inicio, '%H:%i') AS horario_inicio, TIME_FORMAT(horario_fim, '%H:%i') AS horario_fim")->get();

        $reminders = DB::table('lembretes')->where('usuario_id', $uid)->orderByDesc('id')
            ->get(['id', 'titulo', 'frequencia_valor', 'frequencia_tipo', 'ativo', 'ultimo_disparo', 'created_at']);

        return response()->json([
            'nome' => $user->nome,
            'redmine' => Redmine::profile($uid),
            'foto' => $user->foto_url,
            'alertas_agenda' => $user->alertas_agenda ?? '',
            'horarios' => $hours,
            'lembretes' => $reminders,
            'proximo_dia' => $daily->nextDate($reminders, $hours),
            'statuses' => TaskStatus::statuses(DB::connection()->getPdo(), $uid),
            'tags' => DB::table('tags')->where('usuario_id', $uid)->orderBy('nome')->get(['id', 'nome', 'cor']),
        ]);
    }

    public function update(Request $request, Profile $profile): JsonResponse
    {
        $profile->save($request->user()->id, $request->json()->all());

        return response()->json(['status' => 'success']);
    }

    public function destroy(Request $request, Profile $profile): JsonResponse
    {
        if ($request->json('confirmacao') !== 'EXCLUIR') {
            throw new ApiException(400, 'CONFIRMATION_REQUIRED');
        }
        $profile->delete($request->user()->id);
        $request->session()->invalidate();
        $request->session()->regenerateToken();

        return response()->json(['status' => 'success']);
    }

    public function reminders(Request $request): JsonResponse
    {
        return response()->json(DB::table('lembretes')->where('usuario_id', $request->user()->id)->orderByDesc('id')->get());
    }

    public function changeReminder(Request $request, Profile $profile, DailyReminders $daily): JsonResponse
    {
        if ($request->json('action') === 'claim_days') {
            $uid = $request->user()->id;
            Input::actor($request->json()->all(), $uid);

            return response()->json(['status' => 'success'] + $daily->claim($uid));
        }

        $id = $profile->changeReminder($request->user()->id, $request->json()->all());

        return response()->json(['status' => 'success', 'id' => $id]);
    }

    public function feedback(Request $request, Feedback $feedback): JsonResponse
    {
        $feedback->send($request->user()->id, $request->user()->nome, $request->json()->all());

        return response()->json(['status' => 'success']);
    }

    public function tour(Request $request): JsonResponse
    {
        $request->session()->put('axis_tour_pending', false);

        return response()->json(['status' => 'success']);
    }
}
