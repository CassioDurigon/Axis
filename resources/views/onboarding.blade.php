<!DOCTYPE html>
<html lang="pt-BR">

<head>
    <meta name="csrf-token" content="{{ csrf_token() }}">
    <meta charset="UTF-8">
    <script src="{{ Vite::asset('resources/js/theme.js') }}"></script>
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Configuração Inicial - Axis</title>
    <link rel="icon" type="image/png" sizes="32x32" href="../assets/img/favicon.png">
    <link
        href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=Poppins:wght@500;600;700;800&display=swap"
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
                <h2 class="view-title"><img src="../assets/img/horizonte.svg" alt="">Boas-vindas ao Axis <span data-info="os primeiros passos">Organize sua semana do seu jeito. Depois, conheça as ferramentas em uma visita guiada.</span></h2>
            </div>

            <form id="form-onboarding">
                <h3>Horários de trabalho <span data-info="horários de trabalho">Adicione faixas independentes por dia, incluindo pausas. Dias sem faixas são folgas. Use até 28 faixas na semana. Para virar a meia-noite, divida entre os dois dias. Sem rotina fixa? Você pode deixar todos os dias sem faixas. Nesse caso, os lembretes não ficam restritos a horários de trabalho.</span></h3>
                <div id="container-horarios"></div>
                <p id="onboarding-error" role="alert"></p>
                <div class="mt-30">
                    <button type="submit" class="ui-compact-card btn-new w-100 flex-center">
                        Salvar e começar
                    </button>
                </div>
            </form>
        </div>
    </main>

</body>

</html>
