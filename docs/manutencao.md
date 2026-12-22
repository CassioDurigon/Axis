# Guia de manutenção do Axis

Versões e notas são mantidas manualmente em `config/version.php`. O frontend e o backend devem ser publicados a partir da mesma revisão. As migrations ficam em `database/migrations` e os testes de integração usam bancos descartáveis.

## Mapa dos fluxos e arquivos

| Fluxo | Arquivos e responsabilidades |
|---|---|
| Entrada | `public/index.php`, `bootstrap/app.php` e `routes/web.php` inicializam o Laravel e registram os caminhos históricos |
| Login Google | `AuthController`, `GoogleLogin` e `AxisSession` tratam state, identidade verificada, conta e sessão |
| Tarefas | `TaskController`, `TaskList` e `TaskSync` leem e sincronizam novas, editadas, deletadas e registros de tempo |
| Ordenação e compartilhamento | `app/Domain/TaskOrder.php`, `TaskStatus.php` e `Participants.php` validam papéis, organização, catálogos e prioridades |
| Perfil e feedback | `ProfileController`, `Profile` e `Feedback` mantêm perfil, horários, tags, lembretes, conta e visita guiada |
| Dashboard e agenda | `Dashboard` e `Calendar` consultam o MySQL e a agenda Google em modo leitura |
| Segurança | `app/Http/Middleware/`, `app/Http/ApiException.php` e `app/Domain/Input.php` tratam sessão, JSON, origem, CSRF e limites |
| Configuração | `config/laravel/` é carregado pelo framework. `config/version.php` é mantido separadamente |
| Interface | `resources/views/*.blade.php` e `public/assets/` contêm telas e imagens |
| Cliente | `resources/js/app.js` inicia a tela principal. `tasks/` separa lista, modal, permissões, ações, ordenação e sincronização |
| Agenda e notificações | `resources/js/agenda.js`, `notifications.js` e `app/Services/DailyReminders.php` tratam eventos e avisos |
| Preferências e feedback | `resources/js/theme.js` inicia o tema antes dos estilos. `shared/preferences.js` guarda filtros e aba. Sobre carrega `feedback.js` |
| Componentes | `resources/js/shared/` contém o cliente HTTP, o editor de horários e a renderização segura. `profile/` reúne os controles de perfil |
| Aparência | `resources/css/app.css` e `auth.css` importam as folhas por funcionalidade. `global.css` define a paleta, a tipografia e o reset |

Os controllers estão em `app/Http/Controllers/` e os serviços em `app/Services/`. Consultas com locks e operações em lote usam o PDO da conexão Laravel dentro de transações do framework.

## Modelo de dados e invariantes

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
- `sync_receipts` guarda por usuário a chave do lote, o hash e o mapa de IDs gerados. A exclusão da conta remove os recibos.
- `lembretes`: título, frequência, unidade, estado e último disparo.
  Lembretes e alertas são verificados pelo navegador com a aplicação aberta;
  não representam um serviço de notificações em segundo plano.

## Comportamento da interface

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
As migrations Laravel preservam a paleta anterior e as escolhas existentes.
Os quatro status anteriores são criados por padrão para usuários existentes e novos;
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

**Guia inicial:** a criação de conta marca `axis_tour_pending` na sessão Laravel.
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
O interruptor no menu de perfil indica o tema ativo pelo texto, pelo ícone e pela posição do controle. O tema é aplicado por `resources/js/theme.js` nas sete telas e sincronizado entre abas. A escolha continua em `localStorage.axis_theme`. Filtros e última aba também são
preferências locais; os dados de tarefas e perfil vêm do servidor.

## Reenvio de alterações e lembretes

O cliente cria uma chave `Idempotency-Key` por lote enviado a `/core/sync.php`. Se a conexão cair, a aba repete a mesma chave e o mesmo corpo. Uma nova ação ganha outra chave, inclusive quando o tempo lançado é igual. Para clientes antigos, o endpoint ainda aceita requisições sem chave, sem garantia de deduplicação. A fila fica na memória da aba até a confirmação. Fechar ou recarregar a página pode perder alterações ainda não enviadas.

**Dias de expediente** contam a partir do dia seguinte à criação ou ao último aviso. Com expediente de segunda a sexta, um lembrete de dois dias criado na sexta vence na terça. Duas faixas na segunda contam uma única vez. Sem expediente configurado, a contagem fica suspensa. O sistema usa a grade semanal atual e não consulta feriados. O Axis precisa estar aberto com permissão de notificação. Se o prazo passar, o próximo turno com a página aberta gera um único aviso e inicia um novo ciclo. Salvar outro campo do perfil mantém o ciclo.

## Verificação das melhorias

O teste de experiência usa o HTML real, JavaScript/CSS reais e respostas simuladas
de API no Chrome. Verifica arraste, teclado, botões, falha de salvamento, visita
guiada, cópia/validação de horários e layouts de 320/390/768/1280px.
Não substitui a integração com MySQL nem a conferência em um celular físico.
O PHPUnit cobre os contratos HTTP, permissões e persistência. Confira também a independência da ordem entre participantes e o comportamento após recarregar em um celular físico.

## Colaboração, tempo e integração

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
  Lembretes em minutos e horas usam o início do turno. Os de dias contam apenas dias com expediente, em `America/Sao_Paulo`. A agenda usa as antecedências do perfil. A agenda diferencia
  eventos “Agora” de eventos “Em X min”.
- `api/api_lembretes.php` mantém operações sobre lembretes. A busca de
  colaboradores exige o mesmo domínio organizacional; contas em provedores
  públicos sem organização não recebem candidatos. Tags são definidas no perfil,
  vinculadas no modal de tarefas e filtradas pelo usuário no backend.
