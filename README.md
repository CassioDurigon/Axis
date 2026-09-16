# Axis

Sistema web de tarefas colaborativas com PHP, MySQL e JavaScript, sem frameworks.
Reúne organização do trabalho, agenda e acompanhamento individual de tempo.

## Funcionalidades

- Login com Google e leitura de eventos do Google Calendar.
- Tarefas compartilhadas com permissões de dono, editor e leitor.
- Cronômetro e prioridade individuais, tags pessoais e dashboard.
- Perfil, horários de trabalho, lembretes e preferências de notificações.
- Envio de feedback e exclusão de conta com confirmação no perfil.

O compartilhamento exige a mesma organização, validada no backend pelo domínio
organizacional do proprietário. Contas sem organização mantêm tarefas pessoais.
Cada participante registra seu próprio tempo; tags são privadas por usuário.
O Axis não cria, edita ou exclui eventos no Google Calendar.

## Configuração

**Requisitos:** PHP 8.2+ com PDO MySQL e cURL, MySQL 8 e diretório de sessões
existente e gravável. O projeto inclui Docker Compose para PHP/Apache e MySQL.

1. Copie `.env.example` para `.env` e configure as variáveis abaixo.
2. Configure o cliente OAuth web e a Google Calendar API. A URI de callback deve
   corresponder exatamente a `GOOGLE_REDIRECT_URL`, incluindo `/auth/auth_google.php`.
3. Inicie o banco com `docker compose up -d db`, aguarde ficar disponível e aplique
   o schema e as migrations descritos na próxima seção.
4. Inicie a aplicação com `docker compose up --build -d app` e acesse
   `http://localhost:8081`. Para acompanhar os logs: `docker compose logs -f app`.

| Variável | Uso |
|---|---|
| `DB_HOST`, `DB_NAME`, `DB_USER`, `DB_PASS` | Conexão MySQL; no Compose, o host é `db` |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URL` | Autenticação Google |
| `APP_ORIGIN` | Origem pública exata, incluindo protocolo e porta quando houver |
| `AXIS_SESSION_PATH` | Diretório existente de sessões; em produção, fora da raiz pública |
| `APP_ENV`, `SESSION_COOKIE_SECURE` | Somente para HTTP local: `local` e `false`, respectivamente |

As variáveis precisam chegar ao processo PHP. O Compose atual repassa as de banco
e Google; as demais precisam ser acrescentadas ao ambiente do serviço `app`.
Somente adicioná-las ao `.env` não as injeta no container. Cookies usam Secure por
padrão: mantenha HTTPS em produção e configure a exceção acima apenas para HTTP local.

Confirme que a imagem PHP possui cURL antes de usar o login e a agenda: o Dockerfile
atual instala explicitamente apenas PDO/PDO MySQL.

## Banco de dados

Em **banco novo e vazio**, importe [configurações/backup.sql](configurações/backup.sql).
O Compose cria banco/usuário, mas não importa automaticamente as tabelas.
Depois, aplique uma vez, nesta ordem:

1. [20260916_feedback_autor.sql](migrations/20260916_feedback_autor.sql) — autoria de feedback.
2. [20260917_time_logs_integrity.sql](migrations/20260917_time_logs_integrity.sql) — quarentena de logs inválidos, FKs e validação de segundos.
3. [20260917_feedback_limits.sql](migrations/20260917_feedback_limits.sql) — limite de feedback por conta.

Em instalações existentes, aplique apenas migrations ainda pendentes; não reimporte
o schema, pois ele recria tabelas. Faça backup e pause escritas durante a migration
de integridade: o DDL do MySQL não é integralmente transacional.

## Segurança e comportamento da API

O backend valida acesso às tarefas e registros auxiliares, protege saídas contra XSS,
valida o state OAuth e exige e-mail verificado. Mutações autenticadas usam JSON e
`X-CSRF-Token`, enviado pelo cliente em `static/api-client.js`; agenda e logout usam
POST. Sessões expiram após 24 horas de inatividade ou sete dias de duração total.

Entradas possuem limites, feedback aceita cinco envios por conta/hora e erros
internos retornam mensagem genérica com identificador de correlação. Escritas
agrupadas usam transações e rollback.

A exclusão de conta remove dados e vínculos no banco ativo, preserva tarefas de
terceiros e anonimiza feedbacks identificados. Não remove backups nem revoga o
consentimento no Google.

**Há pendências críticas de segredos/arquivos expostos e de infraestrutura.** Revise
as correções antes de publicar, incluindo as
limitações, resultados dos testes e medidas ainda necessárias.

## Testes

A integração prepara o schema e aplica as migrations automaticamente. Configure
primeiro um **MySQL descartável e vazio**, com `DB_NAME=axis_audit` e as demais
variáveis de conexão; nunca use o banco de produção.

Execute na raiz, em ambiente Linux/container com PHP, PDO MySQL, PDO SQLite, DOM e
cURL. Os testes JavaScript exigem Node.js e Chrome/Edge instalado (`AXIS_CHROME`
permite indicar outro executável).

```bash
npm ci --prefix tests --ignore-scripts
php tests/integration.php
php tests/oauth.php
npm test --prefix tests
php tests/lint.php
```

OAuth usa mocks, sem credenciais ou chamadas reais ao Google.

## Organização do código

| Diretório | Conteúdo |
|---|---|
| `api/`, `auth/` | Endpoints JSON, login e logout |
| `core/`, `config/` | Regras de negócio, segurança, banco e sessões |
| `views/`, `static/`, `assets/` | Telas, JavaScript, CSS e recursos visuais |
| `migrations/`, `tests/` | Evolução do schema e testes de regressão |
