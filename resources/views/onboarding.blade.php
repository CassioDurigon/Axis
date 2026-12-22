<!DOCTYPE html>
<html lang="pt-BR">

<head>
    <meta name="csrf-token" content="{{ csrf_token() }}">
    <meta charset="UTF-8">
    <script src="{{ Vite::asset('resources/js/theme.js') }}"></script>
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Configuração Inicial - Axis</title>
    <link rel="icon" href="../assets/img/logo.svg">
    <link
        href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&family=Poppins:wght@500;600;700&display=swap"
        rel="stylesheet">
    <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css">
    @vite(['resources/css/app.css', 'resources/js/onboarding.js'])
</head>

<body class="no-sidebar onboarding-page">


    <div class="blob-onboarding blob-one"></div>
    <div class="blob-onboarding blob-two"></div>

    <main>
        <div class="onboarding-card">
            <div class="text-center mb-30">
                <div class="logo-container">
                    <img src="../assets/img/logo.svg" width="42" height="42" alt="Logo Axis">
                </div>
                <h2 class="ui-welcome-title mb-10">Bem-vindo ao Axis
                </h2>
                <p class="mb-0 font-sm">
                    Organize sua semana do seu jeito. Depois, conheça as ferramentas em uma visita guiada.
                </p>
            </div>

            <form id="form-onboarding">
                <div id="container-horarios"></div>
                <p class="schedule-help">Sem rotina fixa? Você pode deixar todos os dias sem faixas. Nesse caso, os lembretes não ficam restritos a horários de trabalho.</p>
                <p id="onboarding-error" role="alert"></p>
                <div class="mt-30">
                    <button type="submit" class="ui-compact-card btn-new w-100 flex-center">
                        Salvar e Começar
                    </button>
                </div>
            </form>
        </div>
    </main>

</body>

</html>
