import { CONSTANTS } from './shared/utils.js';
import { AxisPreferences } from './shared/preferences.js';
import { initial } from './shared/data.js';

export const AppState = {
    redmine: initial.redmine === true,
    statuses: initial.statusesIniciais || null,
    ui: {
        filtrosAtivos: AxisPreferences.list(CONSTANTS.STORAGE_KEYS.FILTERS, ['Pendente', 'Em andamento', 'Aguardando terceiro']),
        filtrosTags: AxisPreferences.list('axis_filtros_tags', []),
        ocultarTerceiros: AxisPreferences.get('axis_filtros_minhas') === 'true',
        colOrdenacao: 'prioridade',
        ordemAsc: true,
        termoBusca: '',
        modoEdicao: false,
        participantesSelecionados: [],
        tarefaEmEdicaoDono: null,
        minhaPermissaoAtual: 'dono', // 'dono', 'editor', 'leitor'
        agendaCarregada: false,
        notificacoesEnviadas: []
    },
    tarefas: [],
    userTags: [],
    pendingTimeLogs: [],
    failedSyncs: [],
    user: { id: initial.currentUserId || 0, nome: 'Usuário', foto: '', horarios: [], alertas_agenda: '5' },
    lastRawData: null,
    timers: { sync: null, agendaUpdate: null },
    calendarDate: new Date()
};
