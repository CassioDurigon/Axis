<?php
require_once '../config/version.php';
?>
<!DOCTYPE html>
<html lang="pt-BR">

<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Política de Privacidade - Axis</title>
    <link rel="icon" href="../assets/img/logo.svg">
    <link
        href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&family=Poppins:wght@500;600;700&display=swap"
        rel="stylesheet">
    <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css">
    <link rel="stylesheet" href="../static/global.css?v=<?= AXIS_VERSION ?>">
    <link rel="stylesheet" href="../static/login.css?v=<?= AXIS_VERSION ?>">
    <style>
        /* Estilos específicos para texto de leitura */
        .policy-container {
            max-width: 800px;
            margin: 40px auto;
            padding: 40px;
            background: var(--bg-card);
            backdrop-filter: blur(12px);
            border-radius: 24px;
            box-shadow: 0 8px 32px rgba(0, 0, 0, 0.1);
            border: 1px solid var(--border-color);
            color: var(--text-primary);
        }

        .policy-content h2 {
            color: var(--primary);
            margin-top: 30px;
            font-size: 1.2rem;
        }

        .policy-content p,
        .policy-content li {
            line-height: 1.6;
            color: var(--text-muted);
            margin-bottom: 15px;
        }

        .policy-content ul {
            padding-left: 20px;
        }

        .back-link {
            display: inline-flex;
            align-items: center;
            gap: 8px;
            color: var(--primary);
            text-decoration: none;
            font-weight: 500;
            margin-bottom: 20px;
        }

        .back-link:hover {
            text-decoration: underline;
        }
    </style>
</head>

<body data-theme="light">
    <script>
        (function(){
            try {
                var t = localStorage.getItem('axis_theme') || 'light';
                document.documentElement.setAttribute('data-theme', t);
                document.body.setAttribute('data-theme', t);
            } catch(e) {}
        })();
    </script>
    <div class="policy-container">
        <a href="javascript:history.back()" class="back-link"><i class="fa-solid fa-arrow-left"></i> Voltar</a>

        <div class="text-center mb-25">
            <img src="../assets/img/logo.svg" width="48" height="48" alt="Axis Logo">
            <h1 style="margin: 10px 0;">Política de Privacidade</h1>
            <p style="color: var(--text-muted); font-size: 0.9rem;">Última atualização:
                <?= date('d/m/Y') ?>
            </p>
        </div>

        <div class="policy-content">
            <p>A sua privacidade é importante para nós. É política do <strong>Axis</strong> respeitar a sua privacidade
                em relação a qualquer informação sua que possamos coletar no site e aplicativos que possuímos e
                operamos.</p>

            <h2>1. Informações que coletamos</h2>
            <p>Solicitamos informações pessoais apenas quando realmente precisamos delas para lhe fornecer um serviço.
                Fazemo-lo por meios justos e legais, com o seu conhecimento e consentimento.</p>
            <ul>
                <li><strong>Dados de Identificação:</strong> Nome completo e endereço de e-mail (via Login Google).</li>
                <li><strong>Mídia:</strong> Foto de perfil (avatar) fornecida pela autenticação do Google.</li>
                <li><strong>Dados de Uso:</strong> Registros de tarefas, horários e interações no sistema para
                    funcionalidade do serviço.</li>
            </ul>

            <h2>2. Uso das Informações</h2>
            <p>Apenas retemos as informações coletadas pelo tempo necessário para fornecer o serviço solicitado. Quando
                armazenamos dados, protegemos dentro de meios comercialmente aceitáveis para evitar perdas e roubos, bem
                como acesso, divulgação, cópia, uso ou modificação não autorizados.</p>

            <h2>3. Compartilhamento de Dados</h2>
            <p>Não compartilhamos informações de identificação pessoal publicamente ou com terceiros, exceto quando
                exigido por lei. O sistema utiliza a integração com o Google Calendar apenas para visualização e
                sincronização solicitada pelo usuário.</p>

            <h2>4. Compromisso do Usuário</h2>
            <p>O usuário se compromete a fazer uso adequado dos conteúdos e da informação que o Axis oferece no site e
                com caráter enunciativo, mas não limitativo.</p>

            <h2>5. Mais Informações</h2>
            <p>Esperemos que esteja esclarecido e, como mencionado anteriormente, se houver algo que você não tem
                certeza se precisa ou não, geralmente é mais seguro deixar os cookies ativados, caso interaja com um dos
                recursos que você usa em nosso site.</p>
        </div>

        <div style="margin-top: 40px; text-align: center; border-top: 1px solid #e2e8f0; padding-top: 20px;">
            <p style="font-size: 0.85rem; color: var(--text-muted);">Axis &copy;
                <?= date('Y') ?>
            </p>
        </div>
    </div>
</body>

</html>