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

## Ambientes (local e produção)

Para puxar os ajustes em produção, primeiro deve ser acessada a pasta do sistema:
cd /var/www/axis

Então puxar as alterações do git:
git pull origin main

## Contexto para manutenção com IA

Este README é o ponto de entrada de contexto do Axis: descreve a arquitetura,
as regras e onde implementar mudanças. Enviá-lo sozinho a uma IA de chat ajuda
a entender e planejar o trabalho, mas **não substitui o código atual**. Para
produzir alterações corretas, envie também os arquivos relacionados à mudança,
o schema/migrations quando houver impacto no banco e os erros ou passos de
reprodução. Não envie credenciais, tokens, arquivos de sessão ou dados pessoais.
Não é necessário manter um segundo documento de contexto para as regras abaixo.

### Regras de manutenção

- **Nunca alterar automaticamente `config/version.php`.** O mantenedor ajusta
  a versão e suas notas manualmente, inclusive ao publicar estas melhorias.
- Preservar alterações locais do mantenedor e o conteúdo existente deste README;
  complementar a documentação quando o comportamento mudar.
- Manter PHP, JavaScript e CSS sem frameworks e sem etapa obrigatória de build.
  Node/Playwright são ferramentas de teste, não dependências da aplicação servida.
- Idioma da interface: português brasileiro. Banco/PHP usam
  `America/Sao_Paulo` / `-03:00`; datas exibidas no navegador usam o horário local.
- Validar permissões e entradas no servidor. Ocultar controles na interface não
  é autorização. Preservar CSRF, transações, sanitização de URLs e saída segura.
- Não remover ou renomear tabelas/colunas sem uma migration explícita. Não executar
  testes que preparam ou recriam schema no banco de uso real.
- Não publicar mudanças, enviar mensagens ou alterar credenciais como efeito
  indireto de uma edição de interface.

### Mapa dos fluxos e arquivos

| Fluxo | Arquivos e responsabilidades |
|---|---|
| Entrada | `index.php` encaminha à aplicação; `views/index.php` exige sessão e injeta tarefas, tags e ID do usuário no JavaScript |
| Login Google | `auth/start_google.php`, `auth/auth_google.php`, `auth/google_oauth.php`: state, troca de código, identidade verificada e criação/vínculo da conta |
| Configuração inicial | Conta nova segue a `views/onboarding.php`; `static/onboarding.js` salva os horários e abre a visita guiada |
| Aplicação | `static/app.js`: `AppState`, `TaskManager`, `TaskUI`, `ModalUI`, `SyncService`, dashboard, agenda e notificações |
| Dados de tarefas | `api/get_tarefas.php` lê tarefas/tags; `core/sync.php` recebe `novas`, `editadas`, `deletadas` e `time_logs` |
| Prioridade por posição | `static/task-order.js`, `api/reorder_tasks.php` e `core/task_order.php`: arraste, botões, teclado e persistência individual da ordem |
| Perfil | `views/perfil.php`, `static/perfil.js`, `api/api_perfil.php`: nome, tags, lembretes, horários, alertas e exclusão |
| Editor semanal | `static/schedule-editor.js`: componente compartilhado pelo perfil e onboarding |
| Visita guiada | `static/tour.js`, `api/tour.php`: sete etapas com caixas de informação; pode ser reaberta pelo perfil |
| Agenda | `api/api_agenda.php` consulta Google Calendar; `AgendaService`/`AgendaUI` apresentam os eventos |
| Colaboração | `api/api_colaboradores.php` busca pessoas; `core/participantes.php` valida domínio e permissões |
| Segurança | `core/security.php`, `core/input_limits.php`, `core/http_limits.php`, `core/output.php`, `config/session_config.php` |
| Aparência | `static/global.css` define variáveis/reset; `static/app.css` contém estilos anteriores; `static/experience.css`, carregado por último em tarefas, perfil, onboarding e sobre, ajusta mobile, editor e guia |

### Modelo de dados e invariantes

- `usuarios`: identidade Google, nome/foto, domínio organizacional, tokens e
  antecedências de agenda. Tokens devem permanecer no servidor.
