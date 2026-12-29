<?php

use App\Domain\TaskStatus;
use App\Services\CalendarTransport;
use App\Services\GoogleTokens;
use Illuminate\Contracts\Encryption\DecryptException;
use Illuminate\Foundation\Testing\TestCase;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\RateLimiter;

final class AxisTest extends TestCase
{
    private const TOKEN = 'axis-test-token';

    protected function setUp(): void
    {
        parent::setUp();
        if (! $this->app->environment('testing') || DB::connection()->getDatabaseName() !== 'axis_test'
            || DB::table('usuarios')->exists()) {
            throw new RuntimeException('Use somente axis_test descartável, migrado e sem usuários.');
        }
        config(['axis.feedback_email' => 'admin@axis.test', 'cache.default' => 'array']);
        Http::preventStrayRequests();
        DB::beginTransaction();
        foreach ([1 => 'ana', 2 => 'bruno', 3 => 'carla', 4 => 'admin', 5 => 'externo'] as $id => $name) {
            DB::table('usuarios')->insert([
                'id' => $id, 'nome' => ucfirst($name), 'email' => "$name@axis.test",
                'dominio_org' => $id === 5 ? 'other.test' : 'axis.test',
            ]);
            TaskStatus::seedStatuses(DB::connection()->getPdo(), $id);
        }
        $this->beforeApplicationDestroyed(fn () => DB::rollBack());
    }

    private function login(int $uid = 1): void
    {
        $this->withSession(['user_id' => $uid, 'AUTH_STARTED' => time(), 'LAST_ACTIVITY' => time(), '_token' => self::TOKEN])
            ->withHeader('X-CSRF-Token', self::TOKEN);
    }

    private function task(string $title, array $extra = []): int
    {
        return (int) $this->postJson('/core/sync.php', ['novas' => [$extra + [
            'idTemp' => 123, 'titulo' => $title, 'status' => 'Pendente', 'prioridade' => 1,
        ]]])->assertOk()->assertJsonPath('novos_ids.0.temp', 123)->json('novos_ids.0.real');
    }

    public function test_public_pages_and_guards(): void
    {
        $this->get('/')->assertRedirect('/views/index.php');
        $this->get('/views/index.php')->assertRedirect('/auth/login.php');
        $this->get('/auth/login.php')->assertOk()->assertSee('start_google.php');
        $this->get('/views/politica.php')->assertOk();
        $this->get('/views/sobre.php')->assertOk()->assertSee(AXIS_VERSION);
        $this->get('/api/check_version.php')->assertJsonPath('version', AXIS_VERSION);
        $this->get('/api/get_tarefas.php', ['Origin' => 'https://foreign.test'])
            ->assertUnauthorized()->assertHeaderMissing('Access-Control-Allow-Origin');
        $this->get('/core/sync.php')->assertStatus(405);
        $this->login();
        $this->get('/api/csrf.php')->assertJsonPath('csrf_token', self::TOKEN);
        $this->postJson('/core/sync.php', ['novas' => []], ['Origin' => 'https://foreign.test'])->assertForbidden();
        $this->postJson('/core/sync.php', ['novas' => []], ['X-CSRF-Token' => 'bad'])->assertForbidden();
        $this->post('/api/feedback.php')->assertStatus(415);
        $this->postJson('/core/sync.php', [1])->assertStatus(400);
        $this->postJson('/api/feedback.php', ['mensagem' => str_repeat('a', 1048577)])->assertStatus(413);
        $this->get('/auth/logout.php')->assertRedirect('/views/index.php');
        $this->postJson('/auth/logout.php', ['logout' => true])->assertOk();
        $this->get('/api/csrf.php')->assertUnauthorized();
    }

