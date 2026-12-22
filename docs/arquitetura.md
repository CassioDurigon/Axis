# Arquitetura do Axis

## Recomendação

Manter **um monólito modular em Laravel 13**, com Blade, JavaScript por funcionalidade e MySQL 8. Um único deploy em Nginx e PHP-FPM 8.3 atende à máquina de produção. A criação de uma tarefa, o vínculo do dono, as tags e a reordenação continuam na mesma transação. O desenho dispensa Redis, workers, Docker e compilação de frontend no servidor.

As 27 rotas atuais em [routes/web.php](../routes/web.php) formam o contrato de compatibilidade. Os caminhos com `.php` continuam disponíveis para o navegador, os favoritos e o callback cadastrado no Google.

## Revisão do sistema atual

| Área | Situação observada | Direção recomendada |
|---|---|---|
| Identidade e sessão | `AuthController`, `GoogleLogin` e `AxisSession` tratam OAuth, vínculo de conta, expiração e revogação após exclusão. `RequireUser` verifica JSON, origem e CSRF. | Manter uma política compartilhada e testar todos os verbos protegidos. Separar expiração do Axis de reautorização do Google. |
| Tarefas e colaboração | `TaskSync` reúne criação, edição, exclusão, tags, participantes e tempo. `Input` mistura validação de campos, limites e consultas de autorização. | Extrair ações de escrita e regras de acesso. Manter a transação e a ordem de locks sob responsabilidade de `TaskSync`. |
| Prioridade, status e cronômetro | O catálogo pertence ao dono. Ordem, tags, tempo e cronômetro pertencem ao participante. O dashboard combina os registros recentes com o total legado. | Preservar as duas perspectivas em testes. Documentar separadamente o significado de prioridade global e prioridade pessoal antes de alterar indicadores. |
| Perfil, horários e onboarding | A atualização parcial preserva os demais campos. O editor semanal já é compartilhado. Guia e preferências têm durações diferentes. | Separar ações de horários, lembretes e exclusão. Manter a pendência do guia na sessão e as preferências no navegador. |
| Agenda e alertas | `Calendar` reúne dados locais e externos, `CalendarTransport` limita respostas e chamadas paralelas. O navegador consulta alertas a cada 30 segundos. | Medir custo e latência. Compartilhar consultas simultâneas do mesmo período. Na evolução do cache, guardar apenas dados estáveis e recalcular horários relativos. |
| Notificações | `DailyReminders` conta dias com expediente no servidor. O navegador exige permissão e consulta os vencimentos durante o turno. | Preservar o bloqueio por conta para coordenar abas e edições de perfil. |
| Feedback e versão | Sobre envia feedback para uma tarefa administrativa com limite por conta. A versão continua manual em `config/version.php`. | Manter o feedback isolado do código de tarefas. Publicar o manifesto do Vite e os arquivos com hash na mesma versão do código. |
| Interface e tema | O Vite compila CSS por componente e módulos ES por tela. Blade fornece HTML e os dados iniciais em JSON. | Manter a paleta compartilhada, testar teclado e toque e preservar o tema antes da primeira pintura. |
| Dados e operação | Predominam SQL parametrizado e Query Builder, com migrations que atendem instalações antigas. | Conservar consultas em lote. Usar planos de execução e métricas reais antes de criar índices ou substituir SQL por ORM. |

### Ajustes já aplicados nesta revisão