- `tarefas`: proprietário, título, descrição, status, link, prazo, conclusão e
  prioridade legada. Status usados: `Pendente`, `Em andamento`,
  `Aguardando terceiro` e `Concluída`.
- `tarefa_participantes`: vínculo por tarefa/usuário, permissão (`dono`,
  `editor`, `leitor`), `prioridade_pessoal`, `tempo_pessoal`,
  `timer_status` e `timer_last_start`. A criação de tarefa inclui o vínculo
  do proprietário. Uma tarefa compartilhada tem conteúdo comum e metadados
  individuais; reordenar não muda a prioridade dos colegas.
- `tarefa_time_logs`: registros de tempo por usuário/tarefa, usados nos totais
  diários/semanais. O cronômetro exibe segundos acumulados mais o intervalo desde
  o início quando está rodando. Evitar duplicar logs ao sincronizar.
- `tags` e `tarefa_tags`: categorias pessoais e vínculos. Atualizar tags
  existentes preservando IDs, para não desfazer vínculos de tarefas.
- `horarios_trabalho`: dia da semana de 0 (domingo) a 6 (sábado), início e fim
  em `HH:MM`. Cada linha representa uma faixa no mesmo dia.
- `lembretes`: título, frequência, unidade, estado e último disparo.
  Lembretes e alertas são verificados pelo navegador com a aplicação aberta;
  não representam um serviço de notificações em segundo plano.

### Contratos das melhorias de experiência

**Ordenação:** o campo de prioridade é somente leitura. Novas tarefas recebem
a prioridade 1; ao salvar, a criação e a renumeração das demais prioridades do
criador ocorrem na mesma transação, preservando a ordem anterior e as prioridades
dos colegas. O servidor devolve as posições atualizadas para a lista.
A alça ⠿ aceita mouse/toque; as setas
visíveis e ↑/↓ com foco na alça oferecem alternativas sem arraste. Reordenar
ativa a ordenação crescente por prioridade. O cliente envia
`POST api/reorder_tasks.php` com `{"ids":[3,1,2]}`, contendo os IDs visíveis na
ordem desejada. O servidor verifica participação, rejeita duplicatas e IDs
inválidos, preserva as posições relativas das tarefas ocultas e renumera as
prioridades pessoais sequencialmente em uma transação. O limite por pedido é
5.000 IDs. A resposta traz `prioridades`, mapa de ID para posição. Falhas não
aplicam uma ordem otimista no cliente. Tarefas ainda sem ID do servidor aguardam
a sincronização antes de serem reordenadas. Não há alteração de schema.

A sequência persistida inclui somente tarefas cujo status não está marcado como fechado,
independentemente dos filtros de tags, busca ou outros status. Concluídas visíveis
não têm controles de movimentação. A sincronização também normaliza a sequência
ativa do usuário ao concluir ou reabrir tarefas; a reabertura usa a prioridade
pessoal anterior. Prioridades antigas repetidas ou com lacunas são corrigidas
nessas operações, com desempate por ID decrescente, igual ao frontend. A resposta
atualiza inclusive as prioridades das tarefas ativas ocultas. Nenhuma dessas
renumerações individuais altera as prioridades dos outros participantes.
Tarefas legadas do proprietário sem vínculo em `tarefa_participantes` recebem
esse vínculo na mesma transação da ordenação/sincronização, somente para o usuário
atual. A leitura periódica da interface usa `prioridade_exibicao`, que contém a
prioridade pessoal, em vez de sobrescrevê-la com a prioridade legada da tarefa.

**Status configuráveis:** em Perfil → Meus status de tarefas, cada usuário pode
criar, renomear e excluir seus status, e marcar quais são fechados. As setas no
perfil alteram a ordem; ao salvar, essa ordem é usada nos dropdowns das tarefas.
O seletor de cor em cada cartão oferece oito cores pastéis. A cor é salva com
o status e aparece nas tarefas e no dashboard, inclusive para colaboradores.
Depois da migration de status, execute também
[20260929_status_cores.sql](migrations/20260929_status_cores.sql) antes de publicar
o código de cores. Ela preserva a paleta anterior e as escolhas em reexecuções.
Os quatro
status anteriores são criados por padrão para usuários existentes e novos;
somente `Concluída` começa fechado. O catálogo aceita de 1 a 30 status, com nomes
de 1 a 50 caracteres Unicode, sem caracteres de controle e sem duplicatas
(ignorando diferenças de maiúsculas e acentos). Deve existir pelo menos um aberto.
Status em uso não podem ser excluídos, incluindo uso por tarefas fechadas.
Renomear mantém os vínculos; trocar aberto/fechado ajusta datas de conclusão e
renumera as prioridades afetadas dentro da mesma transação.