    public function test_google_login_and_onboarding(): void
    {
        Http::fake([
            'oauth2.googleapis.com/*' => Http::response(['access_token' => 'token-test', 'expires_in' => 3600, 'refresh_token' => 'refresh']),
            'www.googleapis.com/*' => Http::response(['id' => 'google-1', 'email' => 'new@gmail.com', 'verified_email' => true]),
        ]);
        $start = $this->get('/auth/start_google.php')->assertRedirect();
        parse_str(parse_url($start->headers->get('Location'), PHP_URL_QUERY), $query);
        $this->assertSame('http://localhost/auth/auth_google.php', $query['redirect_uri']);
        $callback = '/auth/auth_google.php?code=secret-code&state='.$query['state'];
        $this->get($callback)->assertRedirect('/views/onboarding.php')->assertSessionHas('axis_tour_pending', true);
        $this->get('/views/onboarding.php')->assertOk();
        $row = DB::table('usuarios')->where('google_id', 'google-1')->first();
        $this->assertNull($row->dominio_org);
        $this->assertSame('refresh', GoogleTokens::decrypt($row->google_refresh_token));
        $this->assertSame('token-test', GoogleTokens::decrypt($row->google_access_token));
        $token = $this->get('/api/csrf.php')->json('csrf_token');
        $this->postJson('/api/tour.php', ['done' => true], ['X-CSRF-Token' => $token])->assertOk()->assertSessionHas('axis_tour_pending', false);
        $this->get($callback)->assertStatus(400)->assertDontSee('secret-code');
        Http::assertSentCount(2);
    }

    public function test_google_rejects_unverified_account(): void
    {
        Http::fake([
            'oauth2.googleapis.com/*' => Http::response(['access_token' => 'token-test', 'expires_in' => 3600]),
            'www.googleapis.com/*' => Http::response(['id' => 'google-1', 'email' => 'ana@axis.test', 'verified_email' => false]),
        ]);
        $this->get('/auth/start_google.php');
        $this->get('/auth/auth_google.php?code=test&state='.session('google_oauth_state.value'))->assertStatus(400);
        $this->assertDatabaseMissing('usuarios', ['google_id' => 'google-1']);
    }

    public function test_email_alone_cannot_claim_an_account(): void
    {
        Http::fake([
            'oauth2.googleapis.com/*' => Http::response(['access_token' => 'token-test', 'expires_in' => 3600]),
            'www.googleapis.com/*' => Http::response(['id' => 'google-new', 'email' => 'ana@axis.test', 'verified_email' => true]),
        ]);
        foreach ([null, 'google-existing', 'GOOGLE-NEW'] as $id) {
            DB::table('usuarios')->where('id', 1)->update(['google_id' => $id]);
            $this->get('/auth/start_google.php');
            $this->get('/auth/auth_google.php?code=test&state='.session('google_oauth_state.value'))
                ->assertStatus(400)->assertSessionMissing('user_id');
            $this->assertDatabaseHas('usuarios', ['id' => 1, 'google_id' => $id, 'google_access_token' => null]);
        }
    }

    public function test_sync_throttle_is_per_account(): void
    {
        $key = 'core/sync.php:user:1';
        $this->login();
        RateLimiter::increment($key, 60, 180);
        try {
            $this->postJson('/core/sync.php', ['novas' => []])->assertStatus(429)->assertHeader('Retry-After');
            $this->login(2);
            $this->task('Outra conta');
        } finally {
            RateLimiter::clear($key);
        }
    }

    public function test_invalid_token_fails_closed(): void
    {
        $this->expectException(DecryptException::class);
        GoogleTokens::decrypt('v1:invalid');
    }

