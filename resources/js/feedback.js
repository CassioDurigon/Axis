import './shared/info.js';
import { AxisAPI } from './shared/api-client.js';
import { bind } from './shared/bindings.js';

'use strict';

export const FeedbackUI = {
    init: () => {
        const form = document.getElementById('form-feedback');
        if (form) {
            form.addEventListener('submit', FeedbackUI.submit);
        }
    },

    open: () => {
        const modal = document.getElementById('modal-feedback-overlay');
        if (modal) {
            modal.style.display = 'flex';
            setTimeout(() => document.getElementById('msg-feedback')?.focus(), 100);
        }
    },

    close: () => {
        const modal = document.getElementById('modal-feedback-overlay');
        if (modal) {
            modal.style.display = 'none';
            // Reseta o form ao fechar
            setTimeout(() => {
                document.getElementById('form-feedback').reset();
            }, 300);
        }
    },

    // Função Auxiliar para Mostrar Toast
    showToast: (title, message, isError = false) => {
        const toast = document.getElementById('global-toast');
        const titleEl = document.getElementById('toast-title');
        const msgEl = document.getElementById('toast-message');
        if (!toast) return;
        const iconContainer = toast.querySelector('.toast-icon-box');

        titleEl.textContent = title;
        msgEl.textContent = message;

        if (isError) {
            toast.classList.add('error');
            iconContainer.innerHTML = '<i class="fa-solid fa-triangle-exclamation"></i>';
        } else {
            toast.classList.remove('error');
            iconContainer.innerHTML = '<i class="fa-solid fa-check"></i>';
        }

        toast.classList.add('show');

        // Esconde após 4 segundos
        setTimeout(() => {
            toast.classList.remove('show');
        }, 4000);
    },

    submit: async (e) => {
        e.preventDefault();
        const btn = e.target.querySelector('button[type="submit"]');
        const originalText = btn.textContent;

        btn.textContent = 'Enviando...';
        btn.disabled = true;
        btn.style.opacity = '0.7';

        const tipo = document.querySelector('input[name="tipo_feedback"]:checked').value;
        const msg = document.getElementById('msg-feedback').value;

        try {
            const res = await AxisAPI.fetch('../api/feedback.php', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ tipo: tipo, mensagem: msg })
            });

            const data = await res.json();

            if (data.status === 'success') {
                // SUCESSO: Toast Bonito
                FeedbackUI.showToast('Feedback Enviado!', 'Uma tarefa foi criada para o administrador.');
                FeedbackUI.close();
            } else {
                // ERRO: Toast de Erro
                FeedbackUI.showToast('Erro ao enviar', (data.error || 'Tente novamente.'), true);
            }
        } catch (err) {
            console.error(err);
            FeedbackUI.showToast('Erro de Conexão', 'Não foi possível contatar o servidor.', true);
        } finally {
            btn.textContent = originalText;
            btn.disabled = false;
            btn.style.opacity = '1';
        }
    }
};

FeedbackUI.init();


bind('abrir-modal-feedback', FeedbackUI.open);
bind('fechar-modal-feedback', FeedbackUI.close);
