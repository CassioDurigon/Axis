<?php

/** Remove dados e vínculos em uma única transação; o chamador encerra a sessão. */
function excluirConta(PDO $pdo, int $usuarioId): void
{
    $pdo->beginTransaction();
    try {
        $usuario = $pdo->prepare('SELECT id FROM usuarios WHERE id = ? FOR UPDATE');
        $usuario->execute([$usuarioId]);
        if (!$usuario->fetchColumn()) {
            throw new RuntimeException('Conta inexistente');
        }
        // Preserva a tarefa administrativa, removendo o conteúdo e a autoria do feedback.
        $pdo->prepare("UPDATE tarefas SET titulo = '[Feedback] Conta excluída', descricao = 'Conteúdo removido após exclusão da conta do autor.', feedback_autor_id = NULL WHERE feedback_autor_id = ? AND usuario_id != ?")->execute([$usuarioId, $usuarioId]);
        $tarefas = $pdo->prepare('SELECT id FROM tarefas WHERE usuario_id = ? FOR UPDATE');
        $tarefas->execute([$usuarioId]);
        foreach ($tarefas->fetchAll(PDO::FETCH_COLUMN) as $id) {
            // Logs não possuem FK no schema legado.
            foreach (['tarefa_time_logs_quarentena', 'tarefa_time_logs', 'tarefa_tags', 'tarefa_participantes'] as $tabela) {
                $pdo->prepare("DELETE FROM $tabela WHERE tarefa_id = ?")->execute([$id]);
            }
            $pdo->prepare('DELETE FROM tarefas WHERE id = ?')->execute([$id]);
        }
        $pdo->prepare('DELETE tt FROM tarefa_tags tt JOIN tags tg ON tg.id = tt.tag_id WHERE tg.usuario_id = ?')->execute([$usuarioId]);
        foreach (['tarefa_time_logs_quarentena', 'tarefa_time_logs', 'tarefa_participantes', 'tags', 'lembretes', 'horarios_trabalho'] as $tabela) {
            $pdo->prepare("DELETE FROM $tabela WHERE usuario_id = ?")->execute([$usuarioId]);
        }
        $pdo->prepare('DELETE FROM usuarios WHERE id = ?')->execute([$usuarioId]);
        $pdo->commit();
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        throw $e;
    }
}