    public function test_collaboration_permissions_personal_data_and_rollback(): void
    {
        $this->login();
        $this->get('/api/api_colaboradores.php?q=br')->assertJsonPath('0.id', 2);
        $this->get('/api/api_colaboradores.php?q=externo')->assertExactJson([]);
        $this->postJson('/api/api_perfil.php', ['tags' => [['nome' => 'Privada', 'cor' => '#fff']]])->assertOk();
        $tag = DB::table('tags')->value('id');
        $task = $this->task('</script><script>bad', ['tags_ids' => [$tag], 'participantes' => [
            ['id' => 2, 'permissao' => 'editor'], ['id' => 3, 'permissao' => 'leitor'],
        ]]);
        $html = $this->get('/views/index.php')->assertOk()->assertDontSee('</script><script>bad', false)
            ->assertSee('/build/assets/app-', false)->getContent();
        $this->assertSame(1, preg_match('/<script type="application\/json" id="axis-data">(.*?)<\/script>/s', $html, $matches));
        $initial = json_decode($matches[1], true, flags: JSON_THROW_ON_ERROR);
        $this->assertSame('</script><script>bad', $initial['tarefasIniciais'][0]['titulo']);
        $this->assertSame(1, $initial['currentUserId']);
        $this->get('/api/get_tarefas.php')->assertJsonPath('tarefas.0.tags.0.nome', 'Privada')->assertJsonCount(3, 'tarefas.0.participantes');
        $this->postJson('/core/sync.php', ['editadas' => [['id' => $task, 'participantes' => [5]]]])->assertUnprocessable();
        $this->login(2);
        $this->get('/api/get_tarefas.php')->assertJsonPath('tarefas.0.tags', [])->assertJsonPath('tarefas.0.minha_permissao', 'editor');
        $this->postJson('/core/sync.php', ['editadas' => [['id' => $task, 'descricao' => 'Editada', 'meu_tempo' => 60]],
            'time_logs' => [['tarefa_id' => $task, 'segundos' => 60]]])->assertOk();
        $this->get('/api/dashboard_stats.php')->assertJsonPath('tempo.hoje', 60)->assertJsonPath('tempo.total', 60);
        $this->postJson('/core/sync.php', ['deletadas' => [$task], 'time_logs' => [['tarefa_id' => $task, 'segundos' => 30]]])->assertForbidden();
        $this->assertDatabaseCount('tarefa_time_logs', 1);
        $this->login(3);
        $this->postJson('/core/sync.php', ['editadas' => [['id' => $task, 'descricao' => 'Não', 'status' => 'Concluída']]])->assertOk();
        $this->assertDatabaseHas('tarefas', ['id' => $task, 'descricao' => 'Editada', 'status' => 'Pendente']);
        $this->login(5);
        $this->postJson('/core/sync.php', ['time_logs' => [['tarefa_id' => $task, 'segundos' => 1]]])->assertForbidden();
        $this->get('/api/get_tarefas.php')->assertJsonCount(0, 'tarefas');
    }

    public function test_order_custom_status_dashboard_and_calendar(): void
    {
        $this->login();
        $first = $this->task('Primeira', ['data_prazo' => date('Y-m-d').' 15:00:00']);
        $hidden = $this->task('Oculta');
        $last = $this->task('Última');
        $this->postJson('/api/reorder_tasks.php', ['ids' => [$first, $last]])->assertJsonPath("prioridades.$hidden", 2);
        $this->postJson('/api/reorder_tasks.php', ['ids' => [$first, $first]])->assertUnprocessable();
        $this->get('/api/get_tarefas.php')->assertJsonPath('tarefas.0.id', $first);
        $this->postJson('/api/api_agenda.php', ['test' => 1])->assertJsonPath('0.id', "local_$first");
        $this->postJson('/api/api_agenda.php?start=2025-01-01&end=2026-01-01', ['test' => 1])->assertUnprocessable();
        $rows = $this->get('/api/api_perfil.php')->json('statuses');
        $this->postJson('/api/api_perfil.php', ['statuses' => array_slice($rows, 1)])->assertJsonPath('code', 'STATUS_IN_USE');
        $rows[0]['nome'] = 'Arquivada';
        $rows[0]['fechado'] = true;
        $rows[0]['cor'] = 'rosa';
        $this->postJson('/api/api_perfil.php', ['statuses' => $rows])->assertOk();
        $this->get('/api/get_tarefas.php')->assertJsonPath('tarefas.0.status_fechado', true)->assertJsonPath('statuses.0.cor', 'rosa');
        $this->get('/api/dashboard_stats.php')->assertJsonPath('conclusao.total_concluidas', 3);
        $this->postJson('/api/api_agenda.php', ['test' => 1])->assertExactJson([]);
        $rows[] = ['nome' => 'Arquívada', 'fechado' => false];
        $this->postJson('/api/api_perfil.php', ['statuses' => $rows])->assertJsonPath('code', 'DUPLICATE_STATUS_NAME');
    }

