// Módulo Reportes (docs/RESEARCH.md → «Métricas clave»; docs/DATA-MODEL.md → «Reportes: forma de agency_reports»).
//  * Ingresos y MRR, Clientes, Equipo (finanzas:view) y Comercial (finanzas:view + crm:view): en producción vienen de la RPC
//    agency_reports(p_from, p_to); en la demo se arma exactamente la misma forma con buildAgencyReports (función pura de abajo).
//  * KPIs de performance (reportes:view, 20261218000400_reports_perm; cargar con clientes:manage): kpi_snapshot por cliente, mes y canal (carga manual en Fase 2).
//
// Las funciones puras viven en packages/client/src/reports/model.js (sin window ni Alpine; las comparte apps/web) y los gráficos propios
// (stackColumns, hatchMonths) en packages/ui/src/charts.js.
import { app, emitChange, cfg, demo, helpers, register, instanceOf, modules, LABELS, CURRENCIES, guardDialog, closeGuarded, focusFirstError, shortcutBlocked, downloadFile, tabFromKey } from '../../js/core.js';
import { demoDb } from '../../../../packages/client/src/demo/db.js';
import * as A from '../../../../packages/core/src/agency.js';
import * as viz from '../../../../packages/ui/src/charts.js';
import { esc, toCsv, cap } from '../../../../packages/core/src/text.js';
import { api } from '../../../../packages/client/src/reports/index.js';
import { fmtMonth, KPI_CHANNELS, dupMsg, r1, reportCurrency, C, TABS, PRESETS, HINTS, emptyDraft, dayOf, MAX_RANGE_MONTHS, rangeFor, lostReasonKey, dealBreakdowns, forTotal, kpiReport, parseCount, kpiDraftErrors, parseKpiDraft, KPI_SOURCES, kpiOrigin, kpiColumns, kpiTotalText, kpiCsv, csvMoney, csvNum, csvHours, sortBy, reportTabIds, clientsCsv } from '../../../../packages/client/src/reports/model.js';
import { stackColumns, hatchMonths } from '../../../../packages/ui/src/charts.js';

// Las reglas puras viven en packages/client/src/reports/model.js (las comparte apps/web); se reexportan para los tests de esta pantalla.
export { dayOf, MAX_RANGE_MONTHS, rangeFor, lostReasonKey, dealBreakdowns, forTotal, kpiReport, parseCount, kpiDraftErrors, parseKpiDraft, KPI_SOURCES, kpiOrigin, kpiColumns, kpiTotalText, kpiCsv, csvMoney, csvNum, csvHours, sortBy, reportTabIds, clientsCsv } from '../../../../packages/client/src/reports/model.js';


// ================================================================ vista

