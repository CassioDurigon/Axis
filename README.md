# Axis

Sistema web de gerenciamento colaborativo de tarefas, desenvolvido com PHP vanilla, MySQL e JavaScript vanilla. O Axis foi criado com a proposta de manter a equipe em sincronia, combinando tarefas, agenda, lembretes, colaboração e acompanhamento individual de tempo.

## Sumário

- [Visão geral](#visão-geral)
- [Tecnologias](#tecnologias)
- [Pré-requisitos](#pré-requisitos)
- [Configuração rápida com Docker](#configuração-rápida-com-docker)
- [Configuração do Google OAuth](#configuração-do-google-oauth)
- [Banco de dados](#banco-de-dados)
- [Estrutura do projeto](#estrutura-do-projeto)
- [Funcionalidades e regras de negócio](#funcionalidades-e-regras-de-negócio)
- [API](#api)
- [Desenvolvimento sem Docker](#desenvolvimento-sem-docker)
- [Produção](#produção)
- [Segurança e manutenção](#segurança-e-manutenção)
- [Solução de problemas](#solução-de-problemas)

## Visão geral

O Axis oferece:

- autenticação com Google;
- gerenciamento de tarefas e participantes;
- permissões de dono, editor e leitor;
- cronômetro de trabalho individual por tarefa;
- agenda local integrada à leitura de eventos do Google Calendar;
- lembretes recorrentes condicionados à jornada de trabalho;
- tags pessoais para organização das tarefas;
- perfil, horários de trabalho e preferências de notificações;
- sincronização de alterações por fila e atualização periódica;
- interface responsiva com JavaScript e CSS sem framework de frontend.

O Google Calendar é usado somente para leitura. O sistema não cria, edita ou remove eventos na conta do usuário.

## Tecnologias

- PHP 8.2 com Apache;
- MySQL 8.0;
- PDO com `pdo_mysql`;
- JavaScript vanilla modular;
- HTML e CSS vanilla;
- Docker e Docker Compose;
- Google OAuth 2.0 e Google Calendar API;
- Font Awesome 6.4.0 para ícones.

## Pré-requisitos

Para a execução recomendada:

- Docker Desktop com Docker Compose;
- uma credencial OAuth 2.0 do Google para aplicação web;
- portas `8081` e `3306` disponíveis, ou ajustes equivalentes no `docker-compose.yml`.

## Configuração rápida com Docker

1. Clone o repositório e entre na pasta do projeto:

   ```bash
   git clone <url-do-repositorio>
   cd Axis
   ```

2. Crie o arquivo `.env` a partir do modelo:

   ```bash
   cp .env.example .env
   ```

   No PowerShell, use:

   ```powershell
   Copy-Item .env.example .env
   ```

3. Edite `.env` e informe valores reais:

   ```dotenv
   DB_NAME=axis_banco
   DB_USER=axis_user
   DB_PASS=uma_senha_forte
   GOOGLE_CLIENT_ID=seu_client_id.apps.googleusercontent.com
   GOOGLE_CLIENT_SECRET=seu_client_secret
   GOOGLE_REDIRECT_URL=http://localhost:8081/auth/auth_google.php
   ```

   `DB_HOST` deve permanecer como `db` quando a aplicação estiver rodando pelo Compose.

4. Suba os serviços:

   ```bash
   docker compose up --build -d
   ```

5. Abra a aplicação em [http://localhost:8081](http://localhost:8081).

6. Para acompanhar os logs:

   ```bash
   docker compose logs -f app
   ```

7. Para parar os containers sem remover os dados do MySQL:

   ```bash
   docker compose down
   ```

   Para remover também o volume persistente do banco, use `docker compose down -v`. Essa operação apaga os dados armazenados no volume `db_data`.

## Configuração do Google OAuth

No Google Cloud Console:

1. Crie ou selecione um projeto.
2. Ative a Google Calendar API.
3. Configure a tela de consentimento OAuth.
4. Crie uma credencial do tipo **ID do cliente OAuth**, aplicação web.
5. Adicione a URI de redirecionamento correspondente ao ambiente:

   ```text
   http://localhost:8081/auth/auth_google.php
   ```

6. Copie o Client ID e o Client Secret para `.env`.

Em produção, registre a URI HTTPS pública, por exemplo:

```text
https://axis.example.com/auth/auth_google.php
```

O arquivo `config/config_google.php` lê as variáveis `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` e `GOOGLE_REDIRECT_URL` do ambiente. Não versionar credenciais, tokens ou arquivos JSON de clientes OAuth.

## Banco de dados

O container `db` cria automaticamente o banco e o usuário definidos no `.env`. O volume Docker `db_data` mantém os dados entre reinicializações.

O dump de referência está em `configurações/backup.sql`. Para importar o schema em um banco recém-criado:

```bash
docker compose exec -T db mysql -u"$DB_USER" -p"$DB_PASS" "$DB_NAME" < configurações/backup.sql
```

No PowerShell, como o arquivo `.env` não é carregado automaticamente pelo shell, informe os valores explicitamente ou execute a importação de dentro do container:

```powershell
Get-Content .\configurações\backup.sql | docker compose exec -T db mysql -uaxis_user -psenha_aqui axis_banco
```

O dump deve ser importado somente quando necessário. Em uma instalação com dados existentes, não execute o script sem revisar os comandos `DROP TABLE`, pois ele recria as tabelas.

### Tabelas principais

- `usuarios`: identidade, domínio organizacional e tokens do Google;
- `tarefas`: dados gerais das tarefas;
- `tarefa_participantes`: participantes, permissões, prioridade pessoal e tempo individual;
- `tarefa_tags`: relacionamento entre tarefas e tags;
- `tags`: tags privadas de cada usuário;
- `horarios_trabalho`: turnos de trabalho;
- `lembretes`: lembretes recorrentes;
- `tarefa_time_logs`: registros de tempo.

O tempo não deve ser tratado como uma propriedade global da tarefa. A fonte de verdade do cronômetro é `tarefa_participantes.tempo_pessoal`, junto de `timer_status` e `timer_last_start`.

## Estrutura do projeto

```text
.
├── api/                  # Endpoints JSON
├── assets/               # Imagens e recursos estáticos
├── auth/                 # Login, callback OAuth e logout
├── config/               # Conexão, sessão, Google e versão
├── configurações/        # Dump SQL e documentação interna
├── core/                 # Regras de sincronização
├── sessions/             # Arquivos de sessão PHP
├── static/               # JavaScript e CSS
├── views/                # Telas PHP
├── docker-compose.yml    # Serviços app e db
├── dockerfile            # Imagem PHP + Apache
└── index.php             # Redirecionamento para a aplicação
```

## Funcionalidades e regras de negócio

### Colaboração

- **Dono:** controle total e responsável pela tarefa; não pode sair dela, devendo excluí-la.
- **Editor:** pode alterar descrição e status, além de seus próprios dados de prioridade e tempo.
- **Leitor:** visualiza a tarefa e pode alterar sua própria prioridade e registrar seu próprio tempo.
- Colaboradores que não são donos podem sair da tarefa pelo modal de edição.
- A busca de colaboradores é restrita ao mesmo `dominio_org` do usuário autenticado.

### Tempo individual

Cada participante possui seu próprio cronômetro e tempo acumulado. No frontend, use sempre:

- `meu_tempo`;
- `meu_timer_status`;
- `meu_timer_last_start`.

Não use as colunas globais depreciadas `tarefas.tempo_total`, `tarefas.timer_status` ou `tarefas.timer_last_start`.

### Jornada, agenda e notificações

As notificações respeitam os horários configurados pelo usuário. Fora do turno, alertas sonoros e push ficam silenciados. Os lembretes recorrentes são calculados a partir do início do turno, e os eventos da agenda exibem o tempo restante considerando os alertas configurados no perfil.

### Tags

Tags são privadas por usuário. Em uma tarefa compartilhada, cada pessoa vê somente suas próprias tags vinculadas à tarefa.

## API

Os endpoints PHP em `api/` retornam dados JSON e exigem uma sessão autenticada quando aplicável:

| Endpoint | Responsabilidade |
| --- | --- |
| `api_agenda.php` | Agenda local e eventos do Google Calendar |
| `api_colaboradores.php` | Busca de usuários do mesmo domínio organizacional |
| `api_lembretes.php` | CRUD de lembretes |
| `api_perfil.php` | Leitura e atualização do perfil, horários e tags |
| `check_version.php` | Consulta da versão atual |
| `dashboard_stats.php` | Estatísticas do dashboard |
| `feedback.php` | Recebe feedback e cria tarefa para o administrador |
| `get_tarefas.php` | Leitura de tarefas e dados pessoais do usuário |
| `core/sync.php` | Sincronização de tarefas, participantes e alterações |

As mudanças sincronizadas devem continuar validando a sessão antes de qualquer `UPDATE` ou `DELETE`.

## Desenvolvimento sem Docker

Também é possível executar a aplicação com um Apache ou PHP local, desde que estejam disponíveis:

- PHP 8.2 ou superior;
- extensões `pdo` e `pdo_mysql`;
- MySQL 8.0 ou compatível;
- Apache com `mod_rewrite`, quando aplicável;
- uma pasta gravável para sessões PHP.

Nesse cenário, configure as mesmas variáveis de ambiente do `.env`, mas use o host do MySQL local, normalmente `127.0.0.1` ou `localhost`. O diretório público deve ser a raiz do projeto, e o acesso inicial continua sendo feito por `index.php`.

## Produção

O contexto original do projeto descreve uma implantação com Nginx, PHP-FPM, MySQL e HTTPS. Para publicar:

- mantenha `.env` e credenciais fora do controle de versão;
- configure o domínio e a URI OAuth HTTPS no Google Cloud;
- injete as variáveis no PHP-FPM ou no ambiente do serviço;
- garanta que `sessions/` seja persistente e gravável pelo usuário do PHP-FPM;
- restrinja o acesso externo à porta do banco;
- faça backup do MySQL antes de migrações;
- use HTTPS para proteger sessão, OAuth e tokens do Google.

## Segurança e manutenção

- Nunca commite `.env`, tokens OAuth, secrets ou dumps com dados reais.
- Troque os valores de exemplo antes de iniciar um ambiente compartilhado.
- Revise o conteúdo de `configurações/backup.sql` antes de importar, pois ele pode conter dados do ambiente de origem.
- Não altere permissões de tarefas sem preservar as regras de dono, editor e leitor.
- Use PDO com prepared statements para consultas que recebem dados do usuário.
- Preserve o isolamento por `dominio_org` ao buscar colaboradores.
- Mantenha `sessions/` protegida contra acesso direto pela web.
- Atualize a versão em `config/version.php` e mantenha as notas de release correspondentes.

## Solução de problemas

### A aplicação não conecta ao banco

Confirme que o valor de `DB_HOST` é `db` dentro do Docker Compose, que o container está em execução e que as credenciais do `.env` coincidem nos serviços `app` e `db`:

```bash
docker compose ps
docker compose logs db
```

### O login do Google falha

Confira o Client ID, o Client Secret e se `GOOGLE_REDIRECT_URL` é exatamente igual à URI cadastrada no Google Cloud, incluindo protocolo, porta e caminho.

### Sessões não persistem

Verifique se a pasta `sessions/` existe e está gravável. No fluxo Docker, a imagem prepara essa pasta e o Compose mantém o diretório de sessões do container separado do bind mount da aplicação.

### O banco precisa ser recriado

Para apagar o volume e iniciar de novo:

```bash
docker compose down -v
docker compose up --build -d
```

Use esse procedimento somente em desenvolvimento ou quando os dados tiverem sido preservados por backup.

## Licença

Nenhum arquivo de licença foi identificado neste repositório. Defina e adicione uma licença antes de distribuir o projeto publicamente.