    public function test_profile_reminders_feedback_and_deletion(): void
    {
        $this->login();
        $this->get('/views/perfil.php')->assertOk();
        $shift = ['dia_semana' => 1, 'horario_inicio' => '09:00', 'horario_fim' => '12:00'];
        $this->postJson('/api/api_perfil.php', ['horarios' => [$shift, $shift]])->assertUnprocessable();
        $this->postJson('/api/api_perfil.php', ['horarios' => [$shift]])->assertOk();
        $this->get('/api/api_perfil.php')->assertJsonPath('horarios.0.horario_inicio', '09:00')->assertJsonPath('nome', 'Ana');
        $id = $this->postJson('/api/api_lembretes.php', ['action' => 'create', 'titulo' => 'Pausa', 'valor' => 5, 'tipo' => 'minutos'])->assertOk()->json('id');
        $this->postJson('/api/api_lembretes.php', ['action' => 'update_time', 'id' => $id])->assertOk();
        $this->get('/api/api_lembretes.php')->assertJsonPath('0.titulo', 'Pausa');
        $this->postJson('/api/api_lembretes.php', ['action' => 'delete', 'id' => $id])->assertOk();
        for ($i = 0; $i < 5; $i++) {
            $this->postJson('/api/feedback.php', ['mensagem' => 'Olá'])->assertOk();
        }
        $this->postJson('/api/feedback.php', ['mensagem' => 'Limite'])->assertStatus(429)->assertHeader('Retry-After');
        $this->withHeader('Idempotency-Key', 'deletion-test-batch');
        $this->task('Excluir');
        $this->assertDatabaseCount('sync_receipts', 1);
        $this->deleteJson('/api/api_perfil.php', ['confirmacao' => 'x'])->assertStatus(400);
        $this->deleteJson('/api/api_perfil.php', ['confirmacao' => 'EXCLUIR'])->assertOk();
        $this->assertDatabaseMissing('usuarios', ['id' => 1]);
        $this->assertDatabaseCount('sync_receipts', 0);
        $this->assertDatabaseCount('tarefas', 5);
        $this->assertDatabaseHas('tarefas', ['titulo' => '[Feedback] Conta excluída', 'feedback_autor_id' => null]);
        $this->get('/api/csrf.php')->assertUnauthorized();
    }

    public function test_feedback_without_a_configured_recipient_is_disabled(): void
    {
        $this->login();
        config(['axis.feedback_email' => null, 'axis.author' => 'Equipe de teste']);
        $this->get('/views/sobre.php')->assertOk()->assertSee('Equipe de teste')
            ->assertDontSee('data-action="abrir-modal-feedback"', false);
        $this->postJson('/api/feedback.php', ['mensagem' => 'Teste'])
            ->assertStatus(503)->assertJsonPath('code', 'FEEDBACK_UNAVAILABLE');
        $this->assertDatabaseCount('tarefas', 0);
    }

    public function test_inactivity_and_absolute_expiration(): void
    {
        $this->login();
        $this->withSession(['AUTH_STARTED' => time() - 604800])->get('/api/csrf.php')->assertUnauthorized();
        $this->login();
        $this->withSession(['AUTH_STARTED' => time() - 86401, 'LAST_ACTIVITY' => time() - 86400])
            ->get('/api/csrf.php')->assertUnauthorized();
    }