Tarefas compartilhadas usam o catálogo do proprietário. Editores podem escolher
entre esses status; leitores não podem mudar o status. A classificação fechado
vale para todos os participantes, mas suas ordens relativas continuam individuais.
Filtros, seletores, dashboard, agenda e prioridades usam essa classificação,
independentemente do nome. Feedbacks novos usam o primeiro status aberto do admin.

Antes de publicar esta funcionalidade, com backup e escritas pausadas, execute
[20260929_status_personalizados.sql](migrations/20260929_status_personalizados.sql)
no MySQL 8. A migration cria `usuario_status`, preserva nomes legados e pode ser
reexecutada sem restaurar padrões que o usuário já removeu. Foi aplicada ao banco
local. Não modifica `config/version.php`.

**Horários:** ambos os formulários permitem adicionar/remover faixas por dia e
copiar um dia para destinos explicitamente selecionados. Copiar substitui as
faixas dos destinos. Dias sem faixas são folgas; a semana completamente vazia
mantém o comportamento anterior de notificações sem restrição de expediente.
Até 28 faixas por semana, sem sobreposição no mesmo dia; intervalos adjacentes
são aceitos. Início deve ser anterior ao fim. Turnos que atravessam a meia-noite
precisam ser representados em dias separados, dentro do formato `00:00–23:59`.
Cliente e servidor validam os horários. O POST do perfil pode ser parcial;
onboarding envia somente `horarios`, preservando as demais preferências.
No perfil, os dias aparecem recolhidos com um resumo das faixas; clique em um
dia para expandir sua edição. Os resumos acompanham alterações e cópias.

**Guia inicial:** a criação de conta marca `axis_tour_pending` na sessão PHP.
Após salvar o onboarding, o usuário abre a aplicação com `?tour=1`. A aplicação
também abre o guia quando a sessão indica pendência. As caixas apresentam tarefas,
prioridades, cronômetro/colaboração, filtros, dashboard, agenda e perfil.
Conclusão, “Agora não” ou Escape encerram o guia e avisam o servidor por POST
com CSRF. A marca pertence à sessão, não é um histórico persistente entre
dispositivos; sair antes de concluir e iniciar outra sessão não recupera progresso.
No cabeçalho do perfil, “Conheça o Axis” reabre todas as etapas sem apagar dados
ou refazer a configuração de horários.
O mesmo acesso está disponível nos cabeçalhos da aplicação principal
(tarefas, dashboard e agenda) e da página Sobre.

**Mobile:** até 768px, navegação inferior, tarefas em cartões com cronômetro,
status, prazo, equipe e links acessíveis; formulários/modais adaptados e controles
de toque maiores. Dashboard e agenda passam a uma coluna em telas menores.
O tema continua em `localStorage.axis_theme`. Filtros e última aba também são
preferências locais; os dados de tarefas e perfil vêm do servidor.

### Como pedir uma alteração em um chat

Envie este README e descreva o resultado esperado, a tela, o comportamento atual
e como reproduzir. Inclua os arquivos do fluxo correspondente na tabela acima.
Para interface, envie a view, seus scripts e os três CSS compartilhados; para
persistência/permissões, inclua o endpoint, os auxiliares de segurança e o schema.
Peça à IA para solicitar arquivos faltantes em vez de inventar estruturas.
Reforce: “Não altere version.php e preserve minhas alterações locais”.

Os diretórios `tests/`, `migrations/`, `configurações/` e os arquivos Docker
estão ignorados no checkout atual. Uma cópia obtida somente pelo Git pode não
conter esses materiais, embora estejam referenciados nas instruções anteriores.
Verifique sua disponibilidade antes de executar setup/testes; obtenha do mantenedor
os arquivos necessários sem incluir segredos.

