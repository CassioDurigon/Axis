# Axis

Sistema web de tarefas colaborativas com Laravel 13, MySQL e JavaScript.
Reúne organização do trabalho, agenda e acompanhamento individual de tempo.

[Arquitetura](docs/arquitetura.md) · [Manutenção](docs/manutencao.md) · [GPL 3.0](LICENSE)

## Funcionalidades

- Login com Google e leitura de eventos do Google Calendar.
- Tarefas compartilhadas com permissões de dono, editor e leitor.
- Cronômetro e prioridade individuais, tags pessoais e dashboard.
- Perfil, horários de trabalho, lembretes e preferências de notificações.
- Integração opcional com o Redmine para importar chamados e lançar horas por dia.
- Alternância entre temas claro e escuro no menu de perfil, sincronizada entre abas.
- Feedback para a equipe responsável e exclusão de conta com confirmação no perfil.

O compartilhamento exige a mesma organização, validada no backend pelo domínio
organizacional do proprietário. Contas sem organização mantêm tarefas pessoais.
Cada participante registra seu próprio tempo; tags são privadas por usuário.
O Axis não cria, edita ou exclui eventos no Google Calendar.

## Instalação

O Axis usa Laravel 13, Blade, MySQL 8 e Vite. A raiz pública é `public/`. O ambiente de produção tem recursos limitados e funciona sem Docker ou Node.js. Prepare o pacote fora do servidor.

Para desenvolvimento, use um banco local e um cliente OAuth do Google para aplicativos web. Ative a Google Calendar API e cadastre a URI de retorno `http://localhost:8081/auth/auth_google.php`. Em um checkout novo, copie `.env.example` para `.env` e preencha as credenciais. Preserve o `.env` e a chave de instalações existentes.

### Frontend para os dois ambientes de desenvolvimento

Use Node.js 24 e npm na máquina de desenvolvimento ou na integração contínua. Execute na raiz antes de abrir as páginas ou rodar o PHPUnit.

```bash
npm ci
npm run build
```

O Vite lê `resources/js` e `resources/css` e grava arquivos com hash em `public/build`. Para editar com recarga automática, use `npm run dev` em outro terminal enquanto o servidor PHP está em execução. Encerre o Vite ao terminar e confira se `public/hot` desapareceu antes de testar a versão compilada. Gere um novo build após alterações.

### Desenvolvimento sem Docker

Use PHP 8.3 ou superior compatível com o lock, Composer 2, cURL, mbstring, DOM/XML, PDO MySQL e MySQL 8.0.16+ da série 8. Crie um banco e um usuário com acesso a ele. Em uma instalação nova:

```bash
composer install
# Somente em uma instalação nova, com APP_KEY vazia
php artisan key:generate
php artisan migrate
php artisan serve --host=127.0.0.1 --port=8081
```

