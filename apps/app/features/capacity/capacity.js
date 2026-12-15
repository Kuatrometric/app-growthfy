// Módulo Capacidad: planificación semanal del equipo (allocation) contra la capacidad de cada persona, por proyecto,
// con lo cargado de verdad (time_entry) para las semanas pasadas y la actual. Las reglas y los cálculos viven en
// packages/client/src/capacity/model.js (los comparte con la pantalla de React, apps/web/src/features/capacity/).
import { app, emitChange, helpers, register, instanceOf, store, guardDialog, closeGuarded, focusFirstError, shortcutBlocked } from '../../js/core.js';
import * as A from '../../../../packages/core/src/agency.js';
import { api } from '../../../../packages/client/src/capacity/index.js';
import * as M from '../../../../packages/client/src/capacity/model.js';

const { MSG, P, SPANS, STATE_TEXT, STATE_TONE, CAP_ICON, akey } = M;
export { cellState, planCell, copyWeekPlan, weeksUntil, repeatPlan, weeksOfMonth, distribute, retainerMonthCheck, realByMemberWeek, plannable } from '../../../../packages/client/src/capacity/model.js';

/** Texto de horas para planificar (decimal, como se planifica): «32» o «28,5». Sin la «h»: el que lo usa la agrega. */
export const hText = min => M.hoursNum(helpers.num, min);

// ================================================================ componente
const blankTool = () => ({ ...M.blankTool(), error: '', errs: {}, busy: false });

