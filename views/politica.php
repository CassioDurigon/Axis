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
</head>

<body data-theme="light">
    <script>
        (function () {
            try {
                var t = localStorage.getItem('axis_theme') || 'light';
                document.documentElement.setAttribute('data-theme', t);
                document.body.setAttribute('data-theme', t);
            } catch (e) { }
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
            <h2>6. Proteção de Dados Sensíveis</h2>
            <p>O Axis adota medidas técnicas e organizacionais para proteger os dados pessoais, especialmente aqueles
                relacionados à sua conta Google. Entre os mecanismos implementados, destacam-se:</p>
            <ul>
                <li><strong>Tráfego criptografado:</strong> Todas as comunicações entre o navegador e nossos servidores
                    são realizadas exclusivamente por conexões seguras HTTPS/TLS, protegendo os dados em trânsito contra
                    interceptação.</li>
                <li><strong>Infraestrutura segura:</strong> Os dados são hospedados em servidores de nuvem que implementam protocolos de segurança, firewalls e controles de acesso. O acesso à
                    infraestrutura é restrito, realizado somente por meio de chaves de autenticação (.key) e limitado a
                    pessoal autorizado.</li>
                <li><strong>Controle de acesso:</strong> Apenas pessoal autorizado e tecnicamente habilitado acessa os
                    sistemas e bancos de dados, sempre sob o princípio do menor privilégio.</li>
                <li><strong>Backups:</strong> Cópias de segurança são realizadas periodicamente pela própria
                    infraestrutura de nuvem, visando à recuperação em caso de incidentes.</li>
                <li><strong>Isolamento de dados:</strong> As informações de cada usuário são tratadas de forma isolada,
                    e o acesso a dados de colaboradores é restrito ao mesmo domínio organizacional.</li>
            </ul>
            <h2>7. Retenção e Exclusão de Dados</h2>
            <p>Respeitamos o seu direito de controlar os seus dados. Os dados obtidos por meio da sua conta Google são
                tratados da seguinte forma:</p>
            <ul>
                <li><strong>Eventos do Google Calendar:</strong> São lidos em tempo real por meio da API do Google,
                    exclusivamente para exibição e sincronização. O Axis não armazena cópias permanentes desses eventos
                    em seus servidores.</li>
                <li><strong>Token de acesso:</strong> O token concedido pelo Google é utilizado apenas enquanto
                    necessário para a autenticação e é removido automaticamente no logout ou quando expira.</li>
                <li><strong>Dados de identificação:</strong> Nome, e-mail e foto de perfil são mantidos apenas enquanto
                    a conta estiver ativa e forem necessários ao funcionamento do serviço.</li>
            </ul>
            <p><strong>Solicitação de exclusão:</strong> Você pode solicitar a exclusão dos seus dados e da sua conta a
                qualquer momento pelo e-mail <a href="mailto:admin@example.com">admin@example.com</a>.
                A solicitação será processada e os dados serão excluídos em até <strong>3 (três) dias úteis</strong>.
            </p>
            <h2>8. Uso Restrito dos Dados do Google</h2>
            <p>O acesso do Axis aos dados da sua conta Google (perfil e eventos do Google Calendar) está sujeito à
                <em>Google API Services User Data Policy</em>, incluindo os requisitos de Uso Limitado (Limited Use). Os
                dados obtidos são utilizados exclusivamente para fornecer e melhorar as funcionalidades do serviço
                solicitadas por você, não sendo utilizados para publicidade, perfilamento ou qualquer outro uso não
                autorizado.
            </p>
        </div>
        <div style="margin-top: 40px; text-align: center; border-top: 1px solid #e2e8f0; padding-top: 20px;">
            <p style="font-size: 0.85rem; color: var(--text-muted);">Axis &copy;
                <?= date('Y') ?>
            </p>
        </div>
    </div>
</body>

</html>