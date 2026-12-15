// Módulo Conexiones: la agencia conecta servicios externos (servidores MCP remotos con token, y Search Console, GA4, Google Ads y Meta Ads iniciando sesión)
// y dice a qué cliente pertenece cada cuenta externa.
// Contrato: apps/api/supabase/migrations/20261127000100_connections.sql (connection, connection_account) y la Edge Function `connections`
// (set_secret, test). El token nunca vuelve al navegador: acá vive solo mientras se envía. Reglas y catálogo: packages/connectors/src/connections.js.
// Asistente de IA (apps/api/supabase/migrations/20261128000100_assistant_external.sql): cada conexión se puede habilitar para que la IA conectada al
// MCP de Growthfy use sus herramientas («<slug>__<herramienta>»); las que modifican datos piden un permiso aparte.
// Servicios de Google (auth 'oauth'): se conectan iniciando sesión (oauth_start → Google → vuelve a `#/conexiones?google=…`), sus cuentas se
// leen solas y `sync` guarda sus datos en los KPIs de cada cliente asignado. Search Console (20261201000100_search_console.sql,
// packages/connectors/src/search-console.js): sitios → clics e impresiones, canal SEO. Google Analytics 4 (20261202000100_ga4.sql, packages/connectors/src/ga4.js):
// propiedades → sesiones, eventos clave e ingresos, canal Sitio web. Los textos de cada uno salen de providerText().
import { app, emitChange, helpers, register, instanceOf, guardDialog, closeGuarded, focusFirstError, shortcutBlocked, isDenied, MISSING_CODES } from '../../js/core.js';
import * as C from '../../../../packages/connectors/src/connections.js';
import { api } from '../../../../packages/client/src/connections/index.js';
import { MANAGE, MAX_CONN, NO_PERM, assistantPatch, brandOf, isOauth, providerText,
  STATUS_ICON, hostOf, accountCounts, oauthProviders, googleReturn, withoutGoogleReturn, lastSync, syncState, accessExpiry, hasAssistant, isMissingColumn,
  assistantBlock, toolRows, connectionSummary, clientChoices, losesToken, writeError, sortAccounts } from '../../../../packages/client/src/connections/model.js';

const MIGRATION = '20261127000100_connections.sql';
const ASSISTANT_MIGRATION = '20261128000100_assistant_external.sql';
const SEP = '\u00a0· ';
export { TOOL_WHY, BLOCK_TEXT, STATUS_ICON, hostOf, accountCounts, countsText, oauthProviders, sitesText, googleReturn, withoutGoogleReturn, lastSync, syncState, accessExpiry, hasAssistant, isMissingColumn, assistantBlock, toolRow, toolRows, assistantSummary, connectionSummary, clientChoices, losesToken, writeError, sortAccounts } from '../../../../packages/client/src/connections/model.js';

// ---------------------------------------------------------------- componente
const emptyAccount = () => ({ external_id: '', name: '', client_id: '' });