Abra [http://localhost:8081/](http://localhost:8081/).

### Desenvolvimento opcional com Docker

O `compose.yaml` fornece PHP/Apache e MySQL. No `.env` configure `DB_NAME`, `DB_USER` e uma `DB_PASS` local não vazia antes de subir. O serviço da aplicação usa `DB_HOST=db`. Caso já exista um volume MySQL do Axis, mantenha o nome do projeto Compose e as credenciais do volume. Use explicitamente `-f compose.yaml` se houver um `docker-compose.yml` legado ignorado no checkout.

```bash
docker compose -f compose.yaml build app
docker compose -f compose.yaml run --rm --no-deps app composer install
# Apenas se APP_KEY estiver vazia
docker compose -f compose.yaml run --rm app php artisan key:generate
docker compose -f compose.yaml run --rm app php artisan migrate
docker compose -f compose.yaml up -d
```

Garanta acesso de escrita para o Apache em `storage/` e `bootstrap/cache/`. O Compose monta o checkout e publica portas apenas no loopback. Use `docker compose -f compose.yaml logs -f app` para acompanhar o serviço.

No Docker local, `vendor/` usa um volume próprio para reduzir a latência de leitura no Windows. A instalação do Composer no host fica independente. Execute o comando de instalação acima ao criar o volume e após alterações no `composer.lock`. Gere o frontend na raiz do projeto com `npm ci` e `npm run build`.

#### Erro 403 ao abrir localhost na porta 8081

Se o log mostrar `AH01276` e o Apache procurar o índice em `/var/www/html/`, o contêiner ainda usa a configuração anterior ao Laravel. O `Dockerfile.dev` usa PHP 8.3 e serve `/var/www/html/public`. Com o MySQL local já ativo, atualize somente a aplicação e confira as migrations.

```bash
docker compose -f compose.yaml build app
docker compose -f compose.yaml run --rm --no-deps app composer install
docker compose -f compose.yaml up -d --no-deps app
docker compose -f compose.yaml exec app php artisan migrate
docker compose -f compose.yaml exec app php artisan migrate:status
```

Abra [http://localhost:8081/](http://localhost:8081/). Uma sessão nova redireciona para o login. Preserve o volume do MySQL e mantenha a listagem de diretórios desativada.

### Variáveis

| Variável | Uso |
|---|---|
| `APP_ENV`, `APP_KEY` | Ambiente e chave estável por instalação |
| `APP_URL`, `APP_ORIGIN` | URL base e origem exata, com esquema e porta quando houver |
| `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASS` | MySQL, com suporte também a `DB_DATABASE`, `DB_USERNAME` e `DB_PASSWORD` |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URL` | OAuth. O alias anterior `GOOGLE_REDIRECT_URI` continua aceito |
| `AXIS_TOKEN_KEY` | Chave estável de 32 bytes aleatórios em Base64 com prefixo `base64:`. Obrigatória em produção antes da migração. Em desenvolvimento e testes, se vazia, usa a chave da aplicação. |
| `AXIS_SESSION_PATH` | Opcional, diretório privado gravável pelo PHP. Padrão em `storage/framework/sessions` |
| `SESSION_COOKIE_SECURE` | Secure obrigatório fora de `APP_ENV=local`. Somente HTTP local usa `false` |
| `AXIS_FEEDBACK_EMAIL` | E-mail da conta cadastrada que recebe os feedbacks. Em branco, desativa o envio |
| `AXIS_AUTHOR` | Nome público exibido em Sobre. Use o nome do projeto ou da equipe |
| `REDMINE_BASE_URL` | URL HTTPS do Redmine, incluindo eventual subdiretório. Em branco, oculta a integração. |

### Redmine

1. Aplique as migrations com `php artisan migrate`. Configure, por exemplo, `REDMINE_BASE_URL=https://redmine.exemplo.org` no servidor do Axis. Se usar cache de configuração, refaça-o com `php artisan config:cache`. O servidor precisa alcançar a API REST do Redmine por HTTPS.
2. Em **Meu perfil → Integrações · Redmine**, informe a chave pessoal, teste a conexão e ative a integração. O Axis usa `AXIS_TOKEN_KEY` para proteger a chave. Para mudar de conta ou servidor, resolva os saldos e desvincule os chamados antes da troca.
3. Em **Nova tarefa**, busque pelo número do chamado, revise o título e o link e salve. Em uma tarefa existente, use **Editar** para vincular sem substituir os dados. Cada participante configura o próprio vínculo.
4. Com o cronômetro pausado, use **Editar** para ajustar o tempo da tarefa. Na criação de uma tarefa vinculada, o valor inicial entra no saldo. Acréscimos entram no dia atual e reduções descontam primeiro dos intervalos pendentes mais recentes. Tempo anterior ao vínculo fica apenas no Axis.
5. Clique em **Lançar no Redmine** para pausar e revisar o saldo. Escolha uma atividade do projeto e confirme. A conta precisa ter acesso ao chamado e permissão para registrar horas. Cada dia trabalhado gera um lançamento, no fuso de São Paulo.

O contador mostra o mesmo saldo na lista e nos detalhes da tarefa vinculada. Ele zera quando o Redmine confirma todos os lançamentos. O dashboard mantém o histórico. Cancelar mantém o saldo pausado. Após um erro, as datas confirmadas ficam fora do próximo envio. Se a resposta se perder, reabra a revisão após 30 segundos. O comentário é opcional e segue sem identificadores do Axis. Se o lançamento existir, confirme pelo número do lançamento no Redmine. O Axis verifica conta, chamado, data, atividade e horas antes de baixar o saldo. Só libere o reenvio depois de conferir que o lançamento não existe.

Em **Meu perfil → Integrações · Redmine**, clique no “i” para ver a conexão. Abra **Histórico de tempos** para consultar os lançamentos registrados pelo Axis. O histórico e os vínculos são carregados somente ao abrir a respectiva seção.

Ao sair de uma tarefa, ser removido ou excluir a tarefa, consulte **Meu perfil → Integrações · Redmine → Meus vínculos e saldos**. Ali você pode revisar as horas arquivadas, desvincular chamados sem a chave e descartar um saldo após confirmação. Um envio sem resposta exige conferência na conta e no servidor originais.

Desativar mantém a chave salva. Remover a chave desativa a integração e preserva os vínculos e lançamentos. Nenhuma dessas ações apaga horas no Redmine.

Para testar pausas concorrentes, use exclusivamente um MySQL 8 descartável com acesso a `performance_schema.data_lock_waits`. Em `APP_ENV=testing` e `DB_NAME=axis_clock_test`, aplique as migrations em um banco vazio e execute `php tests/concurrent-clock.php`. O teste cria dados fictícios e não acessa o Redmine.

### Banco de dados

As [migrations](database/migrations) criam o esquema e adotam tabelas de instalações anteriores. Faça backup e ensaie a migração em uma cópia isolada antes de atualizar uma instalação com dados. A partir da 6.3.1, confira duplicidades de e-mail e identificador Google antes da migração. Preserve a chave usada para cifrar os tokens em todos os deploys e restaurações.

## Segurança e comportamento da API

O backend valida acesso às tarefas e registros auxiliares, protege saídas contra XSS,
valida o state OAuth e exige e-mail verificado. O login recorrente exige o mesmo identificador Google. A coincidência de e-mail não transfere a conta. Mutações autenticadas usam JSON e
`X-CSRF-Token`, enviado pelo cliente em `resources/js/shared/api-client.js`; agenda e logout usam
POST. Sessões expiram após 24 horas de inatividade ou sete dias de duração total.

Entradas possuem limites, feedback aceita cinco envios por conta/hora e erros
internos retornam mensagem genérica com identificador de correlação. Escritas
agrupadas usam transações e rollback.

A exclusão de conta remove dados e vínculos no banco ativo, preserva tarefas de
terceiros e anonimiza feedbacks identificados. Não remove backups nem revoga o
consentimento no Google.

## Publicação no GitHub

Versione o código, `.env.example` e os arquivos de lock. Deixe fora os ambientes privados, arquivos de sessão, dumps, chaves, logs, caches e dependências instaladas. Antes de abrir o acesso ao repositório, revise as branches, tags, histórico, artefatos e pendências de segurança. O `.gitignore` não remove arquivos já rastreados. Se um segredo foi publicado, revogue-o na origem e siga o [procedimento do GitHub](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/removing-sensitive-data-from-a-repository).

## Testes

Prepare o frontend com `npm ci` e `npm run build`. Para a integração, configure `.env.testing` com conexão exclusiva a um MySQL descartável e banco vazio `axis_test`. Não rode no ambiente de uso. O PHPUnit exige esse nome e ausência de usuários antes de criar os dados sintéticos. Os testes HTTP usam o Laravel e simulam o OAuth Google. A agenda é testada com tarefas locais e um transporte Google simulado. Valide consentimento e eventos do Google real em homologação.

```bash
composer install
php artisan config:clear
php artisan migrate --env=testing
composer test
```

Para validar a atualização, em outro banco vazio e descartável chamado `axis_upgrade_test`, com as demais variáveis de conexão de teste definidas no processo:

```bash
APP_ENV=testing DB_NAME=axis_upgrade_test php tests/upgrade.php
```

O teste deixa os dados sintéticos nesse banco para inspeção. Use uma nova base vazia em outra execução. Para os testes de interface, use Node.js 24 e Chrome/Edge instalado. `AXIS_CHROME` permite indicar o executável.

```bash
npm ci
npm test
```

## Licença

O Axis é distribuído sob a [GNU General Public License, versão 3](LICENSE) (`GPL-3.0-only`). As dependências mantêm suas respectivas licenças.
