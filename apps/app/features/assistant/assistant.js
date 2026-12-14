// Conectar con IA: cada persona crea un token personal para que una IA (Grok, Claude, ChatGPT) lea los datos de su agencia por el servidor MCP
// de Growthfy (Edge Function `mcp`, solo lectura). Acá se crean y revocan los tokens y se ve qué hizo el asistente (ai_audit).
// El token en claro se muestra UNA vez, en el cuadro de «copialo ahora»: vive solo en el estado del componente y se borra al cerrar.
// Contrato de la base: docs/DATA-MODEL.md → «Asistente con IA». Funciones puras: packages/core/src/assistant.js.
import { app, cfg, demo, helpers, register, instanceOf, guardDialog, closeGuarded, focusFirstError } from '../../js/core.js';
import {
  EXPIRY_OPTIONS, DEFAULT_EXPIRY_DAYS, EXAMPLES, MAX_ACTIVE_TOKENS, LABEL_MAX, TOOL_LABELS, STATUS_TEXT, STATUS_TONE,
  toolLabel, errorLabel, maskToken, scopeText, canWrite, grokBotSteps, tokenStatus, activeCount, tokenErrors, daysLeft, mcpUrl, grokCurl, connectorFields, inspectorCommand, listToolsCurl,
} from '../../../../packages/core/src/assistant.js';
import { api } from '../../../../packages/client/src/assistant/index.js';

const MIGRATION = '(migración del asistente con IA: tablas assistant_token y ai_audit)';

// ---------------------------------------------------------------- componente