    public function test_calendar_refresh_selection_and_event_formats(): void
    {
        $this->login();
        DB::table('usuarios')->where('id', 1)->update([
            'google_access_token' => GoogleTokens::encrypt('expired'),
            'google_refresh_token' => GoogleTokens::encrypt('refresh'),
        ]);
        $google = new class extends CalendarTransport
        {
            public array $selected = [];

            public bool $overflow = false;

            public function refresh(string $refreshToken): array
            {
                if ($refreshToken !== 'refresh') {
                    throw new RuntimeException('Token de renovação inválido.');
                }

                return ['access_token' => 'renewed', 'expires_in' => 3600];
            }

            public function calendars(string $token): array
            {
                if ($this->overflow) {
                    return ['nextPageToken' => 'more'];
                }

                return ['items' => [
                    ['id' => 'work', 'summary' => 'Trabalho', 'primary' => true],
                    ['id' => 'hidden', 'summary' => 'Oculto'],
                    ['id' => 'other', 'summary' => 'Outro', 'selected' => true, 'backgroundColor' => '#123456'],
                ]];
            }

            public function events(string $token, array $calendars, string $start, string $end): iterable
            {
                $this->selected = array_column($calendars, 'id');
                yield 0 => ['items' => [['status' => 'cancelled'], ['id' => 'meeting', 'start' => ['dateTime' => '2026-01-02T14:00:00-03:00']]]];
                yield 1 => ['items' => [['id' => 'holiday', 'start' => ['date' => '2026-01-01'], 'end' => ['date' => '2026-01-02']]]];
            }
        };
        $this->app->instance(CalendarTransport::class, $google);
        $url = '/api/api_agenda.php?start=2026-01-01&end=2026-01-03';
        $this->postJson($url, ['test' => true])->assertOk()->assertJsonCount(2)
            ->assertJsonPath('0.inicio', 'Dia todo')->assertJsonPath('0.cor', '#123456')
            ->assertJsonPath('1.origem', 'Trabalho')->assertJsonPath('1.fim', '15:00')->assertDontSee('renewed');
        $this->assertSame(['work', 'other'], $google->selected);
        $this->assertSame('renewed', GoogleTokens::decrypt(DB::table('usuarios')->where('id', 1)->value('google_access_token')));
        $google->overflow = true;
        $this->postJson($url, ['test' => true])->assertUnprocessable()->assertJsonPath('code', 'AGENDA_TOO_MANY_CALENDARS');
    }

    public function test_personal_order_across_batches_and_owner_without_participation(): void
    {
        $this->login();
        $tasks = [];
        foreach (range(1, 501) as $id) {
            $tasks[] = ['id' => $id, 'usuario_id' => 1, 'titulo' => 'Tarefa '.$id, 'prioridade' => $id];
        }
        DB::table('tarefas')->insert($tasks);
        DB::table('tarefa_participantes')->insert(['tarefa_id' => 501, 'usuario_id' => 2, 'prioridade_pessoal' => 8, 'tempo_pessoal' => 10]);
        $this->postJson('/api/reorder_tasks.php', ['ids' => [501, 1]])->assertOk()->assertJsonPath('prioridades.1', 501);
        $this->get('/api/get_tarefas.php')->assertJsonCount(501, 'tarefas')
            ->assertJsonCount(2, 'tarefas.0.participantes')->assertJsonPath('tarefas.500.id', 1)
            ->assertJsonPath('tarefas.500.participantes.0.permissao', 'dono');
        $this->login(2);
        $this->get('/api/get_tarefas.php')->assertJsonCount(1, 'tarefas')->assertJsonPath('tarefas.0.prioridade_exibicao', 8)
            ->assertJsonPath('tarefas.0.meu_tempo', 10);
    }

    public function test_existing_account_keeps_profile_and_refresh_token(): void
    {
        $saved = GoogleTokens::encrypt('saved');
        DB::table('usuarios')->where('id', 1)->update(['google_id' => 'google-ana', 'google_refresh_token' => $saved]);
        Http::fake([
            'oauth2.googleapis.com/*' => Http::response(['access_token' => 'token-test', 'expires_in' => 3600]),
            'www.googleapis.com/*' => Http::response(['id' => 'google-ana', 'name' => 'Google', 'email' => 'ana@axis.test', 'email_verified' => true]),
        ]);
        $this->get('/auth/start_google.php');
        $this->get('/auth/auth_google.php?code=test&state='.session('google_oauth_state.value'))->assertRedirect('/views/index.php');
        $this->assertDatabaseHas('usuarios', ['id' => 1, 'google_id' => 'google-ana', 'nome' => 'Ana', 'google_refresh_token' => $saved]);
    }