function connectionsPage() {
  return {
    ...helpers, PROVIDERS: C.PROVIDERS, OAUTH: oauthProviders(), STATUS_ICON,
    loaded: false, loading: false, loadError: '', missing: '', gen: 0, loadPromise: null,
    connections: [], accounts: [], clients: [],
    draft: null, snap: '', tried: false, error: '', busy: false,
    token: '', tokenError: '', tokenBusy: false, replacing: false,
    testing: false, testError: '', asBusy: false, asMissing: '',
    oauthBusy: '', oauthError: '', oauthFrom: '', oauthFor: '', syncing: false, syncError: '',
    acc: emptyAccount(), accTried: false, accError: '', accBusy: false, rowBusy: '',
    toDelete: null,

    init() {
      const maybeLoad = () => {
        if (app().view !== 'app' || app().page !== 'connections') return;
        // Vuelta de Google: el resultado viene en la ruta y se saca de la dirección antes de atenderlo, para que refrescar no lo repita.
        const back = googleReturn(location.hash);
        if (back) history.replaceState(null, '', location.pathname + location.search + withoutGoogleReturn(location.hash));
        if (!this.canManage) return;
        if (!this.loaded) this.load(); else if (back?.result === 'ok') this.load(true);
        if (back) this.afterGoogle(back);
      };
      this.$watch('$store.app.page', maybeLoad); this.$watch('$store.app.view', maybeLoad);
      window.addEventListener('hashchange', maybeLoad);
      window.addEventListener('gf:context', () => {
        this.loaded = false; this.connections = []; this.accounts = []; this.clients = []; this.forget();
        this.$refs.confirm?.open && this.$refs.confirm.close(); this.$refs.confirmWrite?.open && this.$refs.confirmWrite.close(); this.$refs.drawer?.open && this.$refs.drawer.close(); maybeLoad();
      });
      window.addEventListener('gf:data-changed', e => {
        if (e.detail?.source === 'connections') return;
        if (['connection', 'connection_account', 'client'].includes(e.detail?.table)) { if (app().page === 'connections' && this.loaded) this.load(true); else this.loaded = false; }
      });
      window.addEventListener('gf:key', e => this.onKey(e.detail));
      window.addEventListener('gf:refresh', e => { if (e.detail?.page === 'connections' && this.loaded) this.load(true); });   // refresco automático del shell
      maybeLoad();
    },

    get canManage() { return app().hasAny(...MANAGE); },

    /** Carga (o recarga en silencio: sin esqueletos si ya hay datos). Descarta respuestas viejas. */
    async load(silent = false) {
      const gen = ++this.gen;
      this.loaded = true; this.loading = !silent || !this.connections.length; if (!silent) { this.loadError = ''; this.missing = ''; }
      this.loadPromise = (async () => {
        try {
          const d = await api().load();
          if (gen === this.gen) { Object.assign(this, d); this.loadError = ''; this.missing = ''; }
        } catch (e) {
          if (gen === this.gen) {
            this.missing = this.missingFeature(e, MIGRATION) || '';
            this.loadError = this.missing ? '' : 'No se pudieron cargar las conexiones: ' + (isDenied(e) ? NO_PERM : this.msg(e));
          }
        }
        if (gen === this.gen) this.loading = false;
      })();
      return this.loadPromise;
    },
    async ready() { if (!this.loaded) this.load(); await this.loadPromise; },

    // ---- lectura
    get counts() { return accountCounts(this.accounts); },
    get rows() { const k = this.counts; return this.connections.map(c => ({ ...c, s: connectionSummary(c, k) })); },
    providerOf(id) { return C.providerOf(id); },
    hostOf,
    /** «…a1b2» del token guardado; '' si era tan corto que no deja ver nada. */
    get tokenHint() { const h = this.cur?.secret_hint; return h && h !== '…' ? h : ''; },
    /** La conexión abierta, tal como está guardada (el borrador solo tiene nombre y dirección). */
    get cur() { return this.draft?.id ? this.connections.find(c => c.id === this.draft.id) || null : null; },
    get curSummary() { return this.cur ? connectionSummary(this.cur, this.counts) : null; },
    get provider() { return C.providerOf(this.draft?.provider); },
    /** La conexión abierta se autoriza iniciando sesión (Search Console, GA4): sin dirección, token, herramientas ni asistente. */
    get oauth() { return isOauth(this.draft); },
    /** Textos del proveedor de la conexión abierta (sitios / propiedades, qué datos trae). */
    get txt() { return providerText(this.draft?.provider); },
    textOf(providerId) { return providerText(providerId); },
    get curUnassigned() { return this.curAccounts.filter(a => !a.client_id).length; },
    get curSync() { return lastSync(this.cur); },
    get syncInfo() { return syncState(this.cur, this.accounts, this.clients); },
    get curAccounts() { return this.draft?.id ? sortAccounts(this.accounts, this.draft.id) : []; },
    /** Herramientas de la conexión abierta con lo que el asistente hace con cada una (toolRow). */
    get curTools() { return toolRows(this.cur); },
    /** 'token' | 'check' | '': por qué el asistente no ve la conexión abierta. */
    get asBlock() { return this.cur ? assistantBlock(this.cur) : ''; },
    get asBlockText() {
      const on = !!this.cur?.assistant_enabled;
      if (this.asBlock === 'token') return on ? 'Está habilitada, pero el asistente no la ve: falta cargar el token.' : 'Aunque la habilites, el asistente no la va a ver hasta que cargues el token.';
      if (this.asBlock === 'check') return on ? 'Está habilitada, pero el asistente no la ve: la última prueba falló. Probala de nuevo.' : 'Aunque la habilites, el asistente no la va a ver mientras la última prueba siga fallando.';
      return '';
    },
    /** «update_campaign_status, delete_ad y 2 más»: las herramientas que modifican, para el diálogo de confirmación. */
    get writeTools() { const w = this.curTools.filter(t => !t.readOnly).map(t => t.name); return w.slice(0, 2).join(', ') + (w.length > 2 ? ' y ' + (w.length - 2) + ' más' : ''); },
    get asOffered() { return this.curTools.filter(t => t.offered).length; },
    get hasToken() { return !!this.cur?.secret_set_at; },
    /** Vencimiento del acceso de la conexión abierta (Meta); null si no vence. */
    get expiry() { return accessExpiry(this.cur); },
    get showTokenField() { return !this.hasToken || this.replacing; },
    get atLimit() { return this.connections.length >= C.MAX_CONNECTIONS; },
    choicesFor(a) { return clientChoices(this.clients, a?.client_id || null); },
    lastCheck(c) { return c?.last_check_at ? (c.last_check_message || (c.last_check_ok ? 'La prueba salió bien.' : 'La prueba falló.')) : ''; },

    // ---- panel
    get formDirty() { return !!this.draft && JSON.stringify(this.draft) !== this.snap; },
    /** También cuenta lo que quedó escrito sin enviar (un token pegado, una cuenta a medio cargar). */
    get dirty() { return this.formDirty || !!this.token.trim() || !!this.acc.external_id.trim() || !!this.acc.name.trim(); },
    get errs() { return this.tried && this.draft ? C.connectionErrors(this.draft) : {}; },
    get errCount() { return Object.keys(this.errs).length; },
    get errSummary() { const v = Object.values(this.errs); return v[0] + (v.length > 1 ? ` (y ${v.length - 1} más para revisar)` : ''); },
    get accErrs() { return this.accTried ? C.accountErrors(this.acc) : {}; },
    get willLoseToken() { return losesToken(this.cur, this.draft); },
    showError() { focusFirstError(this.$refs.drawer); },
    /** Borra todo lo escrito en el panel (el token primero). */
    forget() {
      this.token = ''; this.tokenError = ''; this.replacing = false; this.testError = ''; this.error = ''; this.tried = false;
      this.syncError = ''; if (this.oauthFrom === 'panel') this.oauthError = '';
      this.acc = emptyAccount(); this.accTried = false; this.accError = '';
    },
    onClosed() { this.forget(); },
    async closeDrawer() { return closeGuarded(this.$refs.drawer); },
    openDrawer() { const d = this.$refs.drawer; this.forget(); guardDialog(d, () => this.dirty); this.snap = JSON.stringify(this.draft); if (!d.open) d.showModal(); },
    async openCreate(providerId = 'mcp') {
      await this.ready();
      if (!this.canManage) { app().toast('error', NO_PERM, 'Pedile el acceso a quien administra la agencia.'); return; }
      if (this.missing || this.loadError) return;
      if (!C.providerOf(providerId)?.available) return;
      if (isOauth({ provider: providerId })) return this.connectGoogle(providerId);
      if (this.atLimit) { app().toast('error', 'No se puede sumar otra conexión', MAX_CONN); return; }
      this.draft = { id: null, provider: providerId, name: '', endpoint_url: '' }; this.asMissing = '';
      this.openDrawer();
      this.$nextTick(() => document.getElementById('cn-name')?.focus());
    },
    async openConnection(id) {
      await this.ready();
      const c = this.connections.find(c => c.id === id);
      if (!c) { app().toast('error', 'Esa conexión ya no existe', 'Puede que alguien la haya quitado.'); return; }
      this.draft = { id: c.id, provider: c.provider, name: c.name, endpoint_url: c.endpoint_url || '' };
      this.openDrawer();
      // Base sin la migración del asistente: la fila no trae sus columnas y esa sección solo lo avisa.
      this.asMissing = hasAssistant(c) || isOauth(c) ? '' : this.missingFeature({ code: MISSING_CODES[0] }, ASSISTANT_MIGRATION);
    },

    // ---- inicio de sesión en Google (Search Console, GA4)
    /**
     * Inicia la conexión con Google: en real la página se va a Google y vuelve a `#/conexiones?google=…`; la demo lo simula sin salir.
     * `from`: dónde se muestra el error ('catalog' = tarjeta del catálogo, 'panel' = «Volver a conectar» de la conexión abierta).
     */
    async connectGoogle(providerId = 'search_console', from = 'catalog') {
      await this.ready();
      if (!this.canManage) { app().toast('error', NO_PERM, 'Pedile el acceso a quien administra la agencia.'); return; }
      if (this.missing || this.loadError || this.oauthBusy) return;
      if (from !== 'panel' && this.atLimit) { app().toast('error', 'No se puede sumar otra conexión', MAX_CONN); return; }
      this.oauthBusy = providerId; this.oauthFrom = from; this.oauthFor = providerId; this.oauthError = '';
      try {
        const r = await api().oauthStart(providerId);
        if (r?.demo) { await this.load(true); this.oauthBusy = ''; emitChange('connection', 'connections'); emitChange('connection_account', 'connections'); return this.afterGoogle({ result: 'ok', id: r.connection.id }); }
        if (!r?.url) throw new Error(`El servidor no devolvió la dirección de ${brandOf(providerId)}. Probá de nuevo.`);
        location.assign(r.url);   // el botón sigue en «Abriendo Google…» hasta que la página se va
        return;
      } catch (e) {
        this.oauthError = this.explain(e, 'connection'); app().toast('error', 'No se pudo abrir ' + brandOf(providerId), this.oauthError);
      }
      this.oauthBusy = '';
    },
    /** Lo que se le dice a la persona al volver de Google (`r` de googleReturn): con `ok` abre la conexión para asignar sus sitios o propiedades. */
    async afterGoogle(r) {
      const brand = r.via === 'meta' ? 'Meta' : 'Google';
      if (r.result === 'cancelada') { app().toast('info', 'No se conectó con ' + brand, `Cancelaste el permiso en ${brand}. Podés intentarlo de nuevo cuando quieras.`); return; }
      if (r.result === 'error') {
        app().toast('error', 'No se pudo conectar con ' + brand, `${brand} no completó la conexión o pasaron más de 10 minutos. Probá de nuevo con «Conectar con ${brand}» y revisá que esa cuenta tenga acceso al servicio que querés conectar (` + oauthProviders().filter(p => brandOf(p.id) === brand).map(p => providerText(p.id).service).join(', ') + ').');
        return;
      }
      await this.loadPromise;
      if (this.missing || this.loadError) return;
      const c = this.connections.find(c => c.id === r.id);
      if (c) await this.openConnection(c.id);
      const k = (c && this.counts[c.id]) || { total: 0, unassigned: 0 };
      app().toast('success', `Cuenta de ${c ? brandOf(c.provider) : brand} conectada`, !c ? 'Abrí la conexión y asigná cada cuenta a un cliente.' : providerText(c.provider).connected(k.total, k.unassigned));
    },
    async sync() {
      if (!this.cur || this.syncing || !this.syncInfo.can) return;
      const id = this.cur.id;
      this.syncing = true; this.syncError = '';
      try {
        const r = await api().sync(id);
        if (r?.connection) this.put(r.connection);
        emitChange('connection', 'connections'); emitChange('kpi_snapshot', 'connections');
        if (r?.ok) app().toast('success', 'Datos sincronizados', r.message); else app().toast('error', 'La sincronización falló', r?.message || '');
      } catch (e) { this.syncError = this.explain(e, 'connection'); app().toast('error', 'No se pudo sincronizar', this.syncError); }
      this.syncing = false;
    },
    /** Reemplaza (o suma) la fila guardada en la lista. */
    put(row) { const i = this.connections.findIndex(c => c.id === row.id); if (i >= 0) this.connections.splice(i, 1, row); else this.connections.push(row); },
    explain(e, kind) { return writeError(e, kind) || this.missingFeature(e, MIGRATION) || this.msg(e); },

    async save() {
      if (!this.draft || this.busy) return;
      this.tried = true; this.error = '';
      if (this.errCount) { this.$nextTick(() => this.showError()); return; }
      const d = this.draft, lost = this.willLoseToken;
      this.busy = true;
      try {
        const row = d.id ? await api().updateConnection(d.id, d) : await api().createConnection(d);
        this.put(row);
        // El panel sigue abierto en la conexión: recién creada falta cargarle el token.
        this.draft = { id: row.id, provider: row.provider, name: row.name, endpoint_url: row.endpoint_url || '' };
        this.snap = JSON.stringify(this.draft); this.tried = false;
        if (lost) { this.replacing = false; this.testError = ''; }
        emitChange('connection', 'connections');
        app().toast('success', d.id ? 'Conexión guardada' : 'Conexión creada', d.id ? (lost ? 'Cambió la dirección: cargá el token de nuevo.' : row.name) : 'Ahora cargá el token para poder probarla.');
        if ((!d.id || lost) && !isOauth(row)) this.$nextTick(() => document.getElementById('cn-token')?.focus());
      } catch (e) {
        this.error = this.explain(e, 'connection'); app().toast('error', 'No se pudo guardar la conexión', this.error);
      }
      this.busy = false;
    },

    // ---- token: vive en `this.token` solo hasta que se envía
    startReplace() { this.replacing = true; this.tokenError = ''; this.$nextTick(() => document.getElementById('cn-token')?.focus()); },
    cancelReplace() { this.replacing = false; this.token = ''; this.tokenError = ''; },
    async saveToken() {
      if (!this.cur || this.tokenBusy) return;
      this.tokenError = C.tokenError(this.token);
      if (this.tokenError) { this.$nextTick(() => document.getElementById('cn-token')?.focus()); return; }
      const id = this.cur.id, secret = this.token.trim();
      this.token = ''; this.tokenBusy = true;   // se borra del estado antes de esperar la respuesta
      try {
        this.put(await api().setSecret(id, secret));
        this.replacing = false; this.testError = '';
        emitChange('connection', 'connections');
        app().toast('success', 'Token guardado', 'Probá la conexión para ver si el servidor lo acepta.');
      } catch (e) {
        this.tokenError = (this.explain(e, 'connection')) + ' Pegá el token de nuevo.';
        app().toast('error', 'No se pudo guardar el token', this.explain(e, 'connection'));
      }
      this.tokenBusy = false;
    },
    async test() {
      if (!this.cur || this.testing || !this.hasToken) return;
      const id = this.cur.id;
      this.testing = true; this.testError = '';
      try {
        const r = await api().test(id);
        if (r?.connection) this.put(r.connection);
        emitChange('connection', 'connections');
        if (this.oauth) {   // «Actualizar sitios» / «Actualizar propiedades»: las escribe el servidor, así que se vuelven a leer
          const txt = this.txt;
          if (r?.ok) { await this.load(true); emitChange('connection_account', 'connections'); }
          const left = accountCounts(this.accounts)[id]?.unassigned || 0;
          if (r?.ok) app().toast('success', txt.refreshed, r.message + (left ? ' Hay ' + left + ' sin asignar.' : '')); else app().toast('error', txt.refreshFailed, r?.message || '');
        } else if (r?.ok) app().toast('success', 'La conexión funciona', r.message); else app().toast('error', 'La prueba falló', r?.message || '');
      } catch (e) { this.testError = this.explain(e, 'connection'); app().toast('error', 'No se pudo probar la conexión', this.testError); }
      this.testing = false;
    },

    // ---- asistente de IA: los interruptores se guardan en el momento
    /** Encender «modificar» pide confirmación: el interruptor vuelve a su lugar hasta que se confirme. */
    toggleAssistant(field, el) {
      const c = this.cur; if (!c || this.asBusy) { if (el && c) el.checked = !!c[field]; return; }
      const on = !!el.checked;
      if (field === 'assistant_write' && on) { el.checked = false; this.$refs.confirmWrite.showModal(); return; }
      return this.saveAssistant({ [field]: on });
    },
    confirmWrite() { this.$refs.confirmWrite.close(); return this.saveAssistant({ assistant_write: true }); },
    async saveAssistant(x) {
      const c = this.cur; if (!c || this.asBusy) return;
      const next = assistantPatch(c, x);
      if (next.assistant_enabled === !!c.assistant_enabled && next.assistant_write === !!c.assistant_write) return;
      this.asBusy = true;
      try {
        this.put(await api().setAssistant(c.id, next));
        emitChange('connection', 'connections');
      } catch (e) {
        const i = this.connections.findIndex(r => r.id === c.id);
        if (i >= 0) this.connections.splice(i, 1, { ...this.connections[i] });   // los interruptores vuelven a lo que quedó guardado
        if (isMissingColumn(e)) this.asMissing = this.missingFeature({ code: MISSING_CODES[0] }, ASSISTANT_MIGRATION);
        app().toast('error', 'No se pudo guardar el cambio', this.asMissing || this.explain(e, 'connection'));
      }
      this.asBusy = false;
    },

    // ---- cuentas
    async addAccount() {
      if (!this.cur || this.accBusy) return;
      this.accTried = true; this.accError = '';
      if (Object.keys(this.accErrs).length) { this.$nextTick(() => focusFirstError(this.$refs.accForm)); return; }
      this.accBusy = true;
      try {
        const row = await api().addAccount({ connection_id: this.cur.id, ...this.acc });
        this.accounts.push(row); this.acc = emptyAccount(); this.accTried = false;
        emitChange('connection_account', 'connections');
        this.$nextTick(() => document.getElementById('cn-acc-id')?.focus());
      } catch (e) { this.accError = this.explain(e, 'account'); app().toast('error', 'No se pudo agregar la cuenta', this.accError); }
      this.accBusy = false;
    },
    async setAccountClient(a, clientId) {
      if (this.rowBusy) return;
      const before = a.client_id || null, next = clientId || null;
      if (before === next) return;
      this.rowBusy = a.id;
      const i = this.accounts.findIndex(x => x.id === a.id);
      try {
        const row = await api().setAccountClient(a.id, next);
        if (i >= 0) this.accounts.splice(i, 1, row);
        emitChange('connection_account', 'connections');
      } catch (e) {
        if (i >= 0) this.accounts.splice(i, 1, { ...this.accounts[i] });   // vuelve a dibujar la fila con el cliente que quedó guardado
        app().toast('error', 'No se pudo asignar la cuenta', this.explain(e, 'account'));
      }
      this.rowBusy = '';
    },
    async removeAccount(a) {
      if (this.rowBusy) return;
      this.rowBusy = a.id;
      try {
        await api().removeAccount(a.id);
        this.accounts = this.accounts.filter(x => x.id !== a.id);
        emitChange('connection_account', 'connections');
        app().toast('success', this.oauth ? this.txt.removed : 'Cuenta quitada', a.name || a.external_id);
      } catch (e) { app().toast('error', 'No se pudo quitar la cuenta', this.explain(e, 'account')); }
      this.rowBusy = '';
    },

    // ---- quitar la conexión
    askDelete() { if (!this.cur) return; this.toDelete = { ...this.cur, accounts: this.curAccounts.length, oauth: this.oauth, text: this.oauth ? this.txt.deleteText(this.curAccounts.length) : '' }; this.$refs.confirm.showModal(); },
    async confirmDelete() {
      if (this.busy || !this.toDelete) return;
      const c = this.toDelete;
      this.busy = true;
      try {
        await api().removeConnection(c.id);
        this.connections = this.connections.filter(x => x.id !== c.id); this.accounts = this.accounts.filter(a => a.connection_id !== c.id);
        this.forget(); this.snap = JSON.stringify(this.draft);
        this.$refs.confirm.close(); this.$refs.drawer.close();
        emitChange('connection', 'connections'); emitChange('connection_account', 'connections');
        app().toast('success', 'Conexión quitada', c.name);
      } catch (e) { this.$refs.confirm.close(); this.error = this.explain(e, 'connection'); app().toast('error', 'No se pudo quitar la conexión', this.error); }
      this.busy = false;
    },

    // ---- atajos, búsqueda y comandos
    onKey(e) {
      if (app().page !== 'connections' || !this.canManage) return;
      if ((e.metaKey || e.ctrlKey) && e.key === 'Enter' && this.$refs.drawer?.open && !this.$refs.confirm?.open && !this.$refs.confirmWrite?.open) { e.preventDefault(); this.save(); return; }
      if (shortcutBlocked(e)) return;
      if (e.key.toLowerCase() === 'c') { e.preventDefault(); this.openMenu(); }
    },
    /** «Conectar» deja elegir qué: abre su menú con el foco en la primera opción. */
    openMenu() {
      const b = document.getElementById('cn-new-trigger'); if (!b || this.missing) return;
      b.focus(); if (b.getAttribute('aria-expanded') !== 'true') b.click();
    },
    search(q) {
      if (!q || !this.canManage) return [];
      return this.rows.filter(c => [c.name, c.s.provider, c.s.host, c.s.account].join(' ').toLowerCase().includes(q)).slice(0, 7)
        .map(c => ({ label: c.name, sub: c.s.provider + SEP + c.s.statusText, icon: 'link', run: async () => { if (await app().go('connections')) this.openConnection(c.id); } }));
    },
    commands() {
      return this.canManage ? [{ label: 'Conectar un servidor MCP', icon: 'plus', run: async () => { if (await app().go('connections')) this.openCreate(); } },
        ...oauthProviders().map(p => ({ label: providerText(p.id).connectLabel, icon: p.icon, run: async () => { if (await app().go('connections')) this.connectGoogle(p.id); } }))] : [];
    },
  };
}

register({
  id: 'connections', component: connectionsPage,
  search: q => instanceOf('connections')?.search(q) || [], commands: () => instanceOf('connections')?.commands() || [],
});
