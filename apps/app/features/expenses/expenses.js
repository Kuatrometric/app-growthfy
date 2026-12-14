// Módulo Gastos: freelancers, herramientas, pauta y otros gastos, por mes. Los gastos pagados por cuenta del cliente (`pass_through` en la base:
// pauta u otro gasto que la agencia paga y le corresponde al cliente) no cuentan como costo ni ingreso de la agencia; los re-facturables aparecen en Facturación → «Por facturar».
// Contrato: docs/DATA-MODEL.md → expense, fx_rate.
import { app, emitChange, cfg, helpers, register, instanceOf, LABELS, CURRENCIES, guardDialog, closeGuarded, focusFirstError, shortcutBlocked, isDenied } from '../../js/core.js';
import * as A from '../../../../packages/core/src/agency.js';
import { api } from '../../../../packages/client/src/expenses/index.js';
import { LOCKED, MANAGE, NO_PERM, VIEW, PASS, PASS_HELP, expenseFieldErrors, expenseTotals, filterExpenses, monthName, monthOptions, shiftMonth, newExpenseDraft, expenseDraft,
  proposedFx, expenseRow, draftConverted, invoiceText, lockText, lockButton } from '../../../../packages/client/src/expenses/model.js';

const base = () => cfg.CURRENCY || 'ARS';

export { expenseTotals };   // vive en packages/client/src/expenses/model.js (la comparte apps/web)

// ---------------------------------------------------------------- componente

