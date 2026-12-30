<!DOCTYPE html>
<html lang="pt-BR">

<head>
    <meta name="csrf-token" content="{{ csrf_token() }}">
    <meta charset="UTF-8">
    <script src="{{ Vite::asset('resources/js/theme.js') }}"></script>
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Meu Perfil - Axis</title>
    <meta name="excluir-conta-csrf" content="{{ csrf_token() }}">
    <link rel="icon" type="image/png" sizes="32x32" href="../assets/img/favicon.png">
    <link
        href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=Poppins:wght@500;600;700;800&display=swap"
        rel="stylesheet">
    <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css">
    @vite(['resources/css/app.css', 'resources/js/perfil.js'])
</head>

<body class="no-sidebar onboarding-page profile-page">

    <div class="blob-onboarding blob-one"></div>
    <div class="blob-onboarding blob-two"></div>

    <header class="top-header">
        <div class="brand-wrapper">
            <img src="../assets/img/axis-icon.png" width="44" height="44" alt="">
            <a href="index.php" class="brand-name">Axis</a>
            <a href="index.php?tour=1" class="btn-header-rounded profile-tour" aria-label="Conheça o Axis"><i class="fa-regular fa-circle-question" aria-hidden="true"></i><span>Conheça o Axis</span></a>
        </div>
        <div class="header-actions">
            <a href="index.php" class="btn-header-rounded" aria-label="Voltar">
                <i class="fa-solid fa-arrow-left"></i>
                <span>Voltar</span>
            </a>
            <button type="submit" form="form-perfil-lista" id="salvar-perfil" class="btn-new profile-save">Salvar<span> alterações</span></button>
        </div>
    </header>

    <main>
        <form id="form-perfil-lista">

            <div class="active-form-container">

                <h2 class="view-title"><img src="../assets/img/horizonte.svg" alt="">Meu perfil</h2>

                <div class="mb-30">
                    <label for="p-nome" class="lbl-simple required">Nome de exibição</label>
                    <input type="text" id="p-nome" required placeholder="Seu nome visível">
                </div>

                <hr>

                <section id="redmine-profile" class="mb-30" hidden>
                    <h3 class="ui-profile-heading">Integrações · Redmine
                        <span data-info="a integração com o Redmine">
                            <span id="redmine-server"></span>
                            <strong id="redmine-account"></strong>
                            <span id="redmine-origin"></span>
                            Conecte sua conta para importar chamados e lançar horas.
                        </span>
                    </h3>
                    <label for="redmine-key" class="lbl-simple">Chave de API pessoal</label>
                    <input id="redmine-key" type="password" autocomplete="off" maxlength="255"
                           placeholder="Cole a chave da sua conta no Redmine">
                    <div class="redmine-actions">
                        <button type="button" class="btn-secondary" id="redmine-test">Testar conexão</button>
                        <button type="button" class="btn-new" id="redmine-enable">Ativar integração</button>
                        <button type="button" class="btn-secondary" id="redmine-disable">Desativar</button>
                        <button type="button" class="btn-secondary" id="redmine-remove">Remover chave</button>
                    </div>
                    <details id="redmine-links" hidden>
                        <summary>Meus vínculos e saldos</summary>
                        <div aria-live="polite"></div>
                    </details>
                    <details id="redmine-history" hidden>
                        <summary>Histórico de tempos</summary>
                        <div aria-live="polite"></div>
                    </details>
                    <p id="redmine-feedback" role="status"></p>
                    <hr>
                </section>

                <div class="mb-30">
                    <div class="info-heading mb-15">
                        <h3 class="ui-profile-heading">Lembretes recorrentes</h3>
                        <span data-info="lembretes recorrentes">Crie alertas para beber água, alongar, etc. Em dias, a contagem começa no próximo dia com expediente. Dois turnos contam como um dia. O aviso aparece com o Axis aberto durante um turno, com notificações permitidas.</span>
                    </div>

                    <div class="reminder-editor">
                        <div>
                            <label for="temp-lembrete-titulo" class="ui-tiny-text lbl-simple">Título</label>
                            <input type="text" id="temp-lembrete-titulo" placeholder="Ex: Beber água">
                        </div>
                        <div>
                            <label for="temp-lembrete-valor" class="ui-tiny-text lbl-simple">Frequência</label>
                            <input type="number" id="temp-lembrete-valor" value="30" min="1">
                        </div>
                        <div>
                            <label for="temp-lembrete-tipo" class="ui-tiny-text lbl-simple">Unidade</label>
                            <select id="temp-lembrete-tipo">
                                <option value="minutos">Minutos</option>
                                <option value="horas">Horas</option>
                                <option value="dias">Dias de expediente</option>
                            </select>
                        </div>
                        <button type="button" class="btn-secondary" data-action="adicionar-lembrete-card">
                            + Adicionar
                        </button>
                    </div>

                    <div id="container-lembretes-cards" class="ui-spaced-section tags-container"></div>
                </div>

                <hr>

                <div class="mb-30">
                    <div class="info-heading mb-15">
                        <h3 class="ui-profile-heading">Minhas tags</h3>
                        <span data-info="tags">Crie categorias para suas tarefas.</span>
                    </div>

                    <div class="tags-creation-box">
                        <div class="ui-grow-field">
                            <label for="temp-tag-nome" class="ui-tiny-text lbl-simple">Nome da tag</label>
                            <input type="text" id="temp-tag-nome" placeholder="Ex: Urgente, Design...">
                        </div>

                        <div class="ui-frequency-field">
                            <label for="temp-tag-cor" class="ui-tiny-text lbl-simple">Cor</label>
                            <input type="color" id="temp-tag-cor" value="#6366f1" class="input-color-custom">
                        </div>

                        <button type="button" class="btn-secondary" data-action="adicionar-tag-perfil">
                            + Criar
                        </button>
                    </div>

                    <div id="container-tags-perfil" class="ui-spaced-section tags-container"></div>
                </div>

                <section class="mb-30 status-config" aria-labelledby="status-title">
                    <div class="status-config-heading">
                        <h3 id="status-title">Status das tarefas <span data-info="status das tarefas">Para excluir um status em uso, altere primeiro o status das tarefas que o utilizam.</span></h3>
                        <button type="button" class="btn-secondary" data-action="adicionar-status-perfil">+ Adicionar status</button>
                    </div>
                    <div id="container-status-perfil"></div>
                </section>

                <div class="mb-30">
                    <h3 class="ui-field-title">Notificações da agenda</h3>

                    <div class="ui-profile-fields">
                        <div class="ui-alert-field">
                            <label for="temp-alerta-input" class="lbl-simple">Minutos de antecedência</label>
                            <input type="number" id="temp-alerta-input" placeholder="Ex: 10">
                        </div>
                        <button type="button" class="btn-secondary" data-action="adicionar-tag-alerta">
                            + Adicionar Tempo
                        </button>
                    </div>

                    <div id="container-tags-alertas" class="ui-spaced-list tags-container"></div>
                    <input type="hidden" id="p-alertas">
                </div>

                <hr>

                <div class="mb-30">
                    <h3 class="ui-status-heading">Horários de trabalho <span data-info="horários de trabalho">Clique em um dia para editar suas faixas ou copiá-las para outros dias.</span></h3>
                    <div id="container-horarios" class="ui-status-list mb-30"></div>
                </div>
            </div>

        </form>
        <section class="account-danger-zone" aria-labelledby="excluir-conta-titulo">
            <h2 id="excluir-conta-titulo">Excluir conta</h2>
            <p>Apague permanentemente sua conta e seus dados do Axis. Esta ação não pode ser desfeita.</p>
            <button type="button" id="abrir-exclusao-conta" class="btn-danger">Excluir minha conta</button>
        </section>
    </main>

    <dialog id="modal-excluir-conta" class="account-delete-dialog" aria-labelledby="confirmar-exclusao-titulo" aria-describedby="exclusao-consequencias">
        <h2 id="confirmar-exclusao-titulo">Excluir sua conta permanentemente?</h2>
        <div id="exclusao-consequencias">
            <p>Serão excluídos seu perfil, horários, lembretes, tags e registros de tempo. O conteúdo e a autoria dos feedbacks enviados serão removidos.</p>
            <p>Suas tarefas serão apagadas também para os colaboradores. Em tarefas de outras pessoas, apenas seus vínculos e dados pessoais serão removidos.</p>
            <p>Sua conta Google e seus eventos no Google Calendar continuarão existindo. Não será possível recuperar os dados apagados do Axis.</p>
        </div>
        <form id="form-excluir-conta">
            <label for="confirmacao-excluir-conta">Digite <strong>EXCLUIR</strong> para confirmar:</label>
            <input id="confirmacao-excluir-conta" autocomplete="off" required pattern="EXCLUIR">
            <p id="excluir-conta-erro" role="alert"></p>
            <div class="account-delete-actions">
                <button type="button" id="cancelar-exclusao-conta" class="btn-secondary" autofocus>Cancelar</button>
                <button type="submit" id="confirmar-exclusao-conta" class="btn-danger" disabled>Excluir permanentemente</button>
            </div>
        </form>
    </dialog>

    @include('redmine-dialog')
</body>

</html>