    public function test_retry_replays_ids_without_repeating_writes(): void
    {
        $this->login();
        $task = $this->task('Cronômetro');
        $key = ['Idempotency-Key' => 'sync-batch-000001'];
        $request = [
            'novas' => [['titulo' => 'Relatório', 'idTemp' => 987, 'status' => 'Pendente', 'prioridade' => 1]],
            'time_logs' => [['tarefa_id' => $task, 'segundos' => 42]],
        ];
        $first = $this->postJson('/core/sync.php', $request, $key)->assertOk()->json();
        $this->postJson('/core/sync.php', $request, $key)->assertOk()->assertExactJson($first);
        $this->assertDatabaseCount('tarefas', 2);
        $this->assertDatabaseCount('tarefa_time_logs', 1);
        $this->postJson('/core/sync.php', ['deletadas' => [$task]], $key)->assertConflict();
        $this->postJson('/core/sync.php', $request, ['Idempotency-Key' => 'bad key'])->assertUnprocessable();
        $other = ['Idempotency-Key' => 'sync-batch-000002'];
        $invalid = $request;
        $invalid['time_logs'][0]['segundos'] = -1;
        $this->postJson('/core/sync.php', $invalid, $other)->assertUnprocessable();
        $this->assertDatabaseCount('sync_receipts', 1);
        $this->assertDatabaseCount('tarefas', 2);
        $this->postJson('/core/sync.php', $request, $other)->assertOk();
        $this->assertDatabaseCount('tarefa_time_logs', 2);
        $this->assertDatabaseCount('tarefas', 3);

        $this->login(2);
        $this->postJson('/core/sync.php', ['novas' => $request['novas']], $key)->assertOk();
        $this->assertDatabaseHas('tarefas', ['usuario_id' => 2, 'titulo' => 'Relatório']);
    }

    public function test_daily_reminders_count_only_distinct_workdays_and_survive_profile_edits(): void
    {
        $this->login();
        $profile = '/api/api_perfil.php';
        $claim = fn () => $this->postJson('/api/api_lembretes.php', ['action' => 'claim_days'])->assertOk();
        $this->travelTo(Carbon::parse('2026-12-18 09:00')); // sexta-feira
        $row = ['titulo' => 'Revisão', 'valor' => 2, 'tipo' => 'dias'];
        $this->postJson($profile, ['lembretes' => [$row]])->assertOk();
        $data = $this->getJson($profile)->assertJsonPath('proximo_dia', null)->json();
        $row['id'] = $data['lembretes'][0]['id'];
        $this->postJson($profile, ['horarios' => [
            ['dia_semana' => 1, 'horario_inicio' => '08:00', 'horario_fim' => '12:00'],
            ['dia_semana' => 1, 'horario_inicio' => '13:00', 'horario_fim' => '17:00'],
            ['dia_semana' => 3, 'horario_inicio' => '08:00', 'horario_fim' => '12:00'],
            ['dia_semana' => 5, 'horario_inicio' => '08:00', 'horario_fim' => '12:00'],
        ]])->assertOk();
        $this->travelTo(Carbon::parse('2026-12-21 16:00'));
        $this->postJson($profile, ['lembretes' => [$row], 'nome' => 'Ana Teste'])->assertOk();
        $this->getJson($profile)->assertJsonPath('proximo_dia', '2026-12-23')
            ->assertJsonPath('lembretes.0.id', $row['id']);
        $claim()->assertJsonPath('disparos', []);
        $this->travelTo(Carbon::parse('2026-12-23 07:59'));
        $claim()->assertJsonPath('disparos', []);
        $this->travelTo(Carbon::parse('2026-12-23 08:00'));
        $claim()->assertJsonPath('disparos.0.titulo', 'Revisão')->assertJsonPath('proximo_dia', '2026-12-28');
        $claim()->assertJsonPath('disparos', []);
        $this->travelTo(Carbon::parse('2026-12-28 12:00'));
        $claim()->assertJsonPath('disparos', []);
        $this->travelTo(Carbon::parse('2026-12-30 09:00'));
        $claim()->assertJsonCount(1, 'disparos')->assertJsonPath('proximo_dia', '2027-01-04');

        DB::table('lembretes')->where('id', $row['id'])->update(['ativo' => 0]);
        $this->getJson($profile)->assertJsonPath('proximo_dia', null);
        $this->login(2);
        $this->postJson($profile, ['lembretes' => [$row]])->assertForbidden();
        $this->travelBack();
    }
}
