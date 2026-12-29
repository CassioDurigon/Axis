<!DOCTYPE html>
<html lang="pt-BR">

<head>
    <meta name="csrf-token" content="{{ csrf_token() }}">
    <meta charset="UTF-8">
    <script src="{{ Vite::asset('resources/js/theme.js') }}"></script>
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Sobre - Axis</title>
    <link rel="icon" type="image/png" href="../assets/img/logo_axis.png">
    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
    <link
        href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap"
        rel="stylesheet">
    <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css">

    @vite(['resources/css/app.css', 'resources/js/feedback.js'])
</head>

<body class="no-sidebar">
    <div class="blob-bg blob-one"></div>
    <div class="blob-bg blob-two"></div>

    <header class="top-header">
        <div class="brand-wrapper">
            <img src="../assets/img/logo_axis.png" width="40" height="40" alt="Logo">
            <a href="index.php" class="brand-name">Axis</a>
            <a href="index.php?tour=1" class="btn-header-rounded profile-tour" aria-label="Conheça o Axis"><i class="fa-regular fa-circle-question" aria-hidden="true"></i><span>Conheça o Axis</span></a>
        </div>
        <div class="header-actions">
            <a href="index.php" class="btn-header-rounded" aria-label="Voltar ao início">
                <i class="fa-solid fa-arrow-left"></i>
                <span>Voltar ao início</span>
            </a>
        </div>
    </header>

    <main class="centered-layout">
        <div class="content-simple-layout">
            <h2 class="view-title"><img src="../assets/img/horizonte.svg" alt="">Sobre o Axis</h2>
            <p class="about-text">
                O nome <strong>Axis</strong> vem da mecânica. Em um sistema de engrenagens, o eixo é a peça central que
                sustenta a rotação e transmite a força. Da mesma forma, este sistema atua como o ponto central de
                estabilidade para o gerenciamento de tarefas, garantindo que todas as 'peças' do dia a dia girem em
                sincronia e gerem resultados, em vez de caos.
            </p>
            <hr class="ui-about-divider">

            <h3 class="ui-about-subtitle">Versão</h3>
            <p class="about-text">{{ AXIS_VERSION }}</p>

            @if ($releaseNotes)
                <div class="ui-changes-panel release-notes-box">
                    <h4 class="ui-changes-title">
                        Notas da última atualização
                    </h4>
                    <ul class="ui-changes-list">
                        @foreach ($releaseNotes as $nota)
                            <li class="ui-changes-item">
                                <i class="ui-changes-icon fa-solid fa-check"></i>
                                <span>{{ $nota }}</span>
                            </li>
                        @endforeach
                    </ul>
                </div>
            @endif

            <h3 class="ui-about-subtitle">Desenvolvimento</h3>
            <p class="about-text">{{ config('axis.author') }} &copy; {{ date('Y') }}</p>

            <div class="legal-section">
                <h3 class="ui-about-heading">Central de Ajuda &
                    Legal</h3>

                <div class="ui-about-actions">
                    <a href="politica.php" class="btn-soft btn-soft-primary">
                        <i class="fa-solid fa-shield-halved"></i>
                        Política de Privacidade
                    </a>

                    @if (!config('axis.feedback_email'))
                        <span class="ui-about-meta">Feedback indisponível nesta instalação.</span>
                    @elseif (request()->user())
                        <button data-action="abrir-modal-feedback" class="btn-soft btn-soft-primary">
                            <i class="fa-solid fa-comment-dots"></i>
                            Reportar Bug ou Sugestão
                        </button>
                    @else
                        <div class="ui-status-list">
                            <span class="ui-about-meta">Você precisa fazer login para enviar um report.</span>
                            <a href="../auth/login.php" class="ui-fit-content btn-soft btn-soft-primary">
                                <i class="fa-solid fa-right-to-bracket"></i>
                                Ir para Login
                            </a>
                        </div>
                    @endif
                </div>
            </div>
        </div>
    </main>

    <div class="ui-feedback-overlay" id="modal-feedback-overlay">
        <div class="ui-feedback-dialog">

            <div class="ui-feedback-header">
                <h3 class="ui-feedback-heading">
                    Enviar Feedback</h3>
                <button class="ui-feedback-close" type="button" data-action="fechar-modal-feedback"><i
                        class="fa-solid fa-xmark"></i></button>
            </div>

            <p class="ui-feedback-description">
                Encontrou um erro ou tem uma ideia? Envie abaixo e isso será convertido em uma tarefa para a equipe.
            </p>

            <form id="form-feedback">
                <div class="form-group mb-15">
                    <label>Tipo de mensagem</label>
                    <div class="feedback-type-wrapper">
                        <label class="radio-option-card">
                            <input type="radio" name="tipo_feedback" value="sugestao" checked> 💡 Sugestão
                        </label>
                        <label class="radio-option-card">
                            <input type="radio" name="tipo_feedback" value="bug"> 🐞 Bug / Erro
                        </label>
                    </div>
                </div>

                <div class="ui-feedback-fields form-group mb-15">
                    <label>Detalhes</label>
                    <textarea class="ui-feedback-message" id="msg-feedback" rows="4" placeholder="Descreva o que aconteceu ou sua ideia..." required></textarea>
                </div>

                <div class="ui-feedback-actions">
                    <button type="button" data-action="fechar-modal-feedback" class="btn-secondary">Cancelar</button>
                    <button type="submit" class="ui-feedback-submit btn-primary">Enviar</button>
                </div>
            </form>
        </div>
    </div>
    <div id="global-toast">
        <div class="toast-icon-box">
            <i class="fa-solid fa-check"></i>
        </div>
        <div class="toast-content">
            <h4 id="toast-title">Sucesso!</h4>
            <p id="toast-message">Ação realizada com sucesso.</p>
        </div>
    </div>

</body>

</html>