### Verificação das melhorias

Além dos testes anteriores, o ambiente local inclui:

```bash
node tests/experience.cjs
php tests/schedule-limits.php
php tests/sync-limits.php
php tests/task-order.php
```

O teste de experiência usa o HTML real, JavaScript/CSS reais e respostas simuladas
de API no Chrome. Verifica arraste, teclado, botões, falha de salvamento, visita
guiada, cópia/validação de horários e layouts de 320/390/768/1280px.
Não substitui a integração com MySQL nem a conferência em um celular físico.
O teste de limites valida faixas inválidas/sobrepostas, folgas, faixas adjacentes
e prioridades superiores a 99. Antes de publicar, conferir também a persistência
após recarregar e a independência da ordem entre dois participantes.
O teste `task-order.php` exercita a função de persistência em
`core/task_order.php` no MySQL com tabelas temporárias da conexão, que ocultam os
nomes reais sem ler ou alterar tarefas existentes. Confere isolamento entre
participantes, posições ocultas, preservação de tempo, rejeições, rollback e
listas com mais de 99 tarefas.

### Contexto incorporado do documento anterior

As informações abaixo consolidam `configurações/contexto_axis.md` para permitir
sua remoção posterior pelo mantenedor, sem depender dele para manutenção:

- A proposta do Axis é “Sincronia em vez de caos”; o visual usa superfícies
  translúcidas, temas claro/escuro, Inter/Poppins e ícones Font Awesome 6.4.0.
- O ambiente de produção foi documentado como servidor Linux com Nginx, PHP-FPM, MySQL e HTTPS, em `https://axis.example.com`. O callback registrado
  no documento é `https://axis.example.com/auth/auth_google.php`. São referências
  do ambiente documentado, a confirmar com o mantenedor antes de mudar deploy.
  Docker/Apache refere-se ao ambiente local.
- A configuração atual obtém credenciais por variáveis de ambiente
  (`config/config_google.php` e `config/db_connect.php`); no Nginx/PHP-FPM, elas
  podem ser repassadas por configuração do serviço/`fastcgi_param`. Nunca inserir
  os valores de credenciais neste README.
- O documento anterior registrava o app Google Cloud publicado e o domínio
  verificado. Esse estado e a classificação dos escopos precisam ser conferidos
  no Console Google quando necessário; não se deve inferir a aprovação atual
  somente a partir desse registro.
- `config/version.php` contém `AXIS_VERSION` e notas de release;
  `api/check_version.php` alimenta o polling de atualização.
  `views/sobre.php` apresenta versão/notas e recebe feedback, encaminhado por
  `api/feedback.php` como tarefa administrativa. `views/politica.php` contém a
  política de privacidade.
- O dono controla a tarefa e não pode sair dela: deve excluí-la. Editores alteram
  descrição/status; leitores consultam o conteúdo. Ambos podem controlar seu
  tempo, tags e prioridade individuais. Um colaborador pode sair em
  Abrir tarefa → Editar → remover seu próprio avatar → Salvar. O backend valida
  o conjunto de participantes; ninguém pode se promover ou remover terceiros
  sem autorização.
- Colunas globais antigas de tempo em `tarefas` são legadas. No frontend, usar
  `meu_tempo`, `meu_timer_status` e `meu_timer_last_start`, nunca assumir que
  `tempo_total` ou `timer_status` da tarefa representam o tempo individual.
  Avatares Google devem preservar `referrerpolicy="no-referrer"`.
- `NotificationService` centraliza os alertas e consulta
  `getCurrentWorkShift()`. Fora das faixas, silencia alertas; sem horários,
  mantém a exceção de expediente livre. O header indica trabalho/descanso.
  Lembretes recorrentes são calculados em relação ao início do turno, e alertas
  da agenda usam as antecedências configuradas no perfil. A agenda diferencia
  eventos “Agora” de eventos “Em X min”.
- `api/api_lembretes.php` mantém operações sobre lembretes. A busca de
  colaboradores exige o mesmo domínio organizacional; contas em provedores
  públicos sem organização não recebem candidatos. Tags são definidas no perfil,
  vinculadas no modal de tarefas e filtradas pelo usuário no backend.
