<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

// Estrutura do Axis anterior ao Laravel. Sem dados, DROP ou reinicialização de IDs.
return new class extends Migration
{
    public function up(): void
    {
        DB::statement('SET SESSION lock_wait_timeout = 10');
        DB::statement(<<<'SQL'
            CREATE TABLE IF NOT EXISTS `usuarios` (
              `id` int NOT NULL AUTO_INCREMENT,
              `nome` varchar(100) NOT NULL DEFAULT 'Usuário',
              `email` varchar(150) DEFAULT NULL,
              `google_id` varchar(255) DEFAULT NULL,
              `foto_url` text,
              `criado_em` datetime DEFAULT CURRENT_TIMESTAMP,
              `google_access_token` text,
              `google_refresh_token` text,
              `token_expires_in` datetime DEFAULT NULL,
              `dominio_org` varchar(255) DEFAULT NULL,
              `alertas_agenda` varchar(50) DEFAULT '5',
              PRIMARY KEY (`id`),
              KEY `idx_org` (`dominio_org`)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
            SQL);

        DB::statement(<<<'SQL'
            CREATE TABLE IF NOT EXISTS `tarefas` (
              `id` int NOT NULL AUTO_INCREMENT,
              `titulo` varchar(255) NOT NULL,
              `criado_em` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
              `descricao` text,
              `link` varchar(255) DEFAULT NULL,
              `status` varchar(50) DEFAULT 'Pendente',
              `prioridade` int DEFAULT '1',
              `data_prazo` datetime DEFAULT NULL,
              `data_conclusao` datetime DEFAULT NULL,
              `usuario_id` int DEFAULT '1',
              PRIMARY KEY (`id`),
              KEY `fk_tarefas_usuario` (`usuario_id`),
              CONSTRAINT `fk_tarefas_usuario` FOREIGN KEY (`usuario_id`) REFERENCES `usuarios` (`id`)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
            SQL);

        DB::statement(<<<'SQL'
            CREATE TABLE IF NOT EXISTS `tags` (
              `id` int NOT NULL AUTO_INCREMENT,
              `usuario_id` int NOT NULL,
              `nome` varchar(30) NOT NULL,
              `cor` varchar(7) DEFAULT '#64748b',
              PRIMARY KEY (`id`),
              KEY `usuario_id` (`usuario_id`),
              CONSTRAINT `tags_ibfk_1` FOREIGN KEY (`usuario_id`) REFERENCES `usuarios` (`id`) ON DELETE CASCADE
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
            SQL);

        DB::statement(<<<'SQL'
            CREATE TABLE IF NOT EXISTS `tarefa_participantes` (
              `tarefa_id` int NOT NULL,
              `usuario_id` int NOT NULL,
              `permissao` enum('leitor','editor','dono') DEFAULT 'editor',
              `prioridade_pessoal` int DEFAULT '1',
              `tempo_pessoal` int DEFAULT '0',
              `timer_status` enum('stopped','running') DEFAULT 'stopped',
              `timer_last_start` datetime DEFAULT NULL,
              PRIMARY KEY (`tarefa_id`,`usuario_id`),
              KEY `fk_tp_usuario` (`usuario_id`),
              CONSTRAINT `fk_tp_tarefa` FOREIGN KEY (`tarefa_id`) REFERENCES `tarefas` (`id`) ON DELETE CASCADE,
              CONSTRAINT `fk_tp_usuario` FOREIGN KEY (`usuario_id`) REFERENCES `usuarios` (`id`) ON DELETE CASCADE
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
            SQL);

        DB::statement(<<<'SQL'
            CREATE TABLE IF NOT EXISTS `tarefa_tags` (
              `tarefa_id` int NOT NULL,
              `tag_id` int NOT NULL,
              PRIMARY KEY (`tarefa_id`,`tag_id`),
              KEY `tag_id` (`tag_id`),
              CONSTRAINT `tarefa_tags_ibfk_1` FOREIGN KEY (`tarefa_id`) REFERENCES `tarefas` (`id`) ON DELETE CASCADE,
              CONSTRAINT `tarefa_tags_ibfk_2` FOREIGN KEY (`tag_id`) REFERENCES `tags` (`id`) ON DELETE CASCADE
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
            SQL);

        DB::statement(<<<'SQL'
            CREATE TABLE IF NOT EXISTS `tarefa_time_logs` (
              `id` int NOT NULL AUTO_INCREMENT,
              `tarefa_id` int NOT NULL,
              `usuario_id` int NOT NULL,
              `segundos` int NOT NULL,
              `data_log` datetime DEFAULT CURRENT_TIMESTAMP,
              `origem` enum('timer','manual') DEFAULT 'timer',
              PRIMARY KEY (`id`),
              KEY `usuario_id` (`usuario_id`),
              KEY `data_log` (`data_log`)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
            SQL);

        DB::statement(<<<'SQL'
            CREATE TABLE IF NOT EXISTS `horarios_trabalho` (
              `id` int NOT NULL AUTO_INCREMENT,
              `usuario_id` int NOT NULL,
              `dia_semana` tinyint NOT NULL,
              `horario_inicio` time NOT NULL,
              `horario_fim` time NOT NULL,
              PRIMARY KEY (`id`),
              KEY `usuario_id` (`usuario_id`),
              CONSTRAINT `horarios_trabalho_ibfk_1` FOREIGN KEY (`usuario_id`) REFERENCES `usuarios` (`id`) ON DELETE CASCADE
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
            SQL);

        DB::statement(<<<'SQL'
            CREATE TABLE IF NOT EXISTS `lembretes` (
              `id` int NOT NULL AUTO_INCREMENT,
              `titulo` varchar(255) NOT NULL,
              `frequencia_valor` int NOT NULL,
              `frequencia_tipo` enum('minutos','horas','dias') NOT NULL,
              `ultimo_disparo` datetime DEFAULT NULL,
              `ativo` tinyint(1) DEFAULT '1',
              `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
              `usuario_id` int DEFAULT '1',
              PRIMARY KEY (`id`),
              KEY `fk_lembretes_usuario` (`usuario_id`),
              CONSTRAINT `fk_lembretes_usuario` FOREIGN KEY (`usuario_id`) REFERENCES `usuarios` (`id`)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
            SQL);
    }
};