function expensesPage() {
  return {
    ...helpers, cfg, LABELS, CURRENCIES, PASS, PASS_HELP,
    loaded: false, loading: false, loadError: '', busy: false, gen: 0, loadPromise: null,
    expenses: [], clients: [], projects: [], rates: [], invoices: [],
    month: '', q: '', fKind: '', fClient: '', fProject: '', fPass: '', showFilters: false,
    draft: null, snap: '', tried: false, error: '', toDelete: null,

    init() {
      this.month = app().today.slice(0, 7);
      const maybeLoad = () => { if (app().view === 'app' && app().page === 'expenses' && app().has(VIEW) && !this.loaded) this.load(); };
      this.$watch('$store.app.page', maybeLoad); this.$watch('$store.app.view', maybeLoad);
      window.addEventListener('gf:context', () => { this.loaded = false; this.expenses = []; this.$refs.drawer?.open && this.$refs.drawer.close(); maybeLoad(); });
      window.addEventListener('gf:data-changed', e => {
        if (e.detail?.source === 'expenses') return;
        if (['expense', 'invoice', 'invoice_line', 'client', 'project', 'fx_rate', 'tenant_settings'].includes(e.detail?.table)) { this.loaded = false; maybeLoad(); }
      });
      window.addEventListener('gf:key', e => this.onKey(e.detail));
      window.addEventListener('gf:refresh', e => { if (e.detail?.page === 'expenses' && this.loaded) this.load(); });   // refresco automático del shell
      maybeLoad();
    },

    readAmount: A.toCents,
    /** Símbolo de la moneda para etiquetas («$», «US$»); nunca el código pelado. */
    curLabel(c) { return { ARS: '$', USD: 'US$', EUR: '€' }[c] || c; },
    get canView() { return app().has(VIEW); },
    get canManage() { return app().has(MANAGE); },
    get reportCur() { return cfg.REPORT_CURRENCY || base(); },

    async load() {
      const gen = ++this.gen;
      this.loaded = true; this.loading = true; this.loadError = '';
      this.loadPromise = (async () => {
        try { const d = await api().load(); if (gen === this.gen) { Object.assign(this, d); this.projects = A.withClientArchive(this.projects, this.clients); } }
        catch (e) { if (gen === this.gen) this.loadError = 'No se pudieron cargar los gastos: ' + this.msg(e); }
        if (gen === this.gen) this.loading = false;
      })();
      return this.loadPromise;
    },
    async ready() { if (!this.loaded) this.load(); await this.loadPromise; },

    // ---- lectura
    client(id) { return this.clients.find(c => c.id === id); },
    project(id) { return this.projects.find(p => p.id === id); },
    invoice(id) { return this.invoices.find(i => i.id === id); },
    whereText(x) { return [this.client(x.client_id)?.name, this.project(x.project_id)?.name].filter(Boolean).join(' · '); },
    invoiceText(x) { return invoiceText(this.invoice(x.invoice_id)); },
    get clientOptions() { return this.clients.filter(c => !c.archived_at); },
    get filterProjects() { return this.projects.filter(p => !this.fClient || p.client_id === this.fClient); },
    get monthLabel() { return this.month ? monthName(this.month) : 'Todos los meses'; },
    get monthOptions() { return monthOptions(this.expenses, app().today, this.month); },
    get prevMonthCount() { if (!this.month) return 0; const p = shiftMonth(this.month, -1); return this.expenses.filter(x => String(x.date).slice(0, 7) === p).length; },
    shiftMonth(n) { this.month = shiftMonth(this.month || app().today.slice(0, 7), n); },
    get shown() {
      return filterExpenses(this.expenses, { month: this.month, q: this.q, kind: this.fKind, client: this.fClient, project: this.fProject, pass: this.fPass },
        x => [this.whereText(x), this.lbl('expenseKind', x.kind)].join(' '));
    },
    get totals() { return expenseTotals(this.shown, this.reportCur, { rates: this.rates, base: base() }); },
    /** KPI «Por moneda»: la moneda de reporte primero; las demás van debajo, un escalón más chicas (.money-pair). */
    get curLines() { const r = this.reportCur; return [...this.totals.byCurrency].sort((a, b) => (b.currency === r) - (a.currency === r)); },
    get filterCount() { return [this.fKind, this.fClient, this.fProject, this.fPass].filter(Boolean).length; },
    get kindChoices() { return [{ id: '', label: 'Todos los tipos' }, ...Object.entries(LABELS.expenseKind).map(([id, label]) => ({ id, label }))]; },
    get clientChoices() { return [{ id: '', label: 'Todos los clientes' }, ...this.clientOptions.map(c => ({ id: c.id, label: c.name }))]; },
    get projectChoices() { return [{ id: '', label: 'Todos los proyectos' }, ...this.filterProjects.map(p => ({ id: p.id, label: p.name }))]; },
    get filtersActive() { return !!(this.q || this.filterCount); },
    clearFilters() { this.q = ''; this.fKind = ''; this.fClient = ''; this.fProject = ''; this.fPass = ''; },
    onFilterClient() { if (this.fProject && this.project(this.fProject)?.client_id !== this.fClient) this.fProject = ''; },

    // ---- edición
    get locked() { return !!this.draft?.invoice_id; },
    get dirty() { return !!this.draft && JSON.stringify(this.draft) !== this.snap; },
    get lockInvoice() { return this.invoice(this.draft?.invoice_id); },
    /** Texto del aviso de un gasto que ya está en una factura (borrador o emitida). */
    get lockText() { return lockText(this.lockInvoice, this.client(this.draft?.client_id)?.name); },
    get lockButton() { return lockButton(this.lockInvoice); },
    /** Errores por campo (se recalculan mientras se escribe, una vez que se intentó guardar). */
    get errs() { return this.tried && this.draft && this.editable ? expenseFieldErrors(this.toRow(), { projects: this.projects, baseCurrency: base() }) : {}; },
    get errCount() { return Object.keys(this.errs).length; },
    get errSummary() { const v = Object.values(this.errs); return v[0] + (v.length > 1 ? ` (y ${v.length - 1} más para revisar)` : ''); },
    showError() { focusFirstError(this.$refs.drawer); },
    async closeDrawer() { return closeGuarded(this.$refs.drawer); },
    openDrawer() { const d = this.$refs.drawer; guardDialog(d, () => this.dirty && this.editable); this.snap = JSON.stringify(this.draft); this.tried = false; this.error = ''; d.showModal(); },
    get editable() { return this.canManage && !this.locked; },
    get draftProjects() { return this.projects.filter(p => p.client_id === this.draft?.client_id && (!p.archived_at || p.id === this.draft?.project_id)); },
    get draftIsFx() { return !!this.draft && this.draft.currency !== base(); },
    get draftConverted() { return draftConverted(this.draft, base()); },
    async openCreate({ client_id = '', project_id = '' } = {}) {
      await this.ready();
      if (!this.canManage) { app().toast('error', NO_PERM, 'Pedile a quien administra la agencia el permiso de gastos.'); return; }
      const p = project_id ? this.project(project_id) : null;
      const date = app().today;
      this.draft = newExpenseDraft({ date, currency: base(), client_id: client_id || p?.client_id || '', project_id: p?.id || '' });
      this.openDrawer();
      this.$nextTick(() => document.getElementById('exp-desc')?.focus());
    },
    openExpense(x) {
      this.draft = expenseDraft(x);
      this.openDrawer();
    },
    setKind(k) {
      const d = this.draft; d.kind = k;
      // La pauta suele pagarse por cuenta del cliente: se propone pass-through y re-facturable (se puede destildar).
      if (!d.id && !d.kindTouched) { d.pass_through = k === 'ad_spend'; d.rebillable = k === 'ad_spend'; }
    },
    refreshFx() {
      const d = this.draft; if (d.fxTouched) return;
      d.fx = proposedFx(d, this.rates, base());
    },
    onClient(id) { const d = this.draft; d.client_id = id; if (d.project_id && this.project(d.project_id)?.client_id !== id) d.project_id = ''; if (!id) { d.pass_through = false; d.rebillable = false; } },
    toRow() { return expenseRow(this.draft, base()); },
    explain(e) {
      if (isDenied(e)) return NO_PERM;
      if (e?.code === 'PGRST116' && this.draft?.id) return LOCKED;
      return this.msg(e);
    },
    async save() {
      if (!this.editable || this.busy) return;
      const row = this.toRow();
      this.tried = true; this.error = '';
      if (this.errCount) { this.$nextTick(() => this.showError()); return; }
      this.busy = true;
      try {
        await api().save(row);
        this.snap = JSON.stringify(this.draft); this.$refs.drawer.close(); emitChange('expense', 'expenses');
        app().toast('success', row.id ? 'Gasto actualizado' : 'Gasto cargado', `${row.description} · ${this.fmtCents(row.amount_cents, row.currency)}`);
        if (String(row.date).slice(0, 7) !== this.month && this.month) this.month = row.date.slice(0, 7);
        await this.load();
      } catch (e) { this.error = this.explain(e); app().toast('error', 'No se pudo guardar el gasto', this.error); }
      this.busy = false;
    },
    askDelete() { this.toDelete = this.draft; this.$refs.confirm.showModal(); },
    async confirmDelete() {
      this.busy = true;
      try {
        await api().remove(this.toDelete.id);
        this.$refs.confirm.close(); this.snap = JSON.stringify(this.draft); this.$refs.drawer.close(); emitChange('expense', 'expenses'); app().toast('success', 'Gasto eliminado', this.toDelete.description); await this.load();
      } catch (e) { this.$refs.confirm.close(); this.error = this.explain(e); app().toast('error', 'No se pudo eliminar el gasto', this.error); }
      this.busy = false;
    },
    async goInvoice(x) {
      if (!x.invoice_id || !app().has('facturacion:view')) return;
      if (await app().go('invoices')) instanceOf('invoices')?.openInvoice(x.invoice_id);
    },

    // ---- atajos, búsqueda y comandos
    onKey(e) {
      if (app().page !== 'expenses' || !this.canView) return;
      if ((e.metaKey || e.ctrlKey) && e.key === 'Enter' && this.$refs.drawer.open) { e.preventDefault(); this.save(); return; }
      if (shortcutBlocked(e)) return;
      if (e.key === '/') { e.preventDefault(); this.$refs.search?.focus(); }
      else if (e.key.toLowerCase() === 'c' && this.canManage) { e.preventDefault(); this.openCreate(); }
      else if (e.key === '[') this.shiftMonth(-1);
      else if (e.key === ']') this.shiftMonth(1);
    },
    search(q) {
      if (!q || !this.canView) return [];
      return this.expenses.filter(x => [x.description, x.supplier].join(' ').toLowerCase().includes(q)).slice(0, 7)
        .map(x => ({ label: x.description, sub: `${this.fmtShort(x.date, true)} · ${this.fmtCents(x.amount_cents, x.currency)}`, icon: 'wallet',
          run: async () => { if (await app().go('expenses')) { this.month = x.date.slice(0, 7); this.openExpense(x); } } }));
    },
    commands() { return this.canManage ? [{ label: 'Cargar un gasto', icon: 'wallet', run: async () => { if (await app().go('expenses')) this.openCreate(); } }] : []; },
  };
}

register({
  id: 'expenses', component: expensesPage,
  search: q => instanceOf('expenses')?.search(q) || [], commands: () => instanceOf('expenses')?.commands() || [],
});
