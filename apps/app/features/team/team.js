// Módulo Equipo: personas de la agencia (rol, puesto, capacidad, costo y tarifa por hora, excepciones de permisos), invitaciones
// y roles con su matriz de permisos. La base protege lo importante (RLS + triggers): solo equipo:manage cambia personas y roles,
// quien creó la agencia no se desactiva ni pierde el rol con «*», nadie se quita a sí mismo equipo:manage y siempre queda
// alguien activo que administre el equipo. Acá se aplican las mismas reglas (teamProblem) para avisar antes de guardar.
import { app, cfg, emitChange, demo, helpers, register, instanceOf, CURRENCIES, guardDialog, closeGuarded, focusFirstError, shortcutBlocked } from '../../js/core.js';
import { GROUPS, PRESETS, AI_ADMIN_PERMS, effective, sortPerms } from '../../../../packages/core/src/rbac.js';
import * as A from '../../../../packages/core/src/agency.js';
import { api as agentsApi } from '../../../../packages/client/src/agents/index.js';
import { endpointProblem, routineInstructions, authValue } from '../../../../packages/core/src/agents.js';
import { mcpUrl, grokBotPrompt } from '../../../../packages/core/src/assistant.js';
import { api } from '../../../../packages/client/src/team/index.js';
import * as M from '../../../../packages/client/src/team/model.js';
import { MANAGE, LABEL, permGroups, countShown, togglePerm, permsOf } from '../../../../packages/client/src/team/model.js';

// Las reglas viven en packages/client/src/team/model.js (las comparte la pantalla de React); se reexportan para los tests.
export { permGroups, countShown, togglePerm };
const DAYS = M.UTIL_DAYS;
const canSeeCosts = () => app().canSeeRates;
const plural1 = M.reviewText;

// ---------------------------------------------------------------- componente

