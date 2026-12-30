<?php

use App\Http\Controllers\AuthController;
use App\Http\Controllers\ProfileController;
use App\Http\Controllers\RedmineController;
use App\Http\Controllers\TaskController;
use App\Http\Middleware\RequireUser;
use Illuminate\Support\Facades\Route;

// URLs públicas preservadas para o cliente, favoritos e callback registrado no Google.
Route::get('/', [AuthController::class, 'home']);
Route::get('index.php', [AuthController::class, 'home']);
Route::get('auth/login.php', [AuthController::class, 'login']);
Route::get('auth/start_google.php', [AuthController::class, 'start']);
Route::get('auth/auth_google.php', [AuthController::class, 'callback']);
Route::get('auth/logout.php', [AuthController::class, 'login']);
Route::view('views/politica.php', 'politica');
Route::view('views/sobre.php', 'sobre', ['releaseNotes' => json_decode(AXIS_NOTES)]);
Route::get('api/check_version.php', [TaskController::class, 'version'])->withoutMiddleware('web');

Route::middleware(RequireUser::class)->group(function () {
    Route::post('auth/logout.php', [AuthController::class, 'logout']);
    Route::get('views/index.php', [TaskController::class, 'index']);
    Route::view('views/perfil.php', 'perfil');
    Route::view('views/onboarding.php', 'onboarding');
    Route::get('api/csrf.php', [AuthController::class, 'csrf']);
    Route::get('api/get_tarefas.php', [TaskController::class, 'tasks']);
    Route::post('core/sync.php', [TaskController::class, 'sync']);
    Route::post('api/reorder_tasks.php', [TaskController::class, 'reorder']);
    Route::get('api/dashboard_stats.php', [TaskController::class, 'dashboard']);
    Route::post('api/api_agenda.php', [TaskController::class, 'agenda']);
    Route::get('api/api_colaboradores.php', [TaskController::class, 'collaborators']);
    Route::get('api/api_perfil.php', [ProfileController::class, 'show']);
    Route::post('api/redmine.php', RedmineController::class);
    Route::post('api/api_perfil.php', [ProfileController::class, 'update']);
    Route::delete('api/api_perfil.php', [ProfileController::class, 'destroy']);
    Route::get('api/api_lembretes.php', [ProfileController::class, 'reminders']);
    Route::post('api/api_lembretes.php', [ProfileController::class, 'changeReminder']);
    Route::post('api/tour.php', [ProfileController::class, 'tour']);
    Route::post('api/feedback.php', [ProfileController::class, 'feedback']);
});