function assistantDialog() {
  return {
    ...helpers, demo, EXPIRY_OPTIONS, EXAMPLES, MAX_ACTIVE_TOKENS, LABEL_MAX, TOOL_LABELS, STATUS_TEXT, STATUS_TONE, toolLabel, maskToken, scopeText, canWrite,
    open: false, loading: false, loadError: '', tokens: [], audit: [], names: {}, scope: 'mine', who: '',
    tab: 'tokens', kit: 'grokbot', showForm: false, form: { label: '', days: DEFAULT_EXPIRY_DAYS, write: false }, tried: false, busy: false, formError: '',
    reveal: null,                // { id, label, token, expires_at, copied } — el único lugar donde vive el token en claro
    target: null, revoking: false, copiedKey: '', gen: 0,

    init() {
      window.addEventListener('gf:context', () => { this.clearReveal(); this.open = false; this.$refs.dlg?.open && this.$refs.dlg.close(); });
    },

    // ---- permisos y estado de la persona
    get meId() { return app().me?.id; },
    get canAll() { return app().has('equipo:manage'); },
    get pending() { return app().me?.auth_user_id === null; },
    get url() { return mcpUrl(cfg.SUPABASE_URL); },
    get noServer() { return demo || !this.url; },
    get all() { return this.canAll && this.scope === 'all'; },
    get mineActive() { return activeCount(this.tokens.filter(t => t.member_id === this.meId)); },
    get errors() { return tokenErrors(this.form, this.mineActive); },
    get dirty() { return !!this.form.label.trim(); },
    get formHint() {
      const n = Object.keys(this.errors).length;
      if (this.errors.limit) return this.errors.limit;
      if (!n) return '';
      return this.tried ? (n === 1 ? 'Hay 1 cosa para revisar' : `Hay ${n} cosas para revisar`) : (this.errors.label ? 'Falta el nombre' : '');
    },
    show(k) { return this.tried && !!this.errors[k]; },
    explain(e) { return this.missingFeature(e, MIGRATION) || this.msg(e); },

    // ---- lista
    status(t) { return tokenStatus(t); },
    lastUsed(t) { return t.last_used_at ? this.relTime(t.last_used_at) : 'Nunca'; },
    expiryText(t) {
      if (t.revoked_at) return this.fmtShort(this.dayIn(t.expires_at), true);
      const d = daysLeft(t.expires_at);
      return this.fmtShort(this.dayIn(t.expires_at), true) + (d != null && d >= 0 && d <= 14 ? ` (${this.plural(d, 'día', 'días')})` : '');
    },
    person(id) { return this.names[id] || 'Alguien del equipo'; },
    get shownAudit() { return this.audit.filter(a => !this.who || a.member_id === this.who); },
    get auditPeople() { return [...new Set(this.audit.map(a => a.member_id))].map(id => ({ id, name: this.person(id) })).sort((a, b) => a.name.localeCompare(b.name, 'es')); },
    duration(ms) { return ms == null ? '' : ms < 1000 ? `${ms} ms` : `${this.num(ms / 1000, 1)} s`; },
    auditStatus(a) { return a.ok ? 'Bien' : errorLabel(a.error_code); },

    // ---- abrir, cargar, cerrar
    async openConnect() {
      guardDialog(this.$refs.dlg, () => this.dirty);
      if (app().view !== 'app') return;
      this.clearReveal(); Object.assign(this, { tab: 'tokens', kit: 'grokbot', showForm: false, tried: false, formError: '', scope: 'mine', who: '', form: { label: '', days: DEFAULT_EXPIRY_DAYS, write: false } });
      this.open = true;
      this.$refs.dlg.showModal();
      await this.load();
    },
    async load() {
      const gen = ++this.gen; this.loading = true; this.loadError = '';
      try {
        const [tokens, audit] = await Promise.all([api().tokens(this.meId, this.all), api().audit(this.meId, this.all)]);
        let names = {};
        if (this.canAll) { try { names = Object.fromEntries((await api().people(app().tenant?.id)).map(m => [m.id, m.name])); } catch (_) {} }
        if (gen !== this.gen) return;
        names[this.meId] ||= app().me?.name || 'Vos';
        Object.assign(this, { tokens, audit, names });
      } catch (e) { if (gen === this.gen) this.loadError = this.explain(e); }
      if (gen === this.gen) this.loading = false;
    },
    async setScope(s) { this.scope = s; this.who = ''; await this.load(); },
    onClose() { this.open = false; this.clearReveal(); this.target = null; this.showForm = false; this.form = { label: '', days: DEFAULT_EXPIRY_DAYS }; this.tried = false; this.formError = ''; },
    clearReveal() { this.reveal = null; },
    close() { return closeGuarded(this.$refs.dlg); },

    // ---- crear
    startForm() { this.showForm = true; this.tried = false; this.formError = ''; this.$nextTick(() => this.$refs.label?.focus()); },
    async cancelForm() {
      if (this.dirty && !(await app().confirmDiscard())) return;
      this.showForm = false; this.form = { label: '', days: DEFAULT_EXPIRY_DAYS }; this.tried = false; this.formError = '';
    },
    async create() {
      if (Object.keys(this.errors).length) { this.tried = true; this.$nextTick(() => focusFirstError(this.$refs.formEl)); return; }
      this.busy = true; this.formError = '';
      try {
        const r = await api().create(this.form.label.trim(), Number(this.form.days), this.form.write);
        this.reveal = { id: r.id, label: this.form.label.trim(), token: r.token, expires_at: r.expires_at, write: !!this.form.write, copied: false };
        this.showForm = false; this.form = { label: '', days: DEFAULT_EXPIRY_DAYS }; this.tried = false;
        app().toast('success', 'Token creado', demo ? 'Es un token de demostración.' : 'Copialo ahora: no lo vas a poder ver de nuevo.');
        await this.load();
        this.$nextTick(() => this.$refs.reveal?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }));
      } catch (e) { this.formError = this.explain(e); app().toast('error', 'No se pudo crear el token', this.formError); }
      this.busy = false;
    },
    dismissReveal() { this.clearReveal(); },
    goKit() { this.tab = 'connect'; this.kit = 'grok'; this.$nextTick(() => this.$refs.dlg.querySelector('.page-tabs')?.scrollIntoView({ block: 'start' })); },

    // ---- copiar (sin registrar nunca el contenido)
    async copy(text, key, what) {
      try {
        await navigator.clipboard.writeText(text);
        this.copiedKey = key; if (key === 'token' && this.reveal) this.reveal.copied = true;
        app().toast('success', 'Copiado', what || 'Ya lo tenés en el portapapeles.');
        setTimeout(() => { if (this.copiedKey === key) this.copiedKey = ''; }, 1800);
      } catch (_) { app().toast('error', 'No se pudo copiar', 'Seleccionalo y copialo con el teclado.'); }
    },

    // ---- revocar
    askRevoke(t) { this.target = t; this.$refs.confirm.showModal(); },
    async confirmRevoke() {
      const t = this.target; if (!t) return; this.revoking = true;
      try {
        await api().revoke(t.id);
        if (this.reveal?.id === t.id) this.clearReveal();
        this.$refs.confirm.close(); this.target = null;
        app().toast('success', 'Token revocado', 'Esa IA ya no puede leer los datos de la agencia.');
        await this.load();
      } catch (e) { this.$refs.confirm.close(); app().toast('error', 'No se pudo revocar', this.explain(e)); }
      this.revoking = false;
    },
    canRevoke(t) { return this.status(t) !== 'revoked' && (t.member_id === this.meId || this.canAll); },

    get grokSteps() { return grokBotSteps({ url: this.url }); },

    // ---- kit de conexión (el token real solo aparece mientras el cuadro de «copialo ahora» está abierto)
    get kitToken() { return this.reveal?.token || ''; },
    get curlText() { return grokCurl({ url: this.url, token: this.kitToken }); },
    get fields() { return connectorFields({ url: this.url, token: this.kitToken }); },
    get inspectorText() { return inspectorCommand(); },
    get testText() { return listToolsCurl({ url: this.url, token: this.kitToken }); },

    // Sin entrada en el menú ni en ⌘K: una IA se suma como integrante desde Equipo → Invitar → IA. Los tokens personales que ya existen siguen
    // andando hasta que se revocan o vencen.
    commands() { return []; },
  };
}

register({
  id: 'assistant', component: assistantDialog,
  commands: () => instanceOf('assistant')?.commands() || [],
});