function teamPage() {
  return {
    ...helpers, focusFirstError, LABEL, CURRENCIES, PRESETS,
    loaded: false, loading: false, loadError: '', busy: false, gen: 0,
    tab: 'people', members: [], agents: [], agentCount: 0, roles: [],
    // integrantes de IA: su panel (ag), el token recién creado (agReveal) y la rutina opcional (agHook)
    ag: null, agBusy: false, agError: '', agReveal: null, agHook: { open: false, url: '', auth: '', error: '' }, agTest: { busy: false, text: '', tone: '' }, pendingIds: [], resending: false, util: {}, utilTotal: null, q: '', show: 'active',
    inv: {}, invError: '', invDone: null, invTried: false, invOrig: '',
    ed: null, edOrig: '', edError: '', edTried: false, calc: { salary: '', charges: '30' },
    rl: null, rlError: '', rlOrig: '', rlTried: false, delRole: null,
    mx: {}, mxError: '', mxScroll: { left: false, right: false },

    init() {
      const maybeLoad = () => { if (app().view === 'app' && app().page === 'team' && !this.loaded && this.canView) this.load(); };
      this.$watch('$store.app.page', maybeLoad); this.$watch('$store.app.view', maybeLoad);
      window.addEventListener('gf:context', () => { this.loaded = false; this.members = []; this.agents = []; this.ag = null; this.agReveal = null; this.gen++; this.roles = []; this.util = {}; this.mx = {}; this.closeAll(); maybeLoad(); });
      window.addEventListener('gf:data-changed', e => { const tb = e.detail?.table; if (this.loaded && (tb === 'tenant_settings' || (tb === 'time_entry' && this.hoursOn))) this.reload(); });
      window.addEventListener('gf:key', e => this.onKey(e.detail));
      window.addEventListener('gf:refresh', e => { if (e.detail?.page === 'team' && this.loaded) this.reload(); });   // refresco automático del shell
      maybeLoad();
    },
    get canView() { return app().hasAny('equipo:view', MANAGE); },
    get canManage() { return app().has(MANAGE); },
    /** Suma y configura IA (equipo:manage, o ia:manage: solo IA de un rol con sus mismos permisos o menos; la base lo vuelve a validar). */
    get canManageAI() { return !demo && app().hasAny(...AI_ADMIN_PERMS); },
    /** ¿Puede editar nombre, rol, dueño y activar/desactivar esta IA? */
    get canEditAgent() { return this.canManage || (this.canManageAI && !!this.ag?.can_admin); },
    /** Módulo Horas encendido. Apagado: no hay utilización, costo ni tarifa por hora, y el grupo de permisos de horas no se ofrece. */
    get hoursOn() { void app().settings; return app().hoursOn; },   // lee settings para que la vista se entere cuando se prende o apaga el módulo
    /** La capacidad semanal sirve a Horas (utilización) y a Capacidad (planificación): se muestra si alguno de los dos está encendido. */
    get showCapacity() { return this.hoursOn || app().isEnabled('capacity'); },
    get canSeeCosts() { return this.hoursOn && canSeeCosts(); },
    get canSeeUtil() { return this.hoursOn && app().has('horas:view_all'); },
    get GROUPS() { return permGroups(GROUPS, { hours: this.hoursOn }); },
    get TOTAL() { return this.GROUPS.reduce((n, g) => n + g.items.length, 0); },
    /** Cuántos permisos de una lista se muestran (sin los del grupo oculto). */
    shown(codes) { return countShown(codes, this.GROUPS); },
    get kpiCount() { return 2 + (this.showCapacity ? 1 : 0) + (this.canSeeUtil ? 1 : 0); },
    get meId() { return app().me?.id; },
    get tid() { return app().tenant?.id; },
    closeAll() { for (const r of ['invite', 'member', 'role', 'confirm', 'agent']) this.$refs[r]?.open && this.$refs[r].close(); },
    onKey(e) {
      if (app().page !== 'team' || shortcutBlocked(e)) return;
      if (e.key === '/') { e.preventDefault(); this.tab = 'people'; this.$nextTick(() => this.$refs.search?.focus()); }
      else if (e.key === 'c' && this.canManage) { e.preventDefault(); this.tab === 'people' ? this.openInvite() : this.openRole(); }
    },

    async load() {
      this.loaded = true; this.loading = true; this.loadError = '';
      try { this.pendingLoad = this.reload(true); await this.pendingLoad; } catch (e) { this.loadError = 'No se pudo cargar el equipo: ' + this.explain(e); }
      this.loading = false;
    },
    async reload(strict = false) {
      const gen = ++this.gen, to = app().today, from = A.addDays(to, -(DAYS - 1));
      try {
        const [members, roles, entries, pendingIds] = await Promise.all([api().members(this.tid), api().roles(this.tid), this.hoursOn ? api().entries(this.tid, from, to) : [], api().pendingInvites(this.tid)]);
        if (gen !== this.gen) return;
        // los agentes de IA no son personas del equipo: se administran en «Agentes de IA» (packages/client/src/agents/)
        const people = members.filter(m => m.kind !== 'ai');
        this.members = people; this.roles = roles; this.pendingIds = pendingIds; this.agentCount = members.filter(m => m.kind === 'ai' && m.active).length;
        await this.loadAgents();
        if (gen !== this.gen) return;
        const u = A.utilization(people, entries, from, to);
        this.util = Object.fromEntries(u.rows.map(r => [r.member_id, r])); this.utilTotal = u.total;
        this.resetMatrix();
      } catch (e) { if (strict) throw e; app().toast('error', 'No se pudo actualizar el equipo', this.explain(e)); }
    },
    explain(e) { return M.teamErrorText(e) || this.missingFeature(e, M.MIGRATION) || this.msg(e); },
    refreshMe() { window.dispatchEvent(new CustomEvent('gf:context-refresh')); },
    get state() { return { members: this.members, roles: this.roles }; },
    // ---- integrantes de IA: entran por el MCP (su token) en vez de por email
    async loadAgents() {
      if (demo) return;
      const gen = this.gen;
      try {
        const agents = await agentsApi().list(this.tid);
        if (gen === this.gen) this.agents = agents || [];
      } catch (e) {
        if (gen === this.gen) { this.agents = []; this.loadError = 'No se pudieron leer los agentes. ' + this.explain(e); }
      }
    },
    get filteredAgents() { return M.filterAgents(this.agents, { q: this.q, show: this.show }); },
    /** Roles que se le pueden dar a una IA: nunca el de dueño; con ia:manage (sin equipo:manage), solo los que no ven más que uno. */
    get aiRoles() { return M.aiRoles(this.roles, { canManage: this.canManage, mine: app().me?.permissions || [] }); },
    get humanOwners() { return this.members.filter(m => m.active !== false); },
    instructions(name) { return routineInstructions(name); },
    /** La dirección del servidor MCP de Growthfy (la que se le da a Grok Bot) y lo que se le pide para que lo agregue. */
    get mcpUrl() { return mcpUrl(cfg.SUPABASE_URL); },
    get mcpPrompt() { return grokBotPrompt(this.mcpUrl); },
    async copyText(text, what = 'Copiado') { try { await navigator.clipboard.writeText(text); app().toast('success', what); } catch (_) { app().toast('error', 'No se pudo copiar', 'Seleccionalo y copialo a mano.'); } },
    openAgent(a) {
      this.ag = { ...a, edName: a.name, edRole: a.role?.id || '', edOwner: a.owner?.id || '' };
      this.agError = ''; this.agReveal = null; this.agHook = { open: false, url: '', auth: '', error: '' }; this.agTest = { busy: false, text: '', tone: '' };
      if (!this.$refs.agent.open) this.$refs.agent.showModal();
    },
    get agDirty() { const a = this.ag; return !!a && (a.edName.trim() !== a.name || a.edRole !== (a.role?.id || '') || a.edOwner !== (a.owner?.id || '')); },
    async agRun(fn, ok) {
      if (this.agBusy || !this.ag) return;
      this.agBusy = true; this.agError = '';
      try {
        const out = await fn();
        if (ok) app().toast('success', ok, this.ag.name);
        emitChange('member', 'team'); await this.loadAgents();
        const fresh = this.agents.find(x => x.id === this.ag.id); if (fresh) this.ag = { ...fresh, edName: fresh.name, edRole: fresh.role?.id || '', edOwner: fresh.owner?.id || '' };
        return out;
      } catch (e) { this.agError = this.explain(e); }
      finally { this.agBusy = false; }
    },
    saveAgent() { const a = this.ag; return this.agRun(() => agentsApi().update(a.id, { name: a.edName.trim() !== a.name ? a.edName.trim() : null, role: a.edRole !== a.role?.id ? a.edRole : null, owner: a.edOwner !== a.owner?.id ? a.edOwner : null }), 'Cambios guardados'); },
    toggleAgent() { const a = this.ag; return this.agRun(() => agentsApi().update(a.id, { active: !a.active }), a.active ? 'Desactivada: su token dejó de servir' : 'Activada: generale un token nuevo'); },
    async newAgentToken() {
      const t = await this.agRun(() => agentsApi().createToken(this.ag.id));
      if (t?.token) this.agReveal = { token: t.token, instructions: routineInstructions(this.ag.name) };
    },
    revokeAgentTokens() { return this.agRun(() => agentsApi().revokeTokens(this.ag.id), 'Acceso revocado: su token ya no sirve'); },
    async saveAgentHook() {
      this.agHook.error = endpointProblem(this.agHook); if (this.agHook.error) return;
      await this.agRun(() => agentsApi().endpoint(this.ag.id, { url: this.agHook.url.trim(), auth: authValue(this.agHook.auth) }), 'Avisos configurados');
      if (!this.agError) this.agHook = { open: false, url: '', auth: '', error: '' };
    },
    clearAgentHook() { return this.agRun(() => agentsApi().endpoint(this.ag.id, { clear: true }), 'Avisos por Growthfy Watch'); },
    /** «Probar avisos»: manda un aviso de prueba a su rutina y espera (hasta ~2 min, el envío sale cada minuto) a ver si llegó. */
    async testAgent() {
      if (!this.ag || this.agTest.busy) return;
      const id = this.ag.id;
      this.agTest = { busy: true, text: 'Enviando un aviso de prueba…', tone: '' };
      try {
        const t = await agentsApi().test(id);
        this.agTest.text = 'Esperando respuesta de ' + t.destination + ' (sale en menos de un minuto)…';
        for (let i = 0; i < 30; i++) {
          await new Promise(r => setTimeout(r, i ? 5000 : 1500));
          if (this.ag?.id !== id) return;
          const st = await agentsApi().testStatus(t.event_id);
          if (st.status === 'ok') { this.agTest = { busy: false, text: 'Llegó: ' + t.destination + ' recibió el aviso de prueba.', tone: 'ok' }; return; }
          if (st.status === 'failed') { this.agTest = { busy: false, text: 'No llegó: ' + (st.error || 'sin respuesta') + '. Revisá la Webhook URL y el Authorization header de su rutina.', tone: 'bad' }; return; }
        }
        this.agTest = { busy: false, text: 'Todavía no hubo respuesta: probá de nuevo en un rato.', tone: 'bad' };
      } catch (e) { this.agTest = { busy: false, text: this.explain(e), tone: 'bad' }; }
    },
    /** Para las alertas (entity_type member): abre la ficha de esa persona o de esa IA. */
    async openPerson(id) {
      if (demo && String(id || '').startsWith('bot-')) {
        if (await app().go('bots')) instanceOf('bots')?.openBot(id);
        return;
      }
      if (app().page !== 'team' && !(await app().go('team'))) return;
      if (!this.loaded) await this.load();
      else if (this.loading) await this.pendingLoad;
      this.tab = 'people';
      const a = this.agents.find(x => x.id === id);
      return a ? this.openAgent(a) : this.openMember(id);
    },

    // ---- derivados
    role(id) { return this.roles.find(r => r.id === id); },
    roleName(id) { return M.roleName(this.roles, id); },
    membersOf(roleId) { return M.membersOf(this.members, roleId); },
    peek(roleId) { return M.peek(this.members, roleId); },
    effectiveOf(m) { return permsOf(m, this.roles); },
    roleEffective(r) { return M.roleEffective(r); },
    ovText(m) { return M.ovText(m); },
    /** Tarifa por hora: sin «,00» cuando es un monto entero; con centavos solo si los tiene. */
    rateText(cents, currency) { return cents != null && Number(cents) % 100 === 0 ? this.fmtCentsShort(cents, currency) : this.fmtCents(cents, currency); },
    pending(m) { return !!m && this.pendingIds.includes(m.id); },
    utilOf(m) { return this.util[m.id] || null; },
    utilVisible(m) { return this.hoursOn && m.active !== false && (this.canSeeUtil || m.id === this.meId) && !!this.utilOf(m); },
    paceOf(pct) { return this.utilPace(pct); },
    get filtered() { return M.filterMembers(this.members, { q: this.q, show: this.show, roles: this.roles, meId: this.meId }); },
    get kpis() { return M.teamKpis(this.members, this.pendingIds, this.utilTotal); },
    permLabel(code) { return M.permLabel(code); },

    // ---- invitar
    openInvite() {
      if (!this.canManage) { if (this.canManageAI) this.openAddAI(); return; }
      this.invError = ''; this.invDone = null; this.invTried = false;
      this.inv = M.blankInvite(this.roles, this.meId);
      this.invOrig = JSON.stringify(this.inv);
      const d = this.$refs.invite; guardDialog(d, () => !this.invDone && JSON.stringify(this.inv) !== this.invOrig);
      if (!d.open) d.showModal();
      this.$nextTick(() => this.$refs.invName?.focus());
    },
    /** Sin equipo:manage pero con ia:manage: el mismo diálogo, solo para sumar una IA (no invita personas). */
    openAddAI() {
      if (!this.canManageAI) return;
      this.invError = ''; this.invDone = null; this.invTried = false;
      this.inv = { kind: 'human', name: '', email: '', title: '', owner: this.meId || '', role_id: '' };
      this.setInvKind('ai');
      this.invOrig = JSON.stringify(this.inv);
      const d = this.$refs.invite; guardDialog(d, () => !this.invDone && JSON.stringify(this.inv) !== this.invOrig);
      if (!d.open) d.showModal();
      this.$nextTick(() => this.$refs.invName?.focus());
    },
    /** Una IA entra por el MCP: sugiere el nombre («Grok de Ana») y un rol que gestione tareas. */
    setInvKind(kind) {
      if (kind === 'ai' && !this.canManageAI) return;
      if (kind === 'ai') this.inv = M.inviteAsAI(this.inv, { members: this.members, roles: this.roles, aiRoles: this.aiRoles });
      else this.inv.kind = kind;
    },
    /** Errores por campo de la invitación: { name, email, role_id } (persona) o { name, owner, role_id } (IA). */
    get invErrors() { return M.inviteErrors(this.inv || {}, { members: this.members, agents: this.agents, roles: this.roles }); },
    get invHint() { const n = Object.keys(this.invErrors).length; return !n ? '' : this.invTried ? plural1(n) : Object.values(this.invErrors)[0]; },
    closeInvite() { return closeGuarded(this.$refs.invite); },
    async saveInvite() {
      const v = this.inv, name = v.name.trim(), email = v.email.trim().toLowerCase();
      if (Object.keys(this.invErrors).length) { this.invTried = true; this.$nextTick(() => focusFirstError(this.$refs.invite)); return; }
      this.busy = true; this.invError = '';
      if (v.kind === 'ai') {
        // una IA: se crea el integrante y su acceso por MCP (token) en el mismo paso
        try {
          const a = await agentsApi().create({ name, owner: v.owner, role: v.role_id });
          const t = await agentsApi().createToken(a.id);
          this.invDone = { kind: 'ai', name, token: t.token, instructions: routineInstructions(name) };
          emitChange('member', 'team'); await this.reload();
        } catch (e) { this.invError = this.explain(e); app().toast('error', 'No se pudo sumar la IA', this.invError); }
        this.busy = false;
        return;
      }
      try {
        await api().invite({ name, email, role_id: v.role_id, title: v.title.trim() || null });
        this.invDone = { kind: 'human', name, email }; emitChange('member', 'team'); await this.reload();
      } catch (e) { this.invError = this.explain(e); app().toast('error', 'No se pudo enviar la invitación', this.invError); }
      this.busy = false;
    },

    async resendInvite(m) {
      if (!this.canManage || !m || this.resending) return;
      this.resending = true;
      try { await api().resendInvite(m.id); app().toast('success', 'Invitación reenviada', `Le mandamos un link nuevo a ${m.email}. El anterior ya no sirve.`); }
      catch (e) { app().toast('error', 'No se pudo reenviar la invitación', this.explain(e)); }
      this.resending = false;
    },

    // ---- persona
    async openMember(id) {
      if (!this.loaded) await this.load();
      if (this.loading) await new Promise(r => { const t = setInterval(() => { if (!this.loading) { clearInterval(t); r(); } }, 50); });
      const m = this.members.find(x => x.id === id);
      if (!m) return app().toast('error', 'No se encontró a esa persona', 'Puede que se haya dado de baja o que no tengas acceso.');
      this.ed = M.memberDraft(m, app().cfg.CURRENCY || 'ARS');
      this.edOrig = this.edKey(); this.edError = ''; this.edTried = false; this.calc = { salary: '', charges: '30' };
      guardDialog(this.$refs.member, () => this.canManage && this.edDirty);
      this.$refs.member.showModal();
    },
    get edMember() { return this.ed && this.members.find(m => m.id === this.ed.id); },
    edKey() { return M.draftKey(this.ed); },
    get edDirty() { return !!this.ed && this.edKey() !== this.edOrig; },
    get edDraft() { return M.draftPerms(this.ed); },
    get edRolePerms() { return this.ed ? this.roleEffective(this.role(this.ed.role_id)) : []; },
    get edEffective() { return this.ed ? M.draftEffective(this.ed, this.roles) : []; },
    edGroupCount(g) { return g.items.filter(i => this.edEffective.includes(i.code)).length; },
    get edOvCount() { const d = this.edDraft; return d.grants.length + d.denies.length; },
    /** Lo que se guardaría: solo los campos que cambiaron. */
    edPatch() { return M.memberPatch(this.edMember, this.ed, { showCapacity: this.showCapacity, canSeeCosts: this.canSeeCosts }); },
    /** Errores por campo de la ficha: { name, hours, cost, bill, general }. `general` = reglas del equipo (no son de un campo). */
    get edErrors() {
      if (!this.ed || !this.edMember) return {};
      return M.memberErrors(this.edMember, this.ed, { state: this.state, meId: this.meId, showCapacity: this.showCapacity, canSeeCosts: this.canSeeCosts });
    },
    get edProblem() { return Object.values(this.edErrors)[0] || ''; },
    /** Texto del pie junto a «Guardar»: por qué no se puede guardar (o cuántas cosas hay para revisar). */
    get edHint() {
      const e = this.edErrors, n = Object.keys(e).length;
      if (!this.edDirty) return 'Sin cambios';
      if (!n) return 'Hay cambios sin guardar';
      return this.edTried ? plural1(n) : (e.general || Object.values(e)[0]);
    },
    edShow(k) { return this.edTried && !!this.edErrors[k]; },
    focusFirst() { focusFirstError(this.$refs.member); },
    A_parse(h) { return A.parseDuration(h) || 0; },
    closeMember() { return closeGuarded(this.$refs.member); },
    get ownerLock() { return !!this.edMember?.is_owner; },
    /** Roles que se le pueden dar: a quien creó la agencia, solo los que tienen «*». */
    get edRoles() { return M.memberRoles(this.roles, this.edMember); },
    get monthlyHours() { return M.monthlyHours(this.ed?.hours); },
    get calcCost() { return M.costFromSalary(this.calc.salary, this.calc.charges, this.ed?.hours); },
    applyCalc() { if (this.calcCost) this.ed.cost = A.centsToInput(this.calcCost); },
    get edMargin() { return M.rateMargin(this.ed?.cost, this.ed?.bill); },
    removeExtra(i) { this.ed.extra.splice(i, 1); },
    async saveMember() {
      if (!this.canManage || !this.edDirty) return;
      if (this.edProblem) { this.edTried = true; this.$nextTick(() => focusFirstError(this.$refs.member)); return; }
      const p = this.edPatch(), id = this.ed.id, name = this.ed.name.trim();
      if (!Object.keys(p).length) return this.$refs.member.close();
      this.busy = true; this.edError = '';
      try {
        await api().updateMember(this.tid, id, p);
        this.$refs.member._gfDirty = null; this.$refs.member.close(); app().toast('success', 'Cambios guardados', name);
        emitChange('member', 'team'); await this.reload();
        if (id === this.meId) this.refreshMe();
      } catch (e) { this.edError = this.explain(e); app().toast('error', 'No se pudo guardar', this.edError); }
      this.busy = false;
    },

    // ---- roles
    openRole(r = null, copy = false) {
      if (!r && !this.canManage) return;
      this.rlError = ''; this.rlTried = false;
      this.rl = M.roleDraft(r, copy);
      this.rlOrig = this.rlKey(); guardDialog(this.$refs.role, () => this.canManage && this.rlDirty);
      this.$refs.role.showModal(); if (!r || copy) this.$nextTick(() => { this.$refs.rlName?.focus(); this.$refs.rlName?.select(); });
    },
    rlKey() { return M.roleKey(this.rl); },
    get rlDirty() { return !!this.rl && this.rlKey() !== this.rlOrig; },
    closeRole() { return closeGuarded(this.$refs.role); },
    get rlReadOnly() { return !this.canManage; },
    /** «Empezar desde»: un rol de fábrica o uno existente. */
    get rlSources() { return M.roleSources(this.roles); },
    applySource(key) { if (key) this.rl.perms = M.sourcePerms(this.roles, key); },
    get rlEffective() { return effective({ role: this.rl?.perms || [] }); },
    groupCount(g, eff = this.rlEffective) { return g.items.filter(i => eff.includes(i.code)).length; },
    /** ¿El permiso está prendido solo porque lo incluye otro (IMPLIED: clientes:portal por clientes:manage, horas:own por horas:view_all, proyectos:edit y proyectos:fees por proyectos:manage)? */
    impliedOn(code, perms = this.rl?.perms || []) { return M.impliedOn(code, perms); },
    impliedShort(code) { return M.impliedShort(code); },
    viaWildcard(code, perms = this.rl?.perms || []) { return M.viaWildcard(code, perms); },
    get rlWildcards() { return M.wildcards(this.rl?.perms); },
    removeWildcard(p) { this.rl.perms = this.rl.perms.filter(x => x !== p); },
    toggleRolePerm(code) { this.rl.perms = togglePerm(this.rl.perms, code); },
    toggleGroup(g) { this.rl.perms = M.toggleGroup(this.rl.perms, g); },
    /** Errores por campo del rol: { name, perms, general }. */
    get rlErrors() { return this.rl ? M.roleErrors(this.rl, { state: this.state, meId: this.meId }) : {}; },
    get rlProblem() { return Object.values(this.rlErrors)[0] || ''; },
    get rlHint() {
      const e = this.rlErrors, n = Object.keys(e).length;
      if (this.rl?.id && !this.rlDirty) return 'Sin cambios';
      if (!n) return this.rlDirty ? 'Hay cambios sin guardar' : '';
      return this.rlTried ? plural1(n) : (e.general || Object.values(e)[0]);
    },
    rlShow(k) { return this.rlTried && !!this.rlErrors[k]; },
    async saveRole() {
      if (!this.canManage) return this.$refs.role.close();
      if (this.rl.id && !this.rlDirty) return;
      if (this.rlProblem) { this.rlTried = true; this.$nextTick(() => focusFirstError(this.$refs.role)); return; }
      const r = this.rl, v = { name: r.name.trim(), perms: sortPerms(r.perms) };
      const mine = r.id && this.role(r.id) && this.membersOf(r.id).some(m => m.id === this.meId);
      this.busy = true; this.rlError = '';
      try {
        r.id ? await api().updateRole(this.tid, r.id, v) : await api().createRole(this.tid, v);
        this.$refs.role._gfDirty = null; this.$refs.role.close(); app().toast('success', r.id ? 'Rol actualizado' : 'Rol creado', v.name + (r.id ? ' · vale al instante para quienes lo tienen.' : ''));
        emitChange('role', 'team'); await this.reload(); if (mine) this.refreshMe();
      } catch (e) { this.rlError = this.explain(e); app().toast('error', 'No se pudo guardar el rol', this.rlError); }
      this.busy = false;
    },
    askDeleteRole(r) {
      if (this.membersOf(r.id).length) return app().toast('error', 'No se puede eliminar el rol', `Lo tienen ${this.plural(this.membersOf(r.id).length, 'persona', 'personas')}: reasignalas antes.`);
      this.delRole = r; this.$refs.role.open && this.$refs.role.close(); this.$refs.confirm.showModal();
    },
    async confirmDeleteRole() {
      const r = this.delRole; if (!r) return; this.busy = true;
      try { await api().deleteRole(this.tid, r.id); this.$refs.confirm.close(); app().toast('success', 'Rol eliminado', r.name); emitChange('role', 'team'); await this.reload(); }
      catch (e) { this.$refs.confirm.close(); app().toast('error', 'No se pudo eliminar el rol', this.explain(e)); }
      this.busy = false;
    },

    // ---- matriz de permisos (edición directa de todos los roles; se guarda junta)
    resetMatrix() { this.mx = M.matrixOf(this.roles); this.mxError = ''; },
    mxHas(r, code) { return effective({ role: this.mx[r.id] || [] }).includes(code); },
    mxVia(r, code) { return this.viaWildcard(code, this.mx[r.id] || []); },
    mxViaText(r, code) { return M.viaText(this.mx[r.id] || [], code); },
    mxLocked(r, code) { return this.impliedOn(code, this.mx[r.id] || []); },
    mxToggle(r, code) { if (!this.canManage || this.busy || this.mxLocked(r, code)) return; this.mx = M.matrixToggle(this.mx, r, code); this.mxError = ''; },
    get mxChanged() { return M.matrixChanged(this.roles, this.mx); },
    get mxProblem() { return M.matrixProblem(this.state, this.mx, this.meId); },
    async saveMatrix() {
      if (!this.canManage || !this.mxChanged.length) return;
      if (this.mxProblem) return (this.mxError = this.mxProblem);
      const list = this.mxChanged, me = this.members.find(m => m.id === this.meId);
      this.busy = true; this.mxError = '';
      try {
        for (const r of list) await api().updateRole(this.tid, r.id, { perms: sortPerms(this.mx[r.id]) });
        app().toast('success', list.length === 1 ? 'Rol actualizado' : 'Roles actualizados', list.map(r => r.name).join(', '));
        emitChange('role', 'team'); await this.reload(); if (me && list.some(r => r.id === me.role_id)) this.refreshMe();
      } catch (e) { this.mxError = this.explain(e); await this.reload(); }
      this.busy = false;
    },
    mxCheck() { const el = this.$refs.mxWrap; if (el) this.mxScroll = { left: el.scrollLeft > 1, right: el.scrollLeft + el.clientWidth < el.scrollWidth - 1 }; },

    // ---- paleta ⌘K
    search(q) {
      if (!this.canView) return [];
      if (!this.loaded) { this.load(); return []; }
      if (!q) return [];
      return this.members.filter(m => `${m.name} ${m.email} ${m.title || ''}`.toLowerCase().includes(q))
        .map(m => ({ label: m.name, sub: m.title || this.roleName(m.role_id), icon: 'user', run: async () => { if (!(await app().go('team'))) return; this.tab = 'people'; this.openMember(m.id); } }));
    },
    commands() {
      if (!this.canManage && this.canManageAI) return [
        { label: 'Sumar una IA al equipo', icon: 'sparkles', run: async () => { if (!(await app().go('team'))) return; this.tab = 'people'; this.$nextTick(() => this.openAddAI()); } },
      ];
      return this.canManage ? [
        { label: 'Invitar a una persona', icon: 'send', run: async () => { if (!(await app().go('team'))) return; this.tab = 'people'; this.$nextTick(() => this.openInvite()); } },
        ...(this.canManageAI ? [{ label: 'Sumar una IA al equipo', icon: 'sparkles', run: async () => { if (!(await app().go('team'))) return; this.tab = 'people'; this.$nextTick(() => { this.openInvite(); this.setInvKind('ai'); }); } }] : []),
        { label: 'Nuevo rol', icon: 'key', run: async () => { if (!(await app().go('team'))) return; this.tab = 'roles'; this.$nextTick(() => this.openRole()); } },
      ] : [];
    },
  };
}

register({
  id: 'team', component: teamPage,
  search: q => instanceOf('team')?.search(q) || [], commands: () => instanceOf('team')?.commands() || [],
});
