<dialog id="redmine-dialog" aria-labelledby="redmine-heading">
    <form id="redmine-form">
        <h2 id="redmine-heading">Lançar no Redmine</h2>
        <p id="redmine-subject"></p>
        <div id="redmine-days"></div>
        <div id="redmine-waiting"></div>
        <div id="redmine-fields">
            <label for="redmine-activity">Atividade</label>
            <select id="redmine-activity" required></select>
            <div class="info-heading"><label for="redmine-comment">Comentário</label>
                <span data-info="o comentário">O Redmine recebe apenas o comentário que você escrever. O campo é opcional.</span>
            </div>
            <textarea id="redmine-comment" rows="3" maxlength="255"></textarea>
        </div>
        <p id="redmine-message" role="status"></p>
        <div class="redmine-actions">
            <button type="button" class="btn-secondary" id="redmine-cancel">Cancelar</button>
            <button type="submit" class="btn-new" id="redmine-send">Confirmar envio</button>
        </div>
    </form>
</dialog>