function reportsPage() {
  return {
    ...helpers, LABELS, CURRENCIES, KPI_CHANNELS, PRESETS, hints: HINTS,
    loaded: false, gen: 0, dealGen: 0, kpiGen: 0,
    tab: (() => { try { return localStorage.getItem('gf.reports.tab') || 'revenue'; } catch (_) { return 'revenue'; } })(),
    preset: '6m', custom: { from: '', to: '' },
    rep: { loading: false, error: '', data: null },
    deals: { loading: false, error: '', rows: [] },
    kpi: { clients: [], client_id: '', rows: [], rates: [], loading: false, clientsLoading: false, error: '', channel: '' },
    sortC: { key: 'revenue_cents', dir: -1 }, sortM: { key: 'logged_minutes', dir: -1 },
    draft: null, snap: '', tried: false, busy: false, formError: '', toDelete: null,

    init() {
      const maybeLoad = () => { if (app().view === 'app' && app().page === 'reports' && !this.loaded) this.load(); };
      this.$watch('$store.app.page', maybeLoad); this.$watch('$store.app.view', maybeLoad);
      window.addEventListener('gf:context', () => { this.loaded = false; this.rep.data = null; this.deals.rows = []; this.kpi.clients = []; this.kpi.rows = []; this.kpi.client_id = ''; maybeLoad(); });
      let t = null;
      const FIN = ['time_entry', 'project', 'project_fee', 'expense', 'client', 'fx_rate', 'deal', 'task', 'member'];
      window.addEventListener('gf:data-changed', e => {
        const tb = e.detail?.table;
        clearTimeout(t);
        t = setTimeout(() => {
          if (app().view !== 'app' || app().page !== 'reports') { this.loaded = false; return; }
          if (tb === 'kpi_snapshot') return this.loadKpis(true);
          if (!tb || FIN.includes(tb)) { this.loadReports(true); this.loadDeals(true); if (tb === 'client') this.loadKpiClients(true); }
        }, 400);
      });
      window.addEventListener('gf:key', e => this.onKey(e.detail));
      window.addEventListener('gf:refresh', e => { if (e.detail?.page === 'reports' && this.loaded) { this.loadReports(true); this.loadDeals(true); } });   // refresco automático del shell
      maybeLoad();
    },

    // ---- permisos, pestañas y rango
    can(p) { return app().has(p); },
    get canFin() { return this.can('finanzas:view'); },
    get canSales() { return this.canFin && this.can('crm:view'); },
    get canKpi() { return this.can('reportes:view'); },
    get canKpiManage() { return this.can('clientes:manage'); },
    /** Módulo Horas encendido. Apagado: no se ofrece «Equipo» ni el sobreservicio, y los textos de costo no hablan de horas. */
    get hoursOn() { void app().settings; return app().hoursOn; },   // lee settings para que la vista se entere cuando se prende o apaga el módulo
    get tabs() {
      const ids = reportTabIds({ fin: this.canFin, sales: this.canSales, kpi: this.canKpi, hours: this.hoursOn });
      return TABS.filter(t => ids.includes(t.id));
    },
    get activeTab() { const t = this.tabs; return t.some(x => x.id === this.tab) ? this.tab : t[0]?.id || ''; },
    setTab(id) {
      this.tab = id; try { localStorage.setItem('gf.reports.tab', id); } catch (_) {}
      if (id === 'kpis' && !this.kpi.clients.length && !this.kpi.clientsLoading) this.loadKpiClients();
    },
    onTabKey(e, i) {
      const ids = this.tabs.map(t => t.id), to = tabFromKey(e.key, ids, ids[i]); if (!to) return;
      e.preventDefault(); this.setTab(to);
      this.$nextTick(() => document.getElementById('rp-tab-' + to)?.focus());
    },
    get today() { return app().today; },
    get range() { return rangeFor(this.preset, this.today, this.custom); },
    get maxMonth() { return A.periodOf(this.today).slice(0, 7); },
    get rangeLabel() {
      const { from, to } = this.range, f = p => fmtMonth(p, { month: 'short', year: 'numeric' });
      return from === to ? cap(fmtMonth(from, { month: 'long', year: 'numeric' })) : cap(f(from)) + ' – ' + f(to);
    },
    setPreset(id) {
      if (id === 'custom' && !this.custom.from) { const r = this.range; this.custom = { from: r.from.slice(0, 7), to: r.to.slice(0, 7) }; }
      this.preset = id; this.reloadRange();
    },
    setCustom(k, v) { if (!/^\d{4}-\d{2}$/.test(v || '')) return; this.custom = { ...this.custom, [k]: v }; this.reloadRange(); },
    reloadRange() { this.loadReports(); },   // las oportunidades se traen todas: el rango se aplica en dealBreakdowns

    // ---- carga
    async load() {
      this.loaded = true;
      await Promise.all([this.loadReports(), this.loadDeals(), this.canKpi ? this.loadKpiClients() : null]);
    },
    async loadReports(soft = false) {
      if (!this.canFin) { this.rep.data = null; return; }
      const g = ++this.gen, { from, to } = this.range;
      Object.assign(this.rep, { loading: true, error: soft ? this.rep.error : '' });
      try {
        const d = await api().reports(from, to); if (g !== this.gen) return;
        this.rep.data = { ...d, _key: from + to }; this.rep.error = '';
      } catch (e) { if (g !== this.gen) return; this.rep.error = this.missingFeature(e, 'agency_reports') || this.msg(e); if (!soft) this.rep.data = null; }
      this.rep.loading = false;
    },
    async loadDeals(soft = false) {
      if (!this.canSales) { this.deals.rows = []; return; }
      const g = ++this.dealGen;
      Object.assign(this.deals, { loading: !soft || !this.deals.rows.length, error: '' });
      try {
        const [rows, rates] = await Promise.all([api().deals(), this.kpi.rates.length ? this.kpi.rates : api().rates()]); if (g !== this.dealGen) return;
        this.deals.rows = rows; this.kpi.rates = rates;
      } catch (e) { if (g === this.dealGen) this.deals.error = this.msg(e); }
      if (g === this.dealGen) this.deals.loading = false;
    },
    async loadKpiClients(soft = false) {
      if (!this.canKpi) return;
      this.kpi.clientsLoading = !soft;
      try {
        const [list, rates] = await Promise.all([api().kpiClients(), this.kpi.rates.length ? this.kpi.rates : api().rates()]);
        this.kpi.clients = list; this.kpi.rates = rates;
        if (!this.kpi.client_id || !list.some(c => c.id === this.kpi.client_id)) {
          const withData = demo ? list.find(c => demoDb.kpi_snapshot.some(k => k.client_id === c.id)) : null;
          this.kpi.client_id = (withData || list.find(c => c.status === 'active') || list[0])?.id || '';
        }
        await this.loadKpis(soft);
      } catch (e) { this.kpi.error = this.msg(e); }
      this.kpi.clientsLoading = false;
    },
    async loadKpis(soft = false) {
      const id = this.kpi.client_id; if (!id) { this.kpi.rows = []; return; }
      const g = ++this.kpiGen;
      Object.assign(this.kpi, { loading: !soft, error: '' });
      try { const rows = await api().kpis(id); if (g !== this.kpiGen) return; this.kpi.rows = rows; }
      catch (e) { if (g === this.kpiGen) { this.kpi.error = this.msg(e); this.kpi.rows = []; } }
      if (g === this.kpiGen) this.kpi.loading = false;
    },
    setKpiClient(id) { if (id === this.kpi.client_id) return; this.kpi.client_id = id; this.kpi.channel = ''; this.kpi.rows = []; this.loadKpis(); },
    retry() { this.load(); },

    // ---- formato
    get d() { return this.rep.data; },
    get missingRateText() { return A.missingRateText(this.months.flatMap(m => m.missing_rates || [])); },
    get cur() { return this.d?.currency || reportCurrency(); },
    get months() { return this.d?.months || []; },
    money(c, cur = this.cur) { return c == null ? '—' : this.fmtCentsShort(c, cur); },
    signed(c, cur = this.cur) { return c == null ? '—' : (c > 0 ? '+' : c < 0 ? '−' : '') + this.fmtCentsShort(Math.abs(c), cur); },
    /** Signo de una variación, aparte de la cifra (figParts lo deja junto a la moneda, en .cur): «+», «−» o nada. */
    sign(c) { return c > 0 ? '+' : c < 0 ? '−' : ''; },
    signed0(c) { return c != null && c < 0 ? this.signed(c) : this.money(c); },
    /** Realización fuera de lo razonable (< 20 % o > 200 %): casi siempre pocas horas facturables o tarifa de referencia desactualizada. Se muestra «revisar». */
    realOut(v) { return v != null && (v > 200 || v < 20); },
    realTip(v) { return 'Realización de ' + this.pctText(v, 0) + ': fuera de lo esperado (entre 20 % y 200 %). Revisá las horas facturables y la tarifa de referencia de la persona.'; },
    /** Mes anterior al primero del rango: el MRR «desde» es el de su cierre. */
    get prevPeriod() { return this.months.length ? A.addMonths(this.months[0].period, -1) : null; },
    /** Columnas del reporte de KPIs que tienen algún dato en el rango (las vacías se ocultan). */
    get kCols() { return kpiColumns(this.kr.periods.flatMap(p => p.rows)); },
    get kColspan() { return 2 + Object.values(this.kCols).filter(Boolean).length + (this.canKpiManage ? 1 : 0); },
    pctOr(v, max = 1) { return v == null ? '—' : this.pctText(v, max); },
    hrs(min) { return this.hoursText(min, 0); },
    hrs1(min) { return this.hoursText(min, min && Math.abs(min) < 600 ? 1 : 0); },
    mLabel(p) { return cap(fmtMonth(p, { month: 'short', year: '2-digit' })); },
    /** «noviembre 2026» en minúscula, para frases. */
    mName(p) { return fmtMonth(p, { month: 'long', year: 'numeric' }).replace(' de ', ' '); },
    mLong(p) { return cap(fmtMonth(p, { month: 'long', year: 'numeric' })); },
    /** «mayo» / «Mayo»: el mes solo, para pies cortos. */
    mMonth(p) { return fmtMonth(p, { month: 'long' }); },
    mMonthCap(p) { return cap(this.mMonth(p)); },
    /** «Nov 2026»: la columna Mes de la tabla, para que las 10 columnas entren a 1280. */
    mMed(p) { return cap(fmtMonth(p, { month: 'short', year: 'numeric' })); },
    cats(list, year = true) { return list.map((x, i) => fmtMonth(x.period, { month: 'short' }) + (year && x.period.endsWith('-01-01') && i > 0 ? ' ' + x.period.slice(2, 4) : '')); },
    /** Monto de eje: «US$ 8k», «US$ 0», «−US$ 1,2k» (la «k» pegada: la etiqueta no le gana en ancho a los meses). La moneda sale de fmtCentsShort (mismo espacio que en KPIs y tablas) y el signo es «−» pegado. */
    compact(v, cur = this.cur) {
      const [pre, , post] = this.figParts(this.fmtCentsShort(Math.abs(v), cur));
      let n; try { n = new Intl.NumberFormat(cfg.LOCALE || 'es-AR', { notation: 'compact', maximumFractionDigits: 1 }).format(Math.abs(v) / 100).replace(/\s*k$/i, 'k').replace(/\s+(\D+)$/, '\u00a0$1'); }
      catch (_) { return this.signed0(v); }
      return (v < 0 ? '−' : '') + pre + n + post;
    },
    tipRow(color, label, value) { return `<div><i style="background:${color}"></i>${esc(label)} <b>${esc(value)}</b></div>`; },
    curveX() { return { type: 'date', fmtMonth: (y, mo) => fmtMonth(`${y}-${String(mo + 1).padStart(2, '0')}-01`, { month: 'short' }) }; },

    // ---- Ingresos y MRR
    get totals() {
      const ms = this.months; if (!ms.length) return null;
      // El mes en curso entra «a la fecha» (el fee fijo prorrateado): con el mes entero parecería que el margen mejoró 20 puntos.
      const t = k => A.sum(ms, x => x[k]), cost = t('cost_cents');
      const revenue = A.sum(ms, x => (x.in_progress ? x.revenue_to_date_cents : x.revenue_cents)), revToDate = revenue, margin = A.sum(ms, x => (x.in_progress ? x.margin_to_date_cents : x.margin_cents));
      const first = ms[0], last = ms[ms.length - 1];
      const net = t('mrr_new_cents') + t('mrr_expansion_cents') - t('mrr_contraction_cents') - t('mrr_churned_cents');
      return { revenue, cost, margin, margin_pct: revToDate ? (margin / revToDate) * 100 : null, live: ms.some(x => x.in_progress), mrr_end: last.mrr_cents, mrr_start: first.mrr_cents - (first.mrr_new_cents + first.mrr_expansion_cents - first.mrr_contraction_cents - first.mrr_churned_cents),
        new: t('mrr_new_cents'), exp: t('mrr_expansion_cents'), con: t('mrr_contraction_cents'), churn: t('mrr_churned_cents'), net,
        logged: t('logged_minutes'), billable: t('billable_minutes'), lost: t('clients_lost') };
    },
    /** El mes en curso del rango (si lo hay): sus cifras son parciales. */
    get liveMonth() { return this.months.find(m => m.in_progress) || null; },
    /** Etiquetas del eje: el mes en curso lleva «*» (la nota de arriba del gráfico dice «* en curso»; «nov (en curso)» no entra en el eje). */
    catsLive(list) { return this.cats(list).map((c, i) => (list[i].in_progress ? c + '*' : c)); },
    get hasArsFx() { return this.cur !== (cfg.CURRENCY || 'ARS') && this.months.some(m => m.mrr_contraction_cents > 0); },
    drawMrr(el) {
      const s = this.months, cur = this.cur;
      viz.columns(el, {
        title: 'MRR por mes', height: 240, labelWidth: 40, legend: false, cats: this.catsLive(s),
        series: [{ name: 'MRR', color: C.mrr, values: s.map(x => x.mrr_cents) }], y: { fmt: v => this.compact(v, cur) },
        tip: i => { const x = s[i]; return `<strong>${esc(this.mLong(x.period))}${x.in_progress ? ' · en curso' : ''}</strong>${this.tipRow(C.mrr, 'MRR', this.money(x.mrr_cents))}`; },
      });
      hatchMonths(el, s.map((x, i) => (x.in_progress ? i : -1)).filter(i => i >= 0), s.length);
    },
    drawMovements(el) {
      const s = this.months;
      stackColumns(el, {
        title: 'Movimientos de MRR por mes', height: 240, labelWidth: 30, cats: this.catsLive(s), fmt: v => this.compact(v),
        pos: [{ name: 'Nuevo', color: C.new, values: s.map(x => x.mrr_new_cents) }, { name: 'Expansión', color: C.exp, values: s.map(x => x.mrr_expansion_cents) }],
        neg: [{ name: 'Contracción', color: C.con, values: s.map(x => x.mrr_contraction_cents) }, { name: 'Churned', color: C.churn, values: s.map(x => x.mrr_churned_cents) }],
        line: { name: 'Neto', color: C.margin, values: s.map(x => x.mrr_new_cents + x.mrr_expansion_cents - x.mrr_contraction_cents - x.mrr_churned_cents) },
        tip: i => {
          const x = s[i], net = x.mrr_new_cents + x.mrr_expansion_cents - x.mrr_contraction_cents - x.mrr_churned_cents;
          return `<strong>${esc(this.mLong(x.period))}</strong>${this.tipRow(C.new, 'Nuevo', this.signed(x.mrr_new_cents))}${this.tipRow(C.exp, 'Expansión', this.signed(x.mrr_expansion_cents))}`
            + `${this.tipRow(C.con, 'Contracción', this.signed(-x.mrr_contraction_cents))}${this.tipRow(C.churn, 'Churned', this.signed(-x.mrr_churned_cents))}<div class="sep">Neto <b>${esc(this.signed(net))}</b></div>`;
        },
      });
      hatchMonths(el, s.map((x, i) => (x.in_progress ? i : -1)).filter(i => i >= 0), s.length);
    },
    drawRevenue(el) {
      const s = this.months, cur = this.cur, rev = x => (x.in_progress ? x.revenue_to_date_cents : x.revenue_cents), mar = x => (x.in_progress ? x.margin_to_date_cents : x.margin_cents);
      viz.columns(el, {
        title: 'Ingresos y costo por mes', height: 240, labelWidth: 40, cats: this.catsLive(s), y: { fmt: v => this.compact(v, cur) },
        series: [{ name: 'Ingresos', color: C.rev, values: s.map(rev) }, { name: 'Costo', color: C.cost, values: s.map(x => x.cost_cents) }],
        line: { name: 'Margen', color: C.margin, values: s.map(mar) },
        tip: i => {
          const x = s[i], live = x.in_progress;
          return `<strong>${esc(this.mLong(x.period))}${live ? ' · en curso, a la fecha' : ''}</strong>${this.tipRow(C.rev, live ? 'Ingresos a la fecha' : 'Ingresos', this.money(rev(x)))}${this.tipRow(C.cost, 'Costo', this.money(x.cost_cents))}`
            + `<div class="sep">Margen${live ? ' a la fecha' : ''} <b>${esc(this.signed(mar(x)))}</b></div><div class="muted">Margen ${esc(this.pctOr(live ? x.margin_to_date_pct : x.margin_pct))}${live ? ' a la fecha' : ''}</div>`
            + (live ? `<div class="muted">Mes completo: ingresos ${esc(this.money(x.revenue_cents))}</div>` : '');
        },
      });
      hatchMonths(el, s.map((x, i) => (x.in_progress ? i : -1)).filter(i => i >= 0), s.length);
    },
    /** Margen % de los meses cerrados. El en curso no se grafica junto a ellos (no es comparable): se informa aparte, «a la fecha». */
    drawMarginPct(el) {
      const s = this.months.filter(x => x.margin_pct != null && !x.in_progress);
      // viz.columns con solo la línea: cada punto al centro de su mes y con marcador, y los mismos márgenes que «Ingresos, costo y margen» (ejes X a la misma altura)
      viz.columns(el, {
        title: 'Margen % por mes (meses cerrados)', height: 240, labelWidth: 40, legend: false, cats: this.cats(s), series: [], y: { fmt: v => this.num(v, 0) + '\u00a0%' },
        line: { name: 'Margen %', color: C.pct, values: s.map(x => x.margin_pct) },
        tip: i => { const x = s[i]; return `<strong>${esc(this.mLong(x.period))}</strong>${this.tipRow(C.pct, 'Margen', this.pctOr(x.margin_pct))}`; },
      });
    },

    // ---- Clientes
    get clientRows() {
      const rows = (this.d?.clients || []).map(r => {
        if (r.revenue_to_date_cents == null) return r;
        const revenue_cents = r.revenue_to_date_cents, margin_cents = r.margin_to_date_cents;
        return { ...r, revenue_cents, margin_cents, margin_pct: revenue_cents ? r1(margin_cents / revenue_cents * 100) : null };
      });
      const hours = this.hoursOn, maxOver = hours ? Math.max(0, ...rows.map(r => r.overservice_minutes || 0)) : 0;
      const key = !hours && this.sortC.key === 'overservice_minutes' ? 'revenue_cents' : this.sortC.key;   // sin Horas no hay sobreservicio por el que ordenar
      return sortBy(rows, key, this.sortC.dir).map(r => ({ ...r, topOver: maxOver > 0 && r.overservice_minutes === maxOver }));
    },
    get clientStats() {
      const rows = this.d?.clients || [], withLife = rows.filter(r => r.months_active > 0);
      const lost = A.sum(this.months, m => m.clients_lost), starts = this.months.filter(m => m.clients_start);
      return { count: rows.length, lost, churnAvg: starts.length ? A.sum(starts, m => m.churn_pct || 0) / starts.length : null,
        ltvAvg: withLife.length ? Math.round(A.sum(withLife, r => r.ltv_cents) / withLife.length) : null, over: A.sum(rows, r => r.overservice_minutes),
        top: rows.reduce((a, r) => (r.overservice_minutes > (a?.overservice_minutes || 0) ? r : a), null) };
    },
    sort(which, key) {
      const s = which === 'c' ? this.sortC : this.sortM;
      if (s.key === key) s.dir = -s.dir; else { s.key = key; s.dir = key === 'name' ? 1 : -1; }
    },
    setSort(which, v) { const [key, dir] = v.split(':'); Object.assign(which === 'c' ? this.sortC : this.sortM, { key, dir: Number(dir) }); },
    sortValue(which) { const s = which === 'c' ? this.sortC : this.sortM; return s.key + ':' + s.dir; },
    ariaSort(which, key) { const s = which === 'c' ? this.sortC : this.sortM; return s.key === key ? (s.dir > 0 ? 'ascending' : 'descending') : 'none'; },
    sortIcon(which, key) { const s = which === 'c' ? this.sortC : this.sortM; return s.key === key ? (s.dir > 0 ? '↑' : '↓') : ''; },
    canOpenModule(id) { const m = modules.find(x => x.id === id); return !!m && !m.soon && app().isEnabled(id) && (!m.permission || app().hasAny(...[].concat(m.permission))); },
    async openClient(id) { if (!this.canOpenModule('clients')) return; await app().go('clients', { open: id }); },   // Clientes vive en apps/web: ?open=<id>
    statusVariant(s) { return s === 'churned' ? 'destructive' : s === 'active' ? 'secondary' : 'outline'; },
    drawChurn(el) {
      const s = this.months;
      viz.columns(el, {
        title: 'Clientes perdidos y churn por mes', height: 200, labelWidth: 40, cats: this.cats(s), y: { fmt: v => this.num(v, 0), integer: true },
        series: [{ name: 'Clientes perdidos', color: C.churn, values: s.map(x => x.clients_lost) }],
        tip: i => { const x = s[i]; return `<strong>${esc(this.mLong(x.period))}</strong>${this.tipRow(C.churn, 'Perdidos', String(x.clients_lost))}<div>Activos al inicio <b>${x.clients_start}</b></div><div class="sep">Churn <b>${esc(this.pctOr(x.churn_pct))}</b></div>`; },
      });
    },

    // ---- Equipo
    get memberRows() {
      const rows = (this.d?.members || []).map(r => ({ ...r, billable_pct: r.logged_minutes ? (r.billable_minutes / r.logged_minutes) * 100 : null,
        realization_pct: r.realized_cents != null && r.billable_value_cents ? (r.realized_cents / r.billable_value_cents) * 100 : null }));
      return sortBy(rows, this.sortM.key, this.sortM.dir);
    },
    get teamStats() {
      const rows = this.d?.members || [], logged = A.sum(rows, r => r.logged_minutes), billable = A.sum(rows, r => r.billable_minutes);
      // realización del período: Σ ingreso ÷ Σ valor estándar (cada mes: ingreso ÷ realización)
      let rev = 0, std = 0; for (const m of this.realMonths) if (m.realization_pct) { rev += m.revenue_cents; std += m.revenue_cents / (m.realization_pct / 100); }
      return { logged, billable, billable_pct: logged ? (billable / logged) * 100 : null, cost: A.sum(rows, r => r.cost_cents), value: A.sum(rows, r => r.billable_value_cents),
        realization: std ? (rev / std) * 100 : null };
    },
    /** Meses cerrados (el en curso infla la realización: el fee entero ya cuenta y las horas se siguen cargando), salvo que el rango sea solo este mes. */
    get realMonths() { const cur = A.periodOf(this.today), closed = this.months.filter(m => m.period < cur); return closed.length ? closed : this.months; },
    get realSkipsCurrent() { return this.realMonths.length < this.months.length; },
    drawRealization(el) {
      const s = this.realMonths.filter(x => x.realization_pct != null);
      viz.curve(el, {
        title: 'Realización por mes', height: 220, x: this.curveX(), y: { fmt: v => this.num(v, 0) + ' %' }, legend: false,
        series: [{ name: 'Realización', color: C.pct, points: s.map(x => [A.dayNum(x.period), x.realization_pct]) }, { name: '100 %', color: 'var(--viz-std)', dash: true, width: 1, points: s.map(x => [A.dayNum(x.period), 100]) }],
        tip: xv => { const x = s.find(m => A.dayNum(m.period) === xv); return x ? `<strong>${esc(this.mLong(x.period))}</strong>${this.tipRow(C.pct, 'Realización', this.pctOr(x.realization_pct))}<div>Horas en clientes <b>${esc(this.hrs(x.logged_minutes))}</b></div><div>Facturables <b>${esc(this.hrs(x.billable_minutes))}</b></div>` : ''; },
      });
    },

    // ---- Comercial
    get dealData() { const r = this.range; return dealBreakdowns(this.deals.rows, r.from, r.to, this.cur, { rates: this.kpi.rates, base: cfg.CURRENCY || 'ARS', today: this.today }); },
    get pipe() { return this.d?.pipeline || null; },
    /** Mensual y puntual, siempre dos cifras: «US$ 1.500/mes + US$ 900 por única vez». */
    kindMoney(monthly, oneOff) {
      const parts = [monthly ? this.money(monthly) + '/mes' : '', oneOff ? this.money(oneOff) + ' por única vez' : ''].filter(Boolean);
      return parts.length ? parts.join(' + ') : '—';
    },
    /** El período de los cierres (ganadas, perdidas y win rate), escrito al lado del número. */
    get closedRangeLabel() { return this.rangeLabel.toLowerCase().replace('–', 'a'); },
    drawWonLost(el) {
      const s = this.dealData.months;
      viz.columns(el, {
        title: 'Oportunidades ganadas y perdidas por mes', height: 220, labelWidth: 40, cats: this.cats(s), y: { fmt: v => this.num(v, 0), integer: true },
        series: [{ name: 'Ganadas', color: C.won, values: s.map(x => x.won_count) }, { name: 'Perdidas', color: C.lost, values: s.map(x => x.lost_count) }],
        tip: i => { const x = s[i]; return `<strong>${esc(this.mLong(x.period))}</strong>${this.tipRow(C.won, 'Ganadas', x.won_count + ' · ' + this.kindMoney(x.won_monthly_cents, x.won_one_off_cents))}${this.tipRow(C.lost, 'Perdidas', x.lost_count + ' · ' + this.kindMoney(x.lost_monthly_cents, x.lost_one_off_cents))}`; },
      });
    },
    drawReasons(el) {
      const rows = this.dealData.reasons;
      viz.hbars(el, { title: 'Motivos de pérdida', integer: true, pos: C.lost, neg: C.lost, fmt: v => (Number.isInteger(v) ? this.num(v, 0) : ''), rowH: 28,
        rows: rows.map(r => ({ label: this.lbl('lostReason', r.reason), value: r.count, r })),
        tip: x => `<strong>${esc(this.lbl('lostReason', x.r.reason))}</strong><div>Oportunidades <b>${x.r.count}</b></div><div>Valor <b>${esc(this.kindMoney(x.r.monthly_cents, x.r.one_off_cents))}</b></div>` });
    },
    drawSources(el) {
      const rows = this.dealData.sources;
      viz.hbars(el, { title: 'Origen de las oportunidades', integer: true, pos: C.mrr, neg: C.mrr, fmt: v => (Number.isInteger(v) ? this.num(v, 0) : ''), rowH: 28,
        rows: rows.map(r => ({ label: this.lbl('dealSource', r.source), value: r.count, r })),
        tip: x => `<strong>${esc(this.lbl('dealSource', x.r.source))}</strong><div>Oportunidades <b>${x.r.count}</b></div><div>Ganadas <b>${x.r.won_count} · ${esc(this.kindMoney(x.r.won_monthly_cents, x.r.won_one_off_cents))}</b></div><div>Perdidas <b>${x.r.lost_count}</b></div><div class="sep">Win rate <b>${esc(this.pctOr(x.r.win_rate_pct, 0))}</b></div>` });
    },

    // ---- KPIs de performance
    get kpiClient() { return this.kpi.clients.find(c => c.id === this.kpi.client_id) || null; },
    get kpiCur() { return this.kpiClient?.currency || cfg.CURRENCY || 'ARS'; },
    get kr() { const r = this.range; return kpiReport(this.kpi.rows, { currency: this.kpiCur, rates: this.kpi.rates, base: cfg.CURRENCY || 'ARS', from: r.from, to: r.to, channel: this.kpi.channel }); },
    kMoney(c, cur) { return c == null ? '—' : this.fmtCentsShort(c, cur || this.kpiCur); },
    kMoney2(c, cur) { return c == null ? '—' : this.fmtCents(Math.round(c), cur || this.kpiCur); },
    kNum(v) { return v == null ? '—' : this.num(v, 0); },
    kRoas(v) { return v == null ? '—' : this.num(v, 2) + '×'; },
    kTotalText(t) { return kpiTotalText(t, { money: c => this.kMoney(c), num: v => this.kNum(v), roas: v => this.kRoas(v) }); },
    /** Origen de una fila sincronizada (null si es manual) y su texto para title/aria: «Sincronizado desde Google Analytics · 12 nov · 10:30». */
    kOrigin(k) { return kpiOrigin(k); },
    kOriginTip(k) { const o = kpiOrigin(k); return o ? 'Sincronizado desde ' + o.label + (o.synced_at ? '. Última sincronización: ' + this.when(o.synced_at) : '') : ''; },
    drawKpiSpend(el) {
      const s = this.kr.series, cur = this.kpiCur;
      viz.columns(el, {
        title: 'Inversión por mes', height: 210, labelWidth: 34, cats: this.cats(s, false), y: { fmt: v => this.compact(v, cur) },
        series: [{ name: 'Inversión', color: C.spend, values: s.map(x => x.spend_cents || 0) }], line: s.some(x => x.revenue_cents) ? { name: 'Ventas atribuidas', color: C.roas, values: s.map(x => x.revenue_cents || 0) } : undefined,
        tip: i => { const x = s[i]; return `<strong>${esc(this.mLong(x.period))}</strong>${this.tipRow(C.spend, 'Inversión', this.kMoney(x.spend_cents, cur))}${x.revenue_cents != null ? this.tipRow(C.roas, 'Ventas', this.kMoney(x.revenue_cents, cur)) : ''}<div class="sep">ROAS <b>${esc(this.kRoas(x.roas))}</b></div>`; },
      });
    },
    drawKpiResults(el) {
      const s = this.kr.series, cur = this.kpiCur;
      viz.columns(el, {
        title: 'Leads y conversiones por mes', height: 210, labelWidth: 34, cats: this.cats(s, false), y: { fmt: v => this.num(v, 0), integer: true },
        series: [{ name: 'Leads', color: C.leads, values: s.map(x => x.leads || 0) }, { name: 'Conversiones', color: C.conv, values: s.map(x => x.conversions || 0) }],
        tip: i => { const x = s[i]; return `<strong>${esc(this.mLong(x.period))}</strong>${this.tipRow(C.leads, 'Leads', this.kNum(x.leads))}${this.tipRow(C.conv, 'Conversiones', this.kNum(x.conversions))}<div class="sep">CPL <b>${esc(this.kMoney2(x.cpl_cents, cur))}</b></div><div>CPA <b>${esc(this.kMoney2(x.cpa_cents, cur))}</b></div>`; },
      });
    },
    drawKpiRoas(el) {
      const s = this.kr.series.filter(x => x.roas != null);
      viz.curve(el, {
        title: 'ROAS por mes', height: 210, x: this.curveX(), y: { fmt: v => this.num(v, 1) + '×' }, legend: false,
        series: [{ name: 'ROAS', color: C.roas, points: s.map(x => [A.dayNum(x.period), x.roas]) }],
        tip: xv => { const x = s.find(m => A.dayNum(m.period) === xv); return x ? `<strong>${esc(this.mLong(x.period))}</strong>${this.tipRow(C.roas, 'ROAS', this.kRoas(x.roas))}` : ''; },
      });
    },
    get hasRoas() { return this.kr.series.some(x => x.roas != null); },
    get hasResults() { return this.kr.series.some(x => x.leads || x.conversions); },

    // ---- alta, edición y borrado de KPIs
    openKpis({ client_id } = {}) {
      if (!this.canKpi) return;
      if (app().page !== 'reports') { app().go('reports').then(ok => ok && this.openKpis({ client_id })); return; }
      this.setTab('kpis');
      if (client_id && client_id !== this.kpi.client_id) { this.kpi.client_id = client_id; this.kpi.channel = ''; this.kpi.rows = []; }
      if (!this.loaded) this.load(); else if (!this.kpi.clients.length) this.loadKpiClients(); else this.loadKpis();
    },
    /** Abre Comercial (lo usa «Ver en Reportes» de Oportunidades). */
    openSales() { if (this.canSales) this.setTab('sales'); },
    openKpiCreate() {
      if (!this.canKpiManage || !this.kpi.client_id) return;
      this.setTab('kpis');
      const d = emptyDraft(this.kpi.client_id, this.kpiCur, this.today), used = new Set(this.kpi.rows.filter(k => k.period === d.month + '-01').map(k => k.channel));
      const mine = KPI_CHANNELS.filter(c => this.kpi.rows.some(k => k.channel === c));
      d.channel = [...mine, ...KPI_CHANNELS].find(c => !used.has(c)) || d.channel;   // un canal que todavía no tenga datos ese mes
      this.draft = d; this.openKpiDrawer();
      this.$nextTick(() => requestAnimationFrame(() => document.getElementById('rp-k-month')?.focus()));
    },
    openKpiEdit(k) {
      this.draft = { id: k.id, client_id: k.client_id, month: k.period.slice(0, 7), channel: k.channel, currency: k.currency, spend: A.centsToInput(k.spend_cents),
        impressions: k.impressions ?? '', clicks: k.clicks ?? '', sessions: k.sessions ?? '', leads: k.leads ?? '', conversions: k.conversions ?? '', revenue: A.centsToInput(k.revenue_cents), notes: k.notes || '' };
      this.openKpiDrawer();
    },
    openKpiDrawer() {
      this.formError = ''; this.tried = false; this.snap = JSON.stringify(this.draft);
      this.$nextTick(() => { const dlg = this.$refs.kpiDrawer; guardDialog(dlg, () => this.kpiDirty); dlg?.showModal(); });
    },
    get kpiDirty() { return !!this.draft && JSON.stringify(this.draft) !== this.snap; },
    async closeKpiDrawer() { return closeGuarded(this.$refs.kpiDrawer); },
    /** Errores por campo del formulario de KPIs (una vez que se intentó guardar; después se recalculan mientras se escribe). */
    get kpiErrs() { return this.tried && this.draft ? kpiDraftErrors(this.draft) : {}; },
    get kpiErrCount() { return Object.keys(this.kpiErrs).length; },
    get kpiErrSummary() { const v = Object.values(this.kpiErrs); return v[0] + (v.length > 1 ? ` (y ${v.length - 1} más para revisar)` : ''); },
    showKpiError() { focusFirstError(this.$refs.kpiDrawer); },
    get draftExisting() {
      const d = this.draft; if (!d) return null;
      return this.kpi.rows.find(k => k.period === d.month + '-01' && k.channel === d.channel && k.id !== d.id) || null;
    },
    /** Origen de la fila que se está editando (o de la que se va a reemplazar) si vino de una conexión: al guardar pasa a manual. */
    get draftOrigin() {
      const d = this.draft; if (!d) return null;
      return kpiOrigin(d.id ? this.kpi.rows.find(k => k.id === d.id) : this.draftExisting);
    },
    get draftPreview() {
      const p = this.draft ? parseKpiDraft(this.draft) : null;
      return p?.row ? A.kpiDerived(p.row) : null;
    },
    async saveKpi() {
      if (this.busy || !this.draft) return;
      this.tried = true; this.formError = '';
      if (this.draft.id && this.draftExisting) { this.formError = dupMsg; return; }
      const p = parseKpiDraft(this.draft); if (p.error) { this.$nextTick(() => this.showKpiError()); return; }
      const replacing = !this.draft.id && this.draftExisting;
      this.busy = true;
      try {
        await api().saveKpi({ ...p.row, id: this.draft.id || undefined });
        this.snap = JSON.stringify(this.draft); this.$refs.kpiDrawer?.close();
        app().toast('success', this.draft?.id ? 'KPIs actualizados' : replacing ? 'KPIs reemplazados' : 'KPIs cargados',
          this.lbl('kpiChannel', p.row.channel) + ' · ' + this.mLong(p.row.period) + (replacing ? ': ya había datos de ese mes y canal, se actualizaron.' : ''));
        emitChange('kpi_snapshot');
        await this.loadKpis(true);
      } catch (e) { this.formError = this.msg(e); app().toast('error', 'No se pudieron guardar los KPIs', this.formError); }
      this.busy = false;
    },
    askDelete(k) { this.toDelete = k; this.$nextTick(() => this.$refs.kpiConfirm?.showModal()); },
    async confirmDelete() {
      const k = this.toDelete; if (!k || this.busy) return;
      this.busy = true;
      try {
        await api().deleteKpi(k.id);
        this.$refs.kpiConfirm?.close(); this.snap = JSON.stringify(this.draft); this.$refs.kpiDrawer?.close();
        app().toast('success', 'KPIs eliminados', this.lbl('kpiChannel', k.channel) + ' · ' + this.mLong(k.period));
        emitChange('kpi_snapshot');
        await this.loadKpis(true);
      } catch (e) { app().toast('error', 'No se pudo eliminar', this.msg(e)); }
      this.busy = false; this.toDelete = null;
    },

    // ---- CSV
    download(name, header, rows) {
      if (!rows.length) return app().toast('info', 'No hay datos para exportar', 'Cambiá el rango.');
      const r = this.range; downloadFile(`${name}_${r.from.slice(0, 7)}_${r.to.slice(0, 7)}.csv`, toCsv(header, rows));
      app().toast('success', 'CSV descargado', this.plural(rows.length, 'fila', 'filas'));
    },
    csvRevenue() {
      const c = this.cur;
      // Contracción y churned salen con signo negativo (como en pantalla). El mes en curso va «a la fecha» y marcado.
      this.download('reporte_ingresos', ['Mes', `MRR (${c})`, 'MRR nuevo', 'Expansión', 'Contracción', 'Churned', `Ingresos (${c})`, 'Costo', 'Margen', 'Margen %', 'En curso (a la fecha)'],
        this.months.map(m => [m.period.slice(0, 7), csvMoney(m.mrr_cents), csvMoney(m.mrr_new_cents), csvMoney(m.mrr_expansion_cents), csvMoney(-m.mrr_contraction_cents), csvMoney(-m.mrr_churned_cents),
          csvMoney(m.in_progress ? m.revenue_to_date_cents : m.revenue_cents), csvMoney(m.cost_cents), csvMoney(m.in_progress ? m.margin_to_date_cents : m.margin_cents),
          csvNum(m.in_progress ? m.margin_to_date_pct : m.margin_pct), m.in_progress ? 'sí' : '']));
    },
    csvClients() {
      const t = clientsCsv(this.clientRows, this.cur, { hours: this.hoursOn, statusLabel: s => this.lbl('clientStatus', s) });
      this.download('reporte_clientes', t.header, t.rows);
    },
    csvTeam() {
      if (!this.hoursOn) return;
      const c = this.cur;
      this.download('reporte_equipo', ['Persona', 'Horas cargadas', 'Horas facturables', '% facturable', `Costo (${c})`, 'Valor facturable', 'Ingreso realizado', 'Realización %'],
        this.memberRows.map(r => [r.name, csvHours(r.logged_minutes), csvHours(r.billable_minutes), csvNum(r.billable_pct), csvMoney(r.cost_cents), csvMoney(r.billable_value_cents),
          csvMoney(r.realized_cents), csvNum(r.realization_pct)]));
    },
    csvSales() {
      const c = this.cur, dd = this.dealData;
      this.download('reporte_comercial', ['Tipo', 'Mes / categoría', 'Cantidad', `Valor mensual (${c}/mes)`, `Valor puntual (${c})`, 'Perdidas', 'Win rate %'], [
        ...dd.months.flatMap(m => [['Ganadas', m.period.slice(0, 7), m.won_count, csvMoney(m.won_monthly_cents), csvMoney(m.won_one_off_cents), '', ''],
          ['Perdidas', m.period.slice(0, 7), m.lost_count, csvMoney(m.lost_monthly_cents), csvMoney(m.lost_one_off_cents), '', '']]),
        ...dd.reasons.map(r => ['Motivo de pérdida', this.lbl('lostReason', r.reason), r.count, csvMoney(r.monthly_cents), csvMoney(r.one_off_cents), '', '']),
        ...dd.sources.map(s => ['Origen', this.lbl('dealSource', s.source), s.count, csvMoney(s.won_monthly_cents), csvMoney(s.won_one_off_cents), s.lost_count, csvNum(s.win_rate_pct)]),
      ]);
    },
    csvKpis() {
      const name = (this.kpiClient?.name || 'cliente').toLowerCase().normalize('NFD').replace(/[^\w]+/g, '_');
      const t = kpiCsv(this.kr.periods.flatMap(p => p.rows), { channelLabel: c => this.lbl('kpiChannel', c) });
      this.download('kpis_' + name, t.header, t.rows);
    },

    // ---- teclado y paleta
    onKey(e) {
      if (app().page !== 'reports' || shortcutBlocked(e)) return;
      if (e.key === 'c' && this.activeTab === 'kpis' && this.canKpiManage) { e.preventDefault(); this.openKpiCreate(); }
    },
    submitShortcut(e) { if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') { e.preventDefault(); this.saveKpi(); } },
    commands() {
      if (!this.canOpenModule('reports')) return [];
      const out = [{ label: 'Ver reportes', icon: 'bar-chart', run: () => { app().go('reports'); } }];
      if (this.canKpiManage) out.push({ label: 'Cargar KPIs de performance', icon: 'target', run: () => { this.openKpis(); setTimeout(() => this.openKpiCreate(), 400); } });
      return out;
    },
  };
}

register({
  id: 'reports', component: reportsPage,
  commands: () => instanceOf('reports')?.commands?.() || [],
});