function capacityPage() {
  return {
    ...helpers, SPANS, STATE_TEXT, STATE_TONE, CAP_ICON, hText,
    addWeek(w, n) { return w ? A.addDays(w, 7 * n) : ''; },
    weekCount(a, b) { return M.weeksUntil(a, b).length; },
    loaded: false, loading: false, loadError: '', busy: false, gen: 0,
    tab: ['team', 'projects'].includes(store.get('capTab')) ? store.get('capTab') : 'team',
    span: SPANS.includes(Number(store.get('capSpan'))) ? Number(store.get('capSpan')) : 6,
    start: '', mWeek: 0, showReal: store.get('capReal', '1') === '1',
    members: [], clients: [], projects: [], allocs: [], real: null, realAll: false,
    board: M.capacityBoard({}), extra: {}, expanded: {}, addSel: {}, savingKey: '', flash: '',
    tool: blankTool(), toolSnap: '',

    init() {
      this.start = A.weekStart(app().today);
      const maybeLoad = () => { if (app().view === 'app' && app().page === 'capacity' && !this.loaded) this.load(); };
      this.$watch('$store.app.page', maybeLoad); this.$watch('$store.app.view', maybeLoad);
      window.addEventListener('gf:context', () => { this.loaded = false; this.allocs = []; this.real = null; this.extra = {}; this.expanded = {}; this.reindex(); maybeLoad(); });
      window.addEventListener('gf:data-changed', e => {
        const t = e.detail?.table; if (e.detail?.source === 'capacity') return;
        if (['allocation', 'member', 'project', 'client', 'time_entry'].includes(t)) { if (app().page === 'capacity' && this.loaded) this.load(true); else this.loaded = false; }
      });
      window.addEventListener('gf:key', e => this.onKey(e.detail));
      window.addEventListener('gf:refresh', e => { if (e.detail?.page === 'capacity' && this.loaded) this.load(true); });   // refresco automático del shell
      this.$watch('tab', t => store.set('capTab', t));
      this.$watch('span', n => { store.set('capSpan', String(n)); if (this.mWeek >= n) this.mWeek = 0; this.loaded && this.loadPlan(); });
      this.$watch('start', () => this.loaded && this.loadPlan());
      this.$watch('showReal', v => store.set('capReal', v ? '1' : '0'));
      maybeLoad();
    },

    // ---------------------------------------------------------------- permisos
    get meId() { return app().me?.id; },
    get canManage() { return app().has(P.MANAGE); },
    get canViewTeam() { return app().has(P.VIEW); },

    // ---------------------------------------------------------------- semanas
    get weeks() { return A.weeksFrom(this.start || A.weekStart(app().today), this.span); },
    get thisWeek() { return A.weekStart(app().today); },
    get isTodayVisible() { return this.weeks.includes(this.thisWeek); },
    get rangeLabel() { const w = this.weeks; return w.length ? this.fmtShort(w[0]) + ' – ' + this.fmtShort(A.addDays(w[w.length - 1], 6)) : ''; },
    weekHead(w) { return this.fmtShort(w); },
    weekSub(w) { return w === this.thisWeek ? 'Esta semana' : w < this.thisWeek ? 'Pasada' : ''; },
    goWeek(n) { this.start = n === 0 ? this.thisWeek : A.addDays(this.start, 7 * n); if (n === 0) this.mWeek = 0; },
    get mW() { return this.weeks[this.mWeek] || this.weeks[0]; },

    // ---------------------------------------------------------------- carga
    async load(silent = false) {
      this.loaded = true; if (!silent) this.loading = true; this.loadError = '';
      try {
        Object.assign(this, await api().refs(app().tenant.id)); this.projects = A.withClientArchive(this.projects, this.clients);
        await this.loadPlan();
      } catch (e) { this.loadError = 'No se pudo cargar la capacidad: ' + this.msg(e); }
      this.loading = false;
    },
    async loadPlan() {
      const g = ++this.gen, w = this.weeks, tid = app().tenant?.id; if (!tid) return;
      const r = M.planRange(w, app().today);
      this.busy = true;
      try {
        // sin el módulo Horas no hay «real» que superponer
        const [allocs, real] = await Promise.all([api().allocations(tid, r.from, r.to), !app().hoursOn ? Promise.resolve(null) : r.hasPast ? api().entries(tid, r.realFrom, r.realTo).catch(() => null) : Promise.resolve([])]);
        if (g !== this.gen) return;
        this.allocs = allocs; this.real = real ? M.realByMemberWeek(real) : null; this.realAll = app().has(P.H_ALL);
        this.reindex();
      } catch (e) { if (g === this.gen) this.loadError = 'No se pudo cargar la planificación: ' + this.msg(e); }
      if (g === this.gen) this.busy = false;
    },
    /** Recalcula el tablero (packages/client/src/capacity/model.js) con lo que hay cargado. */
    reindex() {
      this.board = M.capacityBoard({ members: this.members, clients: this.clients, projects: this.projects, allocs: this.allocs, weeks: this.weeks,
        real: this.real, realAll: this.realAll, meId: this.meId, canViewTeam: this.canViewTeam, thisWeek: this.thisWeek });
    },

    // ---------------------------------------------------------------- referencias (del tablero)
    memberById(id) { return this.board.memberById(id); },
    projectById(id) { return this.board.projectById(id); },
    isInternal(p) { return this.board.isInternal(p); },
    projectName(id) { return this.board.projectName(id); },
    clientLabel(id) { return this.board.clientLabel(id); },
    get rows() { return this.board.rows; },
    get onlyOwn() { return !this.canViewTeam; },
    get projectGroups() { return this.board.projectGroups; },
    isMonthlyP(p) { return p.kind === 'retainer'; },
    get retainers() { return this.board.retainers; },

    // ---------------------------------------------------------------- celdas persona × semana
    c(mid, w) { return this.board.c(mid, w); },
    st(mid, w) { return this.board.st(mid, w); },
    fill(mid, w) { return this.board.fill(mid, w); },
    realMin(mid, w) { return this.board.realMin(mid, w); },
    hasReal(mid, w) { return this.showReal && this.realMin(mid, w) != null; },
    realPos(mid, w) { return this.board.realPos(mid, w); },
    cellTitle(mid, w) {
      const x = this.c(mid, w), m = this.memberById(mid), r = this.realMin(mid, w);
      return `${m?.name || ''}, semana del ${this.fmtShort(w)}: ${this.hoursText(x.planned)} planificadas de ${this.hoursText(x.capacity)} (${STATE_TEXT[this.st(mid, w)].toLowerCase()})`
        + (r != null ? `. Cargadas: ${this.hoursText(r)}` : '');
    },
    freeText(mid, w) { const x = this.c(mid, w); return x.over ? this.hoursText(x.planned - x.capacity) + ' de más' : this.hoursText(x.capacity - x.planned) + ' libres'; },
    overCount(w) { return this.board.overCount(w); },
    total(w) { return this.board.total(w); },
    get kpi() { return this.board.kpi; },

    // ---------------------------------------------------------------- filas por proyecto (al expandir)
    toggle(mid) { this.expanded = { ...this.expanded, [mid]: !this.expanded[mid] }; },
    memberProjects(mid) { return this.board.memberProjects(mid, this.extra[mid]); },
    addOptions(mid) { return this.board.addOptions(mid, this.extra[mid]); },
    addProjectRow(mid) {
      const pid = this.addSel[mid]; if (!pid) return;
      this.extra = { ...this.extra, [mid]: [...new Set([...(this.extra[mid] || []), pid])] };
      this.addSel = { ...this.addSel, [mid]: '' };
      this.$nextTick(() => document.querySelector(`[data-module="capacity"] [data-grid]:not([hidden]) input[data-m="${mid}"][data-p="${pid}"]:not(:disabled)`)?.focus());
    },
    removeExtra(mid, pid) { this.extra = { ...this.extra, [mid]: (this.extra[mid] || []).filter(x => x !== pid) }; },
    isExtra(mid, pid) { return !this.board.rowTotal(mid, pid) && (this.extra[mid] || []).includes(pid); },
    cellVal(mid, pid, w) { const m = this.board.allocMinutes(mid, pid, w); return m ? hText(m) : ''; },
    cellAria(mid, pid, w) { return `${this.memberById(mid)?.name || ''}, ${this.projectName(pid)}, semana del ${this.fmtShort(w)}`; },
    async editCell(mid, pid, w, el) {
      const key = akey(mid, pid, w);
      if (!this.canManage) { el.value = this.cellVal(mid, pid, w); return app().toast('error', 'Solo lectura', MSG.noPerm); }
      const r = M.cellEdit(this.board.byKey[key], el.value, { member_id: mid, project_id: pid, week_start: w });
      if (r.error) { el.value = this.cellVal(mid, pid, w); return app().toast('error', r.error.title, r.error.text); }
      if (r.none) { el.value = this.cellVal(mid, pid, w); return; }
      this.savingKey = key;
      const ok = await this.applyOps([r.op]);
      if (!ok) el.value = this.cellVal(mid, pid, w);
      this.savingKey = '';
    },
    cellKey(ev) {
      const el = ev.target;
      if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); el.value = el.dataset.orig ?? el.value; el.blur(); return; }
      if (ev.key === 'Enter') {
        ev.preventDefault();
        const scope = el.closest('[data-grid]'), all = [...scope.querySelectorAll('input.cap-in:not(:disabled)')], same = all.filter(x => x.dataset.w === el.dataset.w);
        const next = same[same.indexOf(el) + 1]; next ? next.focus() : el.blur();
      }
    },

    /** Escribe y actualiza la grilla con lo que devolvió la base. */
    async applyOps(ops) {
      if (!ops.length) return true;
      try {
        this.allocs = M.mergeApplied(this.allocs, await api().apply(ops));
        this.reindex(); emitChange('allocation', 'capacity');
        return true;
      } catch (e) { app().toast('error', 'No se pudo guardar la planificación', this.msg(e)); if (this.$refs.toolDlg?.open) this.tool.error = this.msg(e); return false; }
    },

    // ---------------------------------------------------------------- proyectos × semanas
    get projectRows() { return this.board.projectRows; },
    pw(pid, w) { return this.board.pw(pid, w); },
    monthChecks(p) { return this.board.monthChecks(p); },
    monthName(per) { return new Intl.DateTimeFormat('es-AR', { month: 'short', timeZone: 'UTC' }).format(A.dayNum(per) * 864e5).replace('.', ''); },
    peopleOn(pid, w) { return this.rows.filter(m => this.board.byKey[akey(m.id, pid, w)]).map(m => `${m.name}: ${this.hoursText(this.board.byKey[akey(m.id, pid, w)].minutes)}`).join('\n'); },
    get overRetainers() { return this.board.overRetainers; },

    // ---------------------------------------------------------------- foco desde las alertas
    async focusMember(member_id) {
      if (app().page !== 'capacity') app().go('capacity');
      this.tab = 'team';
      if (!this.loaded) await this.load(); else if (this.loading) await new Promise(r => { const t = setInterval(() => { if (!this.loading) { clearInterval(t); r(); } }, 50); });
      if (!this.isTodayVisible) { this.start = this.thisWeek; await this.loadPlan(); }
      const overIdx = this.weeks.findIndex(w => this.c(member_id, w).over);
      this.mWeek = overIdx >= 0 ? overIdx : Math.max(0, this.weeks.indexOf(this.thisWeek));
      this.expanded = { ...this.expanded, [member_id]: true };
      this.flash = member_id;
      await this.$nextTick();
      requestAnimationFrame(() => {
        const el = document.querySelector(`[data-module="capacity"] [data-grid]:not([hidden]) [data-member="${member_id}"]`);
        if (el && el.offsetParent !== null) el.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
        else document.querySelectorAll(`[data-module="capacity"] [data-member="${member_id}"]`).forEach(x => x.offsetParent && x.scrollIntoView({ block: 'center' }));
      });
      clearTimeout(this._flashT); this._flashT = setTimeout(() => { this.flash = ''; }, 2400);
      if (!this.memberById(member_id) || !this.rows.some(m => m.id === member_id)) app().toast('info', 'No ves a esa persona', 'Está inactiva o no tenés permiso para ver su planificación.');
    },

    // ---------------------------------------------------------------- herramientas
    openTool(kind, preset = {}) {
      if (!this.canManage) return app().toast('error', 'Solo lectura', MSG.noPerm);
      const t = { ...blankTool(), ...M.newTool(kind, { weeks: this.weeks, thisWeek: this.thisWeek, preset }) };
      if (kind === 'retainer') { t.project_id ||= this.retainers[0]?.id || ''; this.fillRetainer(t); }
      this.tool = t; this.toolSnap = this.toolKey;
      this.$refs.toolDlg.showModal();
      guardDialog(this.$refs.toolDlg, () => this.toolKey !== this.toolSnap);
    },
    get toolKey() { const t = this.tool; return JSON.stringify([t.scope, t.member_id, t.target, t.project_id, t.from, t.until, t.hours, t.period, t.people]); },
    closeTool() { return closeGuarded(this.$refs.toolDlg); },
    focusToolErr() { focusFirstError(this.$refs.toolDlg); },
    get toolErrCount() { return Object.keys(this.tool.errs || {}).length; },
    fillRetainer(t = this.tool) {
      Object.assign(t, M.retainerDefaults(t, { project: this.projectById(t.project_id), allocs: this.allocs, rows: this.rows, num: helpers.num }));
    },
    get toolWeeks() { return M.toolWeeks(this.thisWeek); },
    get toolPeriods() { return M.toolPeriods(app().today); },
    periodLabel(per) { return new Intl.DateTimeFormat('es-AR', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(A.dayNum(per) * 864e5); },
    togglePerson(id) { const t = this.tool; t.people = t.people.includes(id) ? t.people.filter(x => x !== id) : [...t.people, id]; },
    get retainerPreview() { return M.retainerPreview(this.tool, this.allocs); },
    async runTool() {
      const t = this.tool; t.error = ''; t.errs = {};
      const errs = M.toolErrors(t);
      if (Object.keys(errs).length) { t.errs = errs; this.$nextTick(() => this.focusToolErr()); return; }
      try {
        t.busy = true;
        const source = t.kind === 'copy' ? await api().allocations(app().tenant.id, M.copySource(t), M.copySource(t)) : [];
        const r = M.toolOps(t, { allocs: this.allocs, rows: this.rows, projectById: id => this.projectById(id), source, fmtShort: d => this.fmtShort(d) });
        if (r.error) { t.busy = false; t.error = r.error; return; }
        const ok = await this.applyOps(r.ops);
        t.busy = false;
        if (!ok) return;
        this.$refs.toolDlg.close();
        app().toast('success', M.TOOL_DONE[t.kind], this.plural(r.ops.filter(o => o.minutes > 0).length, 'asignación guardada', 'asignaciones guardadas') + '.');
        if (t.kind === 'copy' && !this.weeks.includes(t.target)) this.start = t.target;
      } catch (e) { t.busy = false; t.error = this.msg(e); app().toast('error', 'No se pudo guardar la planificación', this.msg(e)); }
    },

    // ---------------------------------------------------------------- atajos y paleta
    onKey(e) {
      if (app().page !== 'capacity' || !this.loaded) return;
      if (shortcutBlocked(e)) return;
      if (e.key === '[') { e.preventDefault(); this.goWeek(-1); }
      else if (e.key === ']') { e.preventDefault(); this.goWeek(1); }
    },
    commands() {
      const go = fn => () => { app().go('capacity'); requestAnimationFrame(() => setTimeout(fn, this.loaded ? 0 : 400)); };
      const list = [{ label: 'Planificar capacidad', icon: 'gauge', run: go(() => { this.tab = 'team'; }) }];
      if (app().has(P.MANAGE)) list.push(
        { label: 'Copiar la semana anterior (capacidad)', icon: 'copy', run: go(() => this.openTool('copy')) },
        { label: 'Planificar un proyecto mensual', icon: 'repeat', run: go(() => this.openTool('retainer')) });
      return list;
    },
  };
}

register({
  id: 'capacity', component: capacityPage,
  commands: () => instanceOf('capacity')?.commands() || [{ label: 'Planificar capacidad', icon: 'gauge', run: () => Alpine.store('app').go('capacity') }],
});