- `theme.js` lê `axis_theme` antes dos estilos nas sete telas Blade. O atributo `data-theme` fica no elemento `html`. A escolha explícita entre claro e escuro persiste, acompanha outras abas e funciona na página atual se o navegador bloquear o armazenamento. O padrão continua claro. As cores de tags selecionadas vêm dos dados, as demais superfícies usam variáveis CSS.
- `feedback.js` é carregado somente em Sobre. A página deixou de iniciar os temporizadores, consultas de perfil e agenda e pedidos de permissão de notificações da aplicação principal.
- A agenda compartilha a promessa de requisições simultâneas do mesmo intervalo dentro da aba. A consulta é liberada ao terminar, inclusive em erro. A expiração da autorização Google mantém a sessão local.
- `tasks/sync.js` congela o JSON e uma chave aleatória por lote. A fila em memória reenvia ambos a cada tentativa. Cada registro de tempo entra em um único lote. O polling aguarda a fila esvaziar e tarefas novas aguardam o ID definitivo para aceitar outras ações.
- `TaskSync` bloqueia os usuários em ordem e procura o recibo por conta e chave dentro da transação. Uma repetição devolve os mesmos IDs e lê as prioridades atuais. Uma chave reaproveitada com conteúdo diferente recebe HTTP 409. A transação confirma o recibo junto com os dados, inclusive em lotes mistos. O recibo guarda o hash e os IDs até a exclusão da conta, sem texto das tarefas ou cópia da lista de prioridades.
- `DailyReminders` calcula a próxima data com a grade semanal do perfil em São Paulo. O dia inicial fica fora da contagem e turnos no mesmo dia contam uma vez. O navegador usa `proximo_dia` para evitar chamadas antes do vencimento. A ação `claim_days` em `/api/api_lembretes.php` confere expediente e lembretes ativos e grava `ultimo_disparo` sob bloqueio por conta. Duas abas recebem no máximo uma autorização por ocorrência. Se a resposta se perder após a confirmação, o navegador pode deixar de exibir o aviso.

## Organização proposta

O mapa abaixo descreve o destino da refatoração. Criar diretórios apenas ao mover implementações com testes.

| Módulo | Responsabilidade e interfaces |
|---|---|
| `app/Modules/Identity` | Login, vínculo Google e exclusão de conta. A exclusão coordena as operações dos demais módulos em transação. |
| `app/Modules/Tasks` | Consultas, sincronização, permissões, compartilhamento, status, tags por tarefa e ordenação. |
| `app/Modules/TimeTracking` | Início e pausa, ajuste manual e registro de tempo por participante. |
| `app/Modules/Profile` | Preferências, horários, tags pessoais, lembretes e onboarding. |
| `app/Modules/Calendar` | Intervalos, integração Google somente leitura e composição dos eventos. |
| `app/Modules/Reporting` | Consultas de leitura para dashboard e indicadores. |
| `app/Modules/Feedback` | Limite de envios e criação de tarefa administrativa pela ação de criação de tarefas. |

Os controllers em `app/Http/Controllers` recebem a requisição, chamam uma ação ou consulta e devolvem Blade ou JSON. A primeira divisão pode ser feita movendo agenda, dashboard e colaboradores para controllers próprios, conservando as URLs. Validadores de formato ficam junto à entrada HTTP. Permissões e invariantes precisam ser verificadas dentro das ações, inclusive durante escritas concorrentes. Uma operação que altera dados de vários módulos usa a mesma conexão MySQL.

O estado da lista fica em `resources/js/state.js`. Os eventos são registrados pelos módulos. `resources/css/app.css` e `auth.css` preservam a ordem da cascata com importações. O CSS atual mantém os dois temas. Usar [Vite](https://laravel.com/docs/13.x/vite) resolve a compilação e o versionamento. Uma migração para classes utilitárias do [Tailwind](https://tailwindcss.com/docs/installation/using-vite) exigiria revisar a marcação e os estilos dos componentes.

## Sequência de implementação

1. **Isolar permissões e gravações.** Separar validação de entrada de autorização. Extrair criação, edição e registros de tempo, mantendo o contrato de `/core/sync.php`. Testar dono, editor, leitor, saída voluntária e rollback com dois participantes.
2. **Reduzir o custo das leituras.** Medir latência, bytes transferidos, chamadas ao Google e memória por processo PHP. Hoje a lista inteira é consultada a cada minuto e comparada no navegador. Avaliar revisão de dados por usuário, incluindo mudanças compartilhadas e revogação de acesso. Impedir que caches misturem usuários ou atrasem alterações de permissão.
3. **Validar a interface a cada mudança.** Testar os temas em 320, 390, 768 e 1280 px, incluindo campos, filtros, gráficos e estados vazios. Rodar `npm test` para conferir os módulos e as páginas compiladas.

A validação local usa MySQL descartável, PHPUnit e Chrome. Login e agenda usam respostas simuladas do Google. Dimensionamento do servidor, migração sobre uma cópia representativa e integração com as credenciais reais exigem validação em homologação.
