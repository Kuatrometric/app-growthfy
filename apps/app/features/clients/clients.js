// Módulo Clientes: lista (sin el cliente interno), ficha con datos fiscales, contactos, registro de accesos (nunca contraseñas),
// checklist de onboarding, historial, proyectos con su consumo, rentabilidad y resumen de facturación.
// Escribir exige clientes:manage (lo valida la base con RLS; la demo aplica las mismas reglas y mensajes).
// Los cálculos (fee vigente, consumo, saldo, rentabilidad, CUIT) son los de packages/core/src/agency.js.
import { app, emitChange, cfg, demo, helpers, register, instanceOf, CURRENCIES, guardDialog, closeGuarded, focusFirstError, PACE_TEXT, shortcutBlocked, tabFromKey } from '../../js/core.js';
import { table } from '../../../../packages/client/src/demo/db.js';
import * as A from '../../../../packages/core/src/agency.js';
import { usageRanges } from '../../../../packages/client/src/queries.js';
import { waLink, telHref, textOrNull } from '../../../../packages/core/src/text.js';
import { shareUrl } from '../../../../packages/core/src/share.js';
import { mergeDemoLinks } from '../../../../packages/client/src/demo/links.js';
import { strategyCompleteness, missingSections, brandGuide } from '../../../../packages/core/src/strategy.js';
import { sampleInfo } from '../../../../packages/client/src/sample/index.js';
import { EXPORT_COUNTRIES } from '../../../../packages/core/src/arca.js';
import { confirmsName } from '../../../../packages/core/src/delete.js';
import { api } from '../../../../packages/client/src/clients/index.js';
import { ACCESS_STATUS, CLIENT_ADMIN, FEES, HEALTH, KINDS, MANAGE, PLATFORMS, PORTAL, STATUSES, TAX, clientErrors, deleteImpactText, safeHttps, validateAccess, validateActivity, validateContact, validateItemTitle } from '../../../../packages/client/src/clients/model.js';
export { deleteBlockedText, deleteImpact, demoApi, profitRows, validateClient } from '../../../../packages/client/src/clients/demo.js';
export { CLIENT_ADMIN, clientErrors, deleteImpactText, safeHttps, validateAccess, validateActivity, validateContact, validateItemTitle } from '../../../../packages/client/src/clients/model.js';

export const isClientAdmin = has => CLIENT_ADMIN.every(p => has(p));
export const COUNTRIES = { AR: 'Argentina', UY: 'Uruguay', CL: 'Chile', PY: 'Paraguay', BO: 'Bolivia', BR: 'Brasil', PE: 'Perú', CO: 'Colombia',
  EC: 'Ecuador', MX: 'México', US: 'Estados Unidos', ES: 'España', GB: 'Reino Unido', DE: 'Alemania', CA: 'Canadá' };

// ---------------------------------------------------------------- funciones puras (apps/app/features/clients/clients.test.mjs)
/** Cliente del exterior: condición de IVA «Cliente del exterior» o un país que no es Argentina. Es a quien se le emite la Factura E (docs/ARCA.md). */
export const isForeign = c => c?.tax_condition === 'EXTERIOR' || (!!c?.country && String(c.country).toUpperCase() !== 'AR');
/**
 * Aviso (no frena el guardado) sobre el país de un cliente del exterior: sin país del exterior, o con uno del que Growthfy no tiene el código de
 * ARCA, la Factura E no se puede emitir desde Growthfy. '' si no hay nada que avisar.
 */
export function exportCountryHint(c) {
  if (!isForeign(c)) return '';
  const iso = String(c.country || '').toUpperCase();
  if (!iso || iso === 'AR') return 'Elegí el país del cliente: ARCA lo pide para la Factura E.';
  return EXPORT_COUNTRIES[iso] ? '' : 'Growthfy todavía no tiene el código de ARCA de ese país: la Factura E habrá que emitirla en ARCA.';
}
/** Columnas de la migración 20261206000100_factura_e.sql: mientras no esté aplicada, la base no las conoce. */
export const EXPORT_COLS = ['address', 'foreign_tax_id'];
/** ¿El error dice que falta una columna? (Postgres 42703, PostgREST PGRST204): hay una migración sin aplicar. */
export const isMissingColumn = e => ['42703', 'PGRST204'].includes(e?.code);
/**
 * Lo que se manda a guardar: la fila sin las columnas nuevas que no cambiaron respecto de lo guardado (`prev`; null en un alta). Así, con la
 * migración de la Factura E sin aplicar, la ficha se sigue guardando mientras nadie cargue el domicilio ni la identificación tributaria.
 */
export function clientPatch(row, prev = null) {
  const out = { ...row };
  for (const k of EXPORT_COLS) if ((out[k] ?? null) === (prev?.[k] ?? null)) delete out[k];
  return out;
}

/**
 * Fila de `client` lista para guardar a partir del formulario. Reglas: CUIT solo dígitos; churned_on solo si está perdido;
 * al pasar a activo sin fecha de inicio, la fecha de inicio es hoy; la identificación tributaria en su país solo si es del exterior.
 */
export function normalizeClient(d, today) {
  const status = d.status || 'onboarding';
  const row = {
    name: textOrNull(d.name), legal_name: textOrNull(d.legal_name), cuit: String(d.cuit ?? '').replace(/\D/g, '') || null,
    tax_condition: d.tax_condition || 'RI', country: (textOrNull(d.country) || 'AR').toUpperCase(), currency: (textOrNull(d.currency) || 'ARS').toUpperCase(),
    status, health: d.health || 'good', owner_id: d.owner_id || null, industry: textOrNull(d.industry), website: textOrNull(d.website), notes: textOrNull(d.notes),
    started_on: d.started_on || null, churned_on: status === 'churned' ? d.churned_on || null : null,
    address: textOrNull(d.address), foreign_tax_id: null,
  };
  // La identificación tributaria en su país es solo de clientes del exterior (el campo no se muestra para los demás).
  if (isForeign(row)) row.foreign_tax_id = textOrNull(d.foreign_tax_id);
  if (status === 'active' && !row.started_on) row.started_on = today;
  return row;
}

export function normalizeContact(ct) {
  return { id: ct.id || undefined, client_id: ct.client_id, name: textOrNull(ct.name), role: textOrNull(ct.role), email: textOrNull(ct.email)?.toLowerCase() || null,
    phone: textOrNull(ct.phone), whatsapp: !!ct.whatsapp && !!textOrNull(ct.phone), is_primary: !!ct.is_primary, notes: textOrNull(ct.notes) };
}

export function normalizeAccess(a, today) {
  const status = a.status || 'requested';
  return { id: a.id || undefined, client_id: a.client_id, platform: a.platform, account_ref: textOrNull(a.account_ref), status,
    granted_on: status === 'requested' ? null : (a.granted_on || (status === 'granted' ? today : null)), notes: textOrNull(a.notes) };
}

/** [{ currency, cents }] → sumado por moneda (nunca se mezclan monedas), en orden de moneda. */
export function sumByCurrency(items) {
  const m = new Map();
  for (const { currency, cents } of items) if (cents) m.set(currency, (m.get(currency) || 0) + Number(cents));
  return [...m].map(([currency, cents]) => ({ currency, cents })).sort((a, b) => a.currency.localeCompare(b.currency));
}
/** Fee mensual total de los retainers activos de un cliente en `period`, por moneda. */
export function monthlyFees(projects, clientId, period, fees = []) {
  return sumByCurrency(projects.filter(p => p.client_id === clientId && p.kind === 'retainer' && p.status === 'active' && !p.archived_at && A.retainerRunsIn(p, period))
    .map(p => ({ currency: p.currency, cents: A.feeFor(p, period, fees) })));
}
/** Saldo abierto y vencido de un cliente (facturas emitidas con saldo), por moneda. */
export function balances(invoices, clientId, today, grace = 0) {
  const open = invoices.filter(i => i.client_id === clientId && i.status === 'issued' && A.balanceOf(i) > 0);
  const overdue = open.filter(i => A.invoiceDisplayStatus(i, today, grace) === 'overdue');
  const by = list => sumByCurrency(list.map(i => ({ currency: i.currency, cents: A.balanceOf(i) })));
  return { open: by(open), overdue: by(overdue), openCount: open.length, overdueCount: overdue.length };
}
/** Grupo del filtro segmentado: Activos = activos + onboarding. */
export const statusGroup = s => (s === 'active' || s === 'onboarding' ? 'active' : s);
/** ¿El cliente coincide con la búsqueda? (nombre, razón social, industria o CUIT con o sin guiones). */
const fold = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
export function matchClient(c, q) {
  q = fold(q).trim(); if (!q) return true;
  const digits = q.replace(/\D/g, '');
  return [c.name, c.legal_name, c.industry].some(v => fold(v).includes(q)) || (digits.length >= 3 && digits.length === q.replace(/[\s.-]/g, '').length && (c.cuit || '').includes(digits));
}

/** Los gastos y el margen usan tres meses cerrados. El tope y el consumo de un puntual cuentan desde su inicio. */
export function clientWorkQuery(projects, today, { hours, finance }) {
  const ids = projects.map(p => p.id), from = A.addMonths(A.periodOf(today), finance ? -3 : -1);
  const ranges = [];
  if (ids.length && (finance || hours)) ranges.push({ p_from: from, p_to: today, p_project_ids: ids });
  const older = projects.filter(p => p.kind === 'one_off' && p.start_on < from &&
    ((finance && p.pricing === 'capped') || (hours && !p.archived_at && ['active', 'paused'].includes(p.status))));
  // project_usage acepta hasta diez años por consulta. Cada tramo termina antes de empezar el siguiente.
  const first = older.map(p => A.periodOf(p.start_on)).sort()[0];
  if (first) {
    for (const range of usageRanges(first, A.addDays(from, -1))) {
      const active = older.filter(p => p.start_on <= range.p_to);
      ranges.push({ ...range, p_project_ids: active.map(p => p.id) });
    }
  }
  return { ids, from, ranges, finance, hours, today };
}
/** Monedas sin tipo de cambio en alguna de las fechas (para decir cuál falta). */
export function missingRates(currencies, rates, base, dates) {
  return [...new Set(currencies)].filter(c => c && dates.some(d => A.rateOn(rates, c, d, base) == null)).sort();
}
/** Consumo de un proyecto para la barra .burn: retainer → mes en curso; puntual → presupuesto total. */
export function projectBurn(p, entries, fees, today, { warnPct = 80, critPct = 100 } = {}) {
  if (p.kind === 'retainer') {
    const period = A.periodOf(today);
    if (!A.retainerRunsIn(p, period)) return null;
    const r = A.retainerPeriod(p, period, entries, { today, fees, warnPct, critPct });
    return { used: r.used, total: r.available, pct: r.burn_pct, elapsed: r.elapsed_pct, pace: r.pace, fee: r.fee_cents, rollover: r.rollover_in };
  }
  const b = A.oneOffBudget(p, entries, { warnPct, critPct });
  let elapsed = null;
  if (p.start_on && p.end_on && p.end_on > p.start_on) elapsed = Math.max(0, Math.min(100, ((A.dayNum(today) - A.dayNum(p.start_on)) / (A.dayNum(p.end_on) - A.dayNum(p.start_on))) * 100));
  return { used: b.used, total: b.budget, pct: b.burn_pct, elapsed, pace: b.pace, fee: null, rollover: 0 };
}
/** Ritmo de los entregables (A.deliverableProgress.pace) → texto de la barra. */
export const DELIVERY_TEXT = { done: 'Completo', ok: 'Al día', behind: 'Atrasado' };
/**
 * Avance de entregables de un proyecto para la barra .burn (la medida del proyecto cuando la agencia no carga horas):
 * mensual → lo entregado en el mes en curso; puntual → el total hasta hoy. null si el mensual no corre este mes.
 * Devuelve { done, planned, pct, elapsed, pace, tone, label }; sin entregables definidos: planned 0 y pace null.
 */
export function projectDelivery(p, deliverables, logs, today) {
  const period = A.periodOf(today);
  if (p.kind === 'retainer' && !A.retainerRunsIn(p, period)) return null;
  const mine = (deliverables || []).filter(d => d.project_id === p.id), ids = new Set(mine.map(d => d.id));
  const d = A.deliverableProgress(p, period, mine, (logs || []).filter(l => ids.has(l.deliverable_id)), { today });
  return { done: d.done, planned: d.planned, pct: Math.min(100, Math.max(0, d.pct || 0)), elapsed: d.elapsed_pct, pace: d.pace,
    tone: d.pace === 'behind' ? 'warn' : 'ok', label: DELIVERY_TEXT[d.pace] || '' };
}

/** ¿Lo que escribió la persona es el nombre del cliente? (sin distinguir mayúsculas ni espacios de más, igual que delete_client). */
export { confirmsName };

if (demo) mergeDemoLinks(table('share_link').rows());   // links del portal creados en esta demo (la pestaña del portal los ve igual)

// ---------------------------------------------------------------- componente
const blankDraft = () => ({ name: '', legal_name: '', cuit: '', tax_condition: 'RI', country: 'AR', currency: cfg.CURRENCY || 'ARS', status: 'onboarding', health: 'good',
  owner_id: app()?.me?.id || '', industry: '', website: '', notes: '', started_on: '', churned_on: '', address: '', foreign_tax_id: '' });
const draftOf = c => ({ name: c.name || '', legal_name: c.legal_name || '', cuit: c.cuit ? A.fmtCuit(c.cuit) : '', tax_condition: c.tax_condition || 'RI', country: c.country || 'AR',
  currency: c.currency || 'ARS', status: c.status, health: c.health || 'good', owner_id: c.owner_id || '', industry: c.industry || '', website: c.website || '',
  notes: c.notes || '', started_on: c.started_on || '', churned_on: c.churned_on || '', address: c.address || '', foreign_tax_id: c.foreign_tax_id || '' });
const localInput = (d = new Date()) => { const p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`; };
const FIELD_LABEL = { name: 'Nombre comercial', legal_name: 'Razón social', cuit: 'CUIT', tax_condition: 'Condición fiscal', country: 'País', currency: 'Moneda', status: 'Estado', health: 'Salud', churned_on: 'Fecha de baja', website: 'Web', notes: 'Notas', address: 'Domicilio', foreign_tax_id: 'Identificación tributaria' };
const ACT_ICON = { note: 'pencil', call: 'phone', meeting: 'users', email: 'mail', whatsapp: 'message' };
const STATUS_CLASS = { onboarding: 'accent', active: '', paused: 'warn', churned: 'muted' };
const HEALTH_PACE = { good: 'pace-ok', watch: 'pace-warn', risk: 'pace-over' };
const ACCESS_CLASS = { granted: 'ok', requested: 'warn', revoked: 'muted' };
const INV_CLASS = { draft: 'muted', issued: '', partial: 'accent', overdue: 'bad', paid: 'ok', void: 'muted' };

function clientsPage() {
  return {
    ...helpers, cfg, CURRENCIES, COUNTRIES, A_fmtCuit: A.fmtCuit, PLATFORMS, ACCESS_STATUS, KINDS, TAX, STATUSES, HEALTH,
    loaded: false, loading: false, loadError: '', busy: false, listGen: 0, loadPromise: null, sample: null,
    clients: [], members: [], projects: [], fees: [], invoices: [],
    q: '', show: 'active', owner: '', archived: false,
    // panel
    mode: 'view', cid: null, tab: 'resumen', draft: blankDraft(), original: '', error: '', tried: false, errField: '',
    detail: null, detailError: '', detailGen: 0,
    work: null, workFor: null, workLoading: false, workError: '', workGen: 0,
    ct: null, ctError: '', ctField: '', ctOrig: '', ac: null, acError: '', acField: '', acOrig: '',
    newItem: '', itemError: '', editItem: null, itemBusy: false,
    act: { kind: 'note', body: '', happened_at: '' }, actError: '',
    confirmBox: { title: '', desc: '', label: '', run: null, destructive: true },
    del: { impact: null, typed: '', error: '' },
    portal: null, portalLoaded: false, portalBusy: false, portalError: '', portalGen: 0,
    strat: null, stratLoaded: false, stratError: '', stratGen: 0,

    init() {
      const maybeLoad = () => { if (app().view === 'app' && app().has('clientes:view') && !this.loaded) this.load(); };
      this.$watch('$store.app.view', maybeLoad); this.$watch('$store.app.page', maybeLoad);
      window.addEventListener('gf:context', () => {
        this.loaded = false; this.clients = []; this.workGen++; this.work = null; this.workFor = null; Alpine.store('counts').clients = null;
        if (!app().has('clientes:view')) { this.$refs.drawer?.open && this.$refs.drawer.close(); return; }
        maybeLoad(); if (this.$refs.drawer?.open && this.mode === 'view') this.loadDetail();
      });
      let t = null;
      window.addEventListener('gf:data-changed', e => {
        const tb = e.detail?.table; if (e.detail?.source === 'clients' || !this.loaded) return;
        if (['client', 'project', 'project_fee', 'invoice', 'invoice_line', 'payment', 'member', 'tenant_settings'].includes(tb)) { clearTimeout(t); t = setTimeout(() => this.load(true), 150); }
        if (tb === 'client_strategy' && this.$refs.drawer?.open && this.mode === 'view') this.loadStrategy();
        if (['time_entry', 'expense', 'fx_rate', 'tenant_settings', 'project', 'project_fee', 'project_deliverable', 'deliverable_log'].includes(tb)) { this.workFor = null; if (this.$refs.drawer?.open && ['proyectos', 'rentabilidad'].includes(this.tab)) this.loadWork(); }
      });
      window.addEventListener('gf:key', e => this.onKey(e.detail));
      window.addEventListener('gf:refresh', e => { if (e.detail?.page === 'clients' && this.loaded) this.load(true); });   // refresco automático del shell
      maybeLoad();
    },

    // ---- permisos (solo para mostrar u ocultar: la base valida de nuevo)
    get canManage() { return app().has(MANAGE); },
    /** Ve, copia y comparte el link del portal (y lo crea si no hay): clientes:portal, que clientes:manage incluye. */
    get canPortal() { return app().has(PORTAL) || this.canManage; },
    /** Candado del título: «Solo lectura» si no hace nada; «Datos en solo lectura» si comparte el portal pero no edita. */
    get lockText() { return this.mode !== 'view' || this.canManage ? '' : this.canPortal ? 'Datos en solo lectura' : 'Solo lectura'; },
    /** Archivar, restaurar y eliminar: solo dueño o dirección. */
    get canAdmin() { return isClientAdmin(p => app().has(p)); },
    get canBilling() { return app().has('facturacion:view'); },
    get canInvoice() { return app().has('facturacion:manage'); },
    get canFinance() { return app().has('finanzas:view'); },
    /** Fee mensual de los clientes y montos de sus proyectos: solo con proyectos:fees. */
    get canFees() { return app().has(FEES); },
    get canProjects() { return app().has('proyectos:view'); },
    get canNewProject() { return app().has('proyectos:manage'); },
    get isMac() { return app().isMac; },
    get today() { return app().today; },
    get period() { return A.periodOf(this.today); },
    get alertCfg() { return app().settings?.alert_config || {}; },

    async load(quiet = false) {
      if (!app().has('clientes:view') || !app().tenant) return;
      this.loaded = true; if (!quiet) this.loading = true; this.loadError = '';
      const gen = ++this.listGen, tid = app().tenant.id, a = api();
      this.loadPromise = (async () => {
        try {
          sampleInfo({ fresh: true }).then(x => { if (gen === this.listGen) this.sample = x; }, () => {});
          const [clients, members, projects, fees, invoices] = await Promise.all([a.list(tid), a.members(tid).catch(() => []),
            this.canProjects ? a.projects(tid).catch(() => []) : [], this.canProjects ? a.fees(tid).catch(() => []) : [], this.canBilling ? a.invoices(tid).catch(() => []) : []]);
          if (gen !== this.listGen) return;
          Object.assign(this, { clients, members, projects, fees, invoices });
          Alpine.store('counts').clients = clients.filter(c => !c.archived_at && statusGroup(c.status) === 'active').length || null;
        } catch (e) {
          if (gen === this.listGen) this.loadError = /fetch|network/i.test(this.msg(e)) ? 'No hay conexión con el servidor. Revisá internet y volvé a intentar.' : this.msg(e);
        }
        if (gen === this.listGen) this.loading = false;
      })();
      return this.loadPromise;
    },

    /** ¿Es un cliente de los datos de ejemplo? (marca «Ejemplo»; se borran desde Inicio). */
    isSample(id) { return !!this.sample?.has('client', id); },

    // ---- datos derivados de la lista
    decorate(c) {
      return { ...c, fees: monthlyFees(this.projects, c.id, this.period, this.fees),
        bal: balances(this.invoices, c.id, this.today, this.alertCfg.invoice_overdue_grace_days || 0) };
    },
    get rows() { return this.clients.map(c => this.decorate(c)); },
    get live() { return this.clients.filter(c => !c.archived_at); },
    get counts() {
      const l = this.live, n = g => l.filter(c => statusGroup(c.status) === g).length;
      const od = this.canBilling ? this.invoices.filter(i => i.status === 'issued' && A.balanceOf(i) > 0 && A.invoiceDisplayStatus(i, this.today, this.alertCfg.invoice_overdue_grace_days || 0) === 'overdue') : [];
      return { active: n('active'), paused: n('paused'), churned: n('churned'), all: l.length, archived: this.clients.length - l.length,
        onboarding: l.filter(c => c.status === 'onboarding').length, risk: l.filter(c => statusGroup(c.status) === 'active' && c.health === 'risk').length,
        overdue: new Set(od.map(i => i.client_id)).size, overdueInv: od.length };
    },
    get owners() { const ids = new Set(this.clients.map(c => c.owner_id).filter(Boolean)); return this.members.filter(m => ids.has(m.id)); },
    get shown() {
      const meId = app().me?.id;
      return this.rows.filter(c => (this.archived ? !!c.archived_at : !c.archived_at && (this.show === 'all' || statusGroup(c.status) === this.show))
        && (!this.owner || (this.owner === 'none' ? !c.owner_id : this.owner === 'me' ? c.owner_id === meId : c.owner_id === this.owner)) && matchClient(c, this.q))
        .sort((a, b) => a.name.localeCompare(b.name, 'es'));
    },
    get filtered() { return !!(this.q || this.owner || this.archived || this.show !== 'active'); },
    clearFilters() { this.q = ''; this.owner = ''; this.archived = false; this.show = 'active'; },

    // ---- textos y clases
    memberName(id) { return this.members.find(m => m.id === id)?.name || ''; },
    statusClass(s) { return STATUS_CLASS[s] || ''; },
    healthPace(h) { return HEALTH_PACE[h] || ''; },
    accessClass(s) { return ACCESS_CLASS[s] || ''; },
    actIcon(k) { return ACT_ICON[k] || 'pencil'; },
    moneyText(list, short = true) { return list?.length ? list.map(m => short ? this.fmtCentsShort(m.cents, m.currency) : this.fmtCents(m.cents, m.currency)).join(' + ') : '—'; },
    countryName(c) { return COUNTRIES[c] || c; },
    get countryOptions() { const k = Object.keys(COUNTRIES); return this.draft.country && !k.includes(this.draft.country) ? [this.draft.country, ...k] : k; },
    get currencyOptions() { return this.draft.currency && !CURRENCIES.includes(this.draft.currency) ? [this.draft.currency, ...CURRENCIES] : CURRENCIES; },
    get ownerOptions() { return this.members.filter(m => m.active !== false || m.id === this.draft.owner_id); },
    safeHttps,
    isMonthly: x => x?.kind === 'retainer',
    waLink, telHref,
    refHref(r) { return safeHttps(r); },

    // ---- panel del cliente
    get current() { const c = this.cid && this.clients.find(x => x.id === this.cid); return c ? this.decorate(c) : null; },
    get readOnly() { return !this.canManage || (this.mode === 'view' && !!this.current?.archived_at); },
    get canEdit() { return this.mode === 'view' && this.canManage && !this.current?.archived_at; },
    get tabs() {
      const d = this.detail, done = d ? d.items.filter(i => i.done_at).length : 0;
      return [
        { id: 'resumen', label: 'Resumen' },
        { id: 'datos', label: 'Datos' },
        this.canStrategy && { id: 'estrategia', label: 'Estrategia' },
        { id: 'contactos', label: 'Contactos', n: d?.contacts.length },
        { id: 'accesos', label: 'Accesos', n: d?.access.length },
        { id: 'onboarding', label: 'Onboarding', n: d && d.items.length ? done + '/' + d.items.length : null },
        { id: 'actividad', label: 'Actividad', n: d?.activity.length },
        this.canProjects && { id: 'proyectos', label: 'Proyectos', n: this.clientProjects.length },
        this.canFinance && { id: 'rentabilidad', label: 'Rentabilidad' },
        this.canBilling && { id: 'facturacion', label: 'Facturación' },
      ].filter(Boolean);
    },
    setTab(id, focus = false) {
      this.tab = id;
      if (['proyectos', 'rentabilidad'].includes(id)) this.loadWork();
      this.$nextTick(() => { const b = document.getElementById('cl-tab-' + id); b?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' }); if (focus) b?.focus(); });
    },
    tabKey(e) {
      const to = tabFromKey(e.key, this.tabs.map(t => t.id), this.tab);
      if (to) { e.preventDefault(); this.setTab(to, true); }
    },
    resetForms() {
      Object.assign(this, { error: '', tried: false, errField: '', ct: null, ctError: '', ctField: '', ctOrig: '', ac: null, acError: '', acField: '', acOrig: '', newItem: '', itemError: '', editItem: null,
        act: { kind: 'note', body: '', happened_at: localInput() }, actError: '' });
    },
    get draftKey() { return JSON.stringify(normalizeClient(this.draft, this.today)); },
    get dirty() { return this.draftKey !== this.original; },
    /** Formularios chicos a medio llenar (contacto, acceso, ítem, registro): también se pierden al cerrar el panel. */
    get subDirty() {
      return (!!this.ct && JSON.stringify(this.ct) !== this.ctOrig) || (!!this.ac && JSON.stringify(this.ac) !== this.acOrig) || !!this.newItem.trim() || !!this.act.body.trim() || !!this.editItem;
    },
    get ownerLabel() {
      const o = this.owner; if (!o) return 'Responsable';
      return o === 'me' ? 'Mis clientes' : o === 'none' ? 'Sin asignar' : (this.memberName(o) || 'Responsable');
    },
    get anyDirty() { return this.dirty || this.subDirty; },
    get errMap() { return this.tried ? Object.fromEntries(clientErrors(normalizeClient(this.draft, this.today)).map(e => [e.field, e.message])) : {}; },
    get errCount() { return Object.keys(this.errMap).length; },
    invalid(f) { return this.errMap[f] ? 'true' : null; },
    get formSummary() {
      if (this.mode === 'create') return this.errCount ? '' : (this.dirty ? '' : 'Falta el nombre');
      return this.dirty ? 'Hay cambios sin guardar' : this.subDirty ? 'Hay datos sin guardar en esta pestaña' : 'Sin cambios';
    },

    /** `opts.tab`: pestaña con la que se abre (p. ej. 'estrategia' al volver del editor de estrategia). */
    async openClient(id, opts = {}) {
      if (app().page !== 'clients' && !(await app().go('clients'))) return;
      if (!this.clients.some(c => c.id === id)) { if (!this.loaded || !this.loadPromise) this.load(true); await this.loadPromise; }
      if (!this.clients.some(c => c.id === id)) await this.load(true);
      const c = this.clients.find(x => x.id === id);
      if (!c) return app().toast('error', 'No se encontró el cliente', 'Puede que no exista o que no tengas acceso.');
      this.mode = 'view'; this.cid = id; this.tab = opts.tab && this.tabs.some(t => t.id === opts.tab) ? opts.tab : 'resumen'; this.draft = draftOf(c); this.original = this.draftKey; this.resetForms();
      this.detail = null; this.workFor = null; this.work = null;
      const d = this.$refs.drawer; if (!d.open) d.showModal();
      guardDialog(d, () => this.anyDirty);
      this.$nextTick(() => d.querySelector('.cl-close')?.focus());
      this.loadDetail(); this.loadPortal(); this.loadStrategy();
      if (['proyectos', 'rentabilidad'].includes(this.tab)) this.loadWork();
    },
    async openCreate() {
      if (!this.canManage) return app().toast('error', 'No tenés permiso para crear clientes', 'Pedile a quien administra la agencia que te dé «Crear y editar clientes».');
      if (app().page !== 'clients' && !(await app().go('clients'))) return;
      this.mode = 'create'; this.cid = null; this.tab = 'datos'; this.draft = blankDraft(); this.original = this.draftKey; this.detail = null; this.resetForms();
      const d = this.$refs.drawer; if (!d.open) d.showModal();
      guardDialog(d, () => this.anyDirty);
      this.$nextTick(() => document.getElementById('cl-f-name')?.focus());
    },
    /** Cierra el panel; con cambios sin guardar pregunta antes (devuelve false si se decide quedarse). */
    async closeDrawer() { return closeGuarded(this.$refs.drawer); },
    onCountry() { if (this.draft.country !== 'AR' && ['RI', 'MONO', 'EXENTO'].includes(this.draft.tax_condition)) this.draft.tax_condition = 'EXTERIOR'; },
    get foreign() { return isForeign(this.draft); },
    get countryHint() { return exportCountryHint(this.draft); },
    isForeign,
    /** Error de guardado: si la base todavía no tiene las columnas de la Factura E, lo dice en vez de mostrar el error crudo. */
    saveErrorText(e) {
      if (isMissingColumn(e) && /address|foreign_tax_id/.test(e?.message || '')) {
        console.warn('Falta aplicar la migración 20261206000100_factura_e.sql en Supabase.');
        return 'Falta aplicar la actualización de la base para guardar el domicilio y la identificación tributaria (Factura E). Avisá a quien administra el sistema; el resto de la ficha se puede guardar dejando esos dos campos como estaban.';
      }
      return this.msg(e);
    },
    fmtCuitField() { if (A.validCuit(this.draft.cuit)) this.draft.cuit = A.fmtCuit(this.draft.cuit); },

    async save() {
      if (this.busy || this.readOnly) return;
      this.tried = true; this.error = '';
      const row = normalizeClient(this.draft, this.today), errs = clientErrors(row);
      if (errs.length) {
        this.error = errs.length === 1 ? errs[0].message : 'Hay ' + errs.length + ' campos para revisar: ' + errs.map(e => FIELD_LABEL[e.field] || e.field).join(', ') + '.';
        this.errField = errs[0].field; this.tab = 'datos';
        this.$nextTick(() => focusFirstError(this.$refs.drawer));
        return;
      }
      this.busy = true;
      try {
        const tid = app().tenant.id;
        if (this.mode === 'create') {
          const c = await api().create(tid, clientPatch(row));
          app().toast('success', 'Cliente creado', 'Se armó su checklist de onboarding. Ahora sumá contactos y accesos.');
          emitChange('client', 'clients'); await this.load(true); this.busy = false;
          return this.openClient(c.id);
        }
        await api().update(tid, this.cid, clientPatch(row, this.clients.find(x => x.id === this.cid)));
        app().toast('success', 'Cambios guardados', row.name);
        emitChange('client', 'clients'); await this.load(true);
        const c = this.clients.find(x => x.id === this.cid); if (c) { this.draft = draftOf(c); this.original = this.draftKey; this.tried = false; }
      } catch (e) { this.error = this.saveErrorText(e); app().toast('error', 'No se pudo guardar', this.error); }
      this.busy = false;
    },
    editName() { this.setTab('datos'); this.$nextTick(() => { const f = document.getElementById('cl-f-name'); f?.focus(); f?.select(); }); },
    seeError() { this.tab = 'datos'; this.$nextTick(() => { if (!focusFirstError(this.$refs.drawer)) this.$refs.drawer.querySelector('.drawer-body')?.scrollTo({ top: 0, behavior: 'smooth' }); }); },
    discard() { if (this.mode === 'create') return this.closeDrawer(); const c = this.clients.find(x => x.id === this.cid); if (c) { this.draft = draftOf(c); this.original = this.draftKey; } this.tried = false; this.error = ''; },
    askArchive() {
      const c = this.current; if (!c || this.busy || !this.canAdmin) return;
      if (c.archived_at) return this.toggleArchive();
      this.ask({ title: '¿Archivar a ' + c.name + '?', desc: 'Deja de aparecer en las listas, los selectores y los tableros, junto con sus proyectos, tareas y contenidos' + (this.hoursOn ? ', y ya no se le cargan horas' : '') + '. No se borra nada: podés restaurarlo desde «Archivados».', label: 'Archivar', run: () => this.toggleArchive() });
    },
    /** Pide a la base qué pasa si se borra (conteos) y abre la confirmación: o explica por qué no se puede, o pide escribir el nombre. */
    async askDelete() {
      const c = this.current; if (!c || this.busy || !this.canAdmin) return;
      this.busy = true; this.error = '';
      try { this.del = { impact: await api().deletePreview(app().tenant.id, c.id), typed: '', error: '' }; this.$refs.delDialog.showModal(); }
      catch (e) { this.error = this.msg(e); app().toast('error', 'No se pudo eliminar', this.error); }
      this.busy = false;
    },
    get delText() { return deleteImpactText(this.del.impact); },
    get delReady() { return !!this.del.impact?.can_delete && confirmsName(this.del.typed, this.del.impact.client.name); },
    closeDelete() { this.$refs.delDialog.close(); },
    archiveInstead() { this.closeDelete(); return this.toggleArchive(); },
    async doDelete() {
      const c = this.current; if (!c || this.busy || !this.delReady) return; this.busy = true; this.del.error = '';
      try {
        await api().remove(app().tenant.id, c.id, this.del.typed);
        this.closeDelete(); app().toast('success', 'Se eliminó «' + c.name + '»', '');
        // Se fueron también sus proyectos, tareas y contenidos: que las otras pantallas se enteren.
        ['client', 'project', 'task', 'content_item', 'deal', 'proposal'].forEach(t => emitChange(t, 'clients'));
        this.$refs.drawer.close?.(); await this.load(true);
      } catch (e) { this.del.error = this.msg(e); }
      this.busy = false;
    },
    async toggleArchive() {
      const c = this.current; if (!c || this.busy) return; this.busy = true; this.error = '';
      try {
        await api().setArchived(app().tenant.id, c.id, !c.archived_at);
        app().toast('success', c.archived_at ? 'Se restauró «' + c.name + '»' : 'Se archivó «' + c.name + '»', c.archived_at ? '' : 'Ya no aparece en la lista. Lo encontrás en «Archivados».');
        emitChange('client', 'clients'); await this.load(true);
      } catch (e) { this.error = this.msg(e); app().toast('error', 'No se pudo completar', this.error); }
      this.busy = false;
    },

    // ---- detalle (contactos, accesos, onboarding, actividad)
    async loadDetail() {
      const cid = this.cid, gen = ++this.detailGen; if (!cid) return;
      this.detailError = '';
      try { const d = await api().detail(app().tenant.id, cid); if (gen === this.detailGen && cid === this.cid) this.detail = d; }
      catch (e) { if (gen === this.detailGen) this.detailError = this.msg(e); }
    },
    async run(fn, { err = 'error', ok, okDetail = '', table: t, reload = true } = {}) {
      this.itemBusy = true; this[err] = '';
      try { const r = await fn(); if (ok) app().toast('success', ok, okDetail); if (t) emitChange(t, 'clients'); if (reload) await this.loadDetail(); this.itemBusy = false; return r ?? true; }
      catch (e) { this[err] = this.msg(e); this.itemBusy = false; return false; }
    },
    get contacts() { return (this.detail?.contacts || []).slice().sort((a, b) => (b.is_primary - a.is_primary) || a.name.localeCompare(b.name, 'es')); },
    get primary() { return this.contacts.find(x => x.is_primary) || null; },
    editContact(c = null) {
      this.ctError = ''; this.ctField = '';
      this.ct = c ? { ...c, email: c.email || '', phone: c.phone || '', role: c.role || '', notes: c.notes || '' }
        : { id: null, client_id: this.cid, name: '', role: '', email: '', phone: '', whatsapp: false, is_primary: !this.contacts.length, notes: '' };
      this.ctOrig = JSON.stringify(this.ct);
      this.$nextTick(() => document.getElementById('cl-ct-name')?.focus());
    },
    async saveContact() {
      const row = normalizeContact({ ...this.ct, client_id: this.cid }), v = validateContact(row);
      if (v) { this.ctError = v.message; this.ctField = v.field; return document.getElementById('cl-ct-' + v.field)?.focus(); }
      if (await this.run(() => api().saveContact(app().tenant.id, row), { err: 'ctError', ok: row.id ? 'Contacto actualizado' : 'Contacto agregado', okDetail: row.name, table: 'contact' })) this.ct = null;
    },
    askRemoveContact(c) {
      this.ask({ title: '¿Quitar a ' + c.name + '?', desc: 'Se borra el contacto de la ficha del cliente. El historial no cambia.', label: 'Quitar contacto',
        run: () => this.run(() => api().removeContact(app().tenant.id, c.id), { err: 'ctError', ok: 'Contacto quitado', okDetail: c.name, table: 'contact' }) });
    },

    get accessList() { return (this.detail?.access || []).slice().sort((a, b) => ACCESS_STATUS.indexOf(a.status) - ACCESS_STATUS.indexOf(b.status) || this.lbl('accessPlatform', a.platform).localeCompare(this.lbl('accessPlatform', b.platform), 'es')); },
    get accessGranted() { return (this.detail?.access || []).filter(a => a.status === 'granted').length; },
    editAccess(a = null) {
      this.acError = ''; this.acField = '';
      this.ac = a ? { ...a, account_ref: a.account_ref || '', notes: a.notes || '', granted_on: a.granted_on || '' }
        : { id: null, client_id: this.cid, platform: 'meta_bm', account_ref: '', status: 'requested', granted_on: '', notes: '' };
      this.acOrig = JSON.stringify(this.ac);
      this.$nextTick(() => document.getElementById('cl-ac-platform')?.focus());
    },
    async saveAccess() {
      const row = normalizeAccess({ ...this.ac, client_id: this.cid }, this.today), v = validateAccess(row);
      if (v) { this.acError = v.message; this.acField = v.field; return document.getElementById('cl-ac-' + v.field)?.focus(); }
      if (await this.run(() => api().saveAccess(app().tenant.id, row), { err: 'acError', ok: row.id ? 'Acceso actualizado' : 'Acceso registrado', okDetail: this.lbl('accessPlatform', row.platform), table: 'client_access' })) this.ac = null;
    },
    grant(a) { return this.run(() => api().grantAccess(app().tenant.id, a.id, this.today), { err: 'acError', ok: 'Acceso otorgado', okDetail: this.lbl('accessPlatform', a.platform), table: 'client_access' }); },
    askRemoveAccess(a) {
      this.ask({ title: '¿Quitar el acceso a ' + this.lbl('accessPlatform', a.platform) + '?', desc: 'Se borra solo del registro. Si todavía tenemos acceso en la plataforma, quitalo allá también.', label: 'Quitar del registro',
        run: () => this.run(() => api().removeAccess(app().tenant.id, a.id), { err: 'acError', ok: 'Acceso quitado del registro', table: 'client_access' }) });
    },

    get items() { return (this.detail?.items || []).slice().sort((a, b) => a.position - b.position); },
    get itemsDone() { return this.items.filter(i => i.done_at).length; },
    get itemsPct() { return this.pct(this.itemsDone, this.items.length); },
    toggleItem(i) { return this.run(() => api().setItemDone(app().tenant.id, i.id, !i.done_at, app().me?.id), { err: 'itemError', table: 'onboarding_item' }); },
    async addItem() {
      const t = this.newItem.trim(), v = validateItemTitle(t); if (v) { this.itemError = v; return document.getElementById('cl-new-item')?.focus(); }
      const pos = this.items.reduce((m, i) => Math.max(m, i.position), -1) + 1;
      if (await this.run(() => api().addItem(app().tenant.id, this.cid, t, pos), { err: 'itemError', table: 'onboarding_item' })) { this.newItem = ''; this.$nextTick(() => document.getElementById('cl-new-item')?.focus()); }
    },
    startRename(i) { this.editItem = { id: i.id, title: i.title }; this.itemError = ''; this.$nextTick(() => document.getElementById('cl-item-edit')?.focus()); },
    async saveRename() {
      const e = this.editItem; if (!e) return; const i = this.items.find(x => x.id === e.id);
      if (!i || e.title.trim() === i.title) { this.editItem = null; return; }
      const v = validateItemTitle(e.title); if (v) { this.itemError = v; return; }
      if (await this.run(() => api().renameItem(app().tenant.id, e.id, e.title.trim()), { err: 'itemError', table: 'onboarding_item' })) this.editItem = null;
    },
    askRemoveItem(i) {
      this.ask({ title: '¿Quitar «' + i.title + '»?', desc: 'Se borra el ítem del checklist de onboarding.', label: 'Quitar ítem', run: () => this.removeItem(i) });
    },
    removeItem(i) { return this.run(() => api().removeItem(app().tenant.id, i.id), { err: 'itemError', ok: 'Ítem quitado', okDetail: i.title, table: 'onboarding_item' }); },
    async moveItem(i, dir) {
      const list = this.items, k = list.findIndex(x => x.id === i.id), j = k + dir; if (j < 0 || j >= list.length) return;
      let a = list[k], b = list[j];
      if (a.position === b.position) { a = { ...a, position: k }; b = { ...b, position: j }; }   // posiciones repetidas: se ordenan por índice
      await this.run(() => api().swapItems(app().tenant.id, a, b), { err: 'itemError', table: 'onboarding_item' });
      this.$nextTick(() => document.getElementById(`cl-item-${i.id}-${dir < 0 ? 'up' : 'down'}`)?.focus());
    },

    get activity() { return (this.detail?.activity || []).slice().sort((a, b) => String(b.happened_at).localeCompare(String(a.happened_at))); },
    async addActivity() {
      const a = { client_id: this.cid, kind: this.act.kind, body: this.act.body.trim(), happened_at: this.act.happened_at ? new Date(this.act.happened_at).toISOString() : '' };
      const v = validateActivity(a); if (v) { this.actError = v; return document.getElementById('cl-act-body')?.focus(); }
      if (await this.run(() => api().addActivity(app().tenant.id, a, app().me?.id), { err: 'actError', ok: 'Se agregó al historial', okDetail: this.lbl('activityKind', a.kind), table: 'activity' }))
        this.act = { kind: a.kind, body: '', happened_at: localInput() };
    },

    // ---- proyectos, consumo y rentabilidad
    get clientProjects() {
      const order = { active: 0, paused: 1, done: 2, cancelled: 3 };
      return this.projects.filter(p => p.client_id === this.cid && !p.archived_at)
        .sort((a, b) => (b.kind === 'retainer') - (a.kind === 'retainer') || (order[a.status] ?? 9) - (order[b.status] ?? 9) || a.name.localeCompare(b.name, 'es'));
    },
    async loadWork(force = false) {
      const cid = this.cid; if (!cid || (!force && this.workFor === cid)) return;
      const gen = ++this.workGen; this.workLoading = true; this.workError = '';
      try {
        const query = clientWorkQuery(this.projects.filter(p => p.client_id === cid), this.today, { hours: this.hoursOn, finance: this.canFinance });
        const [w, dv] = await Promise.all([api().work(app().tenant.id, cid, query),
          this.hoursOn ? null : api().deliverables(app().tenant.id, query.ids)]);
        if (gen === this.workGen && cid === this.cid) { this.work = { ...w, deliverables: dv?.deliverables || [], logs: dv?.logs || [] }; this.workFor = cid; }
      } catch (e) { if (gen === this.workGen) this.workError = this.msg(e); }
      if (gen === this.workGen) this.workLoading = false;
    },
    /** Módulo Horas encendido. Apagado: cada proyecto muestra el avance de sus entregables en lugar del consumo de horas. */
    get hoursOn() { void app().settings; return app().hoursOn; },   // lee settings para que la vista se entere cuando se prende o apaga el módulo
    get burns() {
      const w = this.work, ac = this.alertCfg, hours = this.hoursOn;
      return this.clientProjects.map(p => ({ ...p, burn: hours && w && ['active', 'paused'].includes(p.status)
        ? projectBurn(p, w.entries, this.fees, this.today, { warnPct: ac.burn_warn_pct ?? 80, critPct: ac.burn_crit_pct ?? 100 }) : null,
        dl: !hours && w && ['active', 'paused'].includes(p.status) ? projectDelivery(p, w.deliverables, w.logs, this.today) : null,
        fee: p.kind === 'retainer' ? A.feeFor(p, this.period, this.fees) : Number(p.fee_cents) || 0 }));
    },
    burnWidth(b) { return Number.isFinite(b.pct) ? Math.min(100, Math.max(0, b.pct)) : 100; },
    burnText(b) {
      if (!b.total) return b.used ? this.fmtHours(b.used) + ' h cargadas, sin horas incluidas' : 'Sin presupuesto de horas';
      return this.fmtHours(b.used) + ' de ' + this.fmtHours(b.total) + ' h · ' + this.pctText(b.pct, 0);
    },
    paceLabel(p) { return PACE_TEXT[p] || ''; },
    async openProject(id) { if (await app().go('projects')) instanceOf('projects')?.openProject?.(id); },
    async newProject() { const cid = this.cid; if (await app().go('projects')) instanceOf('projects')?.openCreate?.({ client_id: cid }); },
    get profit() { return this.canFinance ? this.work?.profit : null; },
    get profitError() { return this.workError || (this.work?.financeError ? this.msg(this.work.financeError) : ''); },
    missingRateText: A.missingRateText,
    monthName(p) {
      try { const t = new Intl.DateTimeFormat(cfg.LOCALE || 'es-AR', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(A.dayNum(p) * 864e5).replace(' de ', ' '); return t.charAt(0).toUpperCase() + t.slice(1); }
      catch { return p.slice(0, 7); }
    },
    pctOrDash(v) { return v == null ? '—' : this.pctText(v, 0); },
    approx(profit) { return profit?.converted ? '≈ ' : ''; },
    rateText(c, cur) { return c == null ? '—' : this.fmtCentsShort(c, cur) + '/h'; },

    // ---- facturación
    get clientInvoices() {
      const g = this.alertCfg.invoice_overdue_grace_days || 0;
      return this.invoices.filter(i => i.client_id === this.cid).map(i => ({ ...i, shown: A.invoiceDisplayStatus(i, this.today, g), balance: A.balanceOf(i) }))
        .sort((a, b) => String(b.issue_date || b.created_at || '').localeCompare(String(a.issue_date || a.created_at || '')));
    },
    invClass(s) { return INV_CLASS[s] || ''; },
    async openInvoice(id) { if (await app().go('invoices')) instanceOf('invoices')?.openInvoice?.(id); },
    async newInvoice() { const cid = this.cid; if (await app().go('invoices')) instanceOf('invoices')?.openCreate?.({ client_id: cid }); },
    async goInvoices() { await app().go('invoices'); },
    async openKpis() { const cid = this.cid; if (await app().go('reports')) instanceOf('reports')?.openKpis?.({ client_id: cid }); },

    // ---- portal del cliente (link privado sin login: docs/DATA-MODEL.md → share_link)
    async loadPortal() {
      const cid = this.cid, gen = ++this.portalGen; this.portal = null; this.portalLoaded = false; this.portalError = '';
      if (!cid || !this.canPortal) return;
      try { const l = await api().portalLink(app().tenant.id, cid); if (gen === this.portalGen) { this.portal = l; this.portalLoaded = true; } }
      catch (e) { if (gen === this.portalGen) { this.portalError = this.missingFeature(e, 'de la Fase 2 (share_link)') || this.msg(e); this.portalLoaded = true; } }
    },
    get portalUrl() { return this.portal ? shareUrl(this.portal.token, { demo }) : ''; },
    get portalMessage() { return `Hola${this.primary ? ' ' + this.primary.name.split(/\s+/)[0] : ''}! Te comparto el portal de ${this.current?.name || 'tu empresa'} con ${app().tenant?.name || 'la agencia'}: ahí ves el trabajo del mes, los contenidos para aprobar, las facturas y los resultados. ${this.portalUrl}`; },
    get portalWa() { const base = this.primary?.whatsapp && waLink(this.primary.phone) || 'https://wa.me/'; return base + '?text=' + encodeURIComponent(this.portalMessage); },
    get portalMail() { return 'mailto:' + encodeURIComponent(this.primary?.email || '') + '?subject=' + encodeURIComponent('Tu portal con ' + (app().tenant?.name || 'la agencia')) + '&body=' + encodeURIComponent(this.portalMessage); },
    async portalRun(fn, ok, okDetail = '') {
      if (this.portalBusy) return; this.portalBusy = true; this.portalError = '';
      try { await fn(); app().toast('success', ok, okDetail); emitChange('share_link', 'clients'); await this.loadPortal(); }
      catch (e) { this.portalError = this.missingFeature(e, 'de la Fase 2 (share_link)') || this.msg(e); }
      this.portalBusy = false;
    },
    createPortal() { const c = this.current; if (!c || this.portal) return; return this.portalRun(() => api().createPortalLink(app().tenant.id, c.id, 'Portal de ' + c.name), 'Link del portal creado', 'Copialo y mandáselo al cliente.'); },
    revokePortal() {
      const l = this.portal; if (!l) return;
      this.ask({ title: '¿Desactivar el link del portal?', desc: 'El cliente ya no va a poder entrar con este link. Podés crear uno nuevo cuando quieras.', label: 'Desactivar',
        run: () => this.portalRun(() => api().revokeLink(app().tenant.id, l.id), 'Link desactivado') });
    },
    regeneratePortal() {
      const l = this.portal, c = this.current; if (!l || !c) return;
      this.ask({ title: '¿Generar un link nuevo?', desc: 'El link actual deja de funcionar. Vas a tener que mandarle el nuevo al cliente.', label: 'Generar link nuevo',
        run: () => this.portalRun(async () => { await api().createPortalLink(app().tenant.id, c.id, 'Portal de ' + c.name); await api().revokeLink(app().tenant.id, l.id); },
          'Link nuevo generado', 'El anterior ya no funciona.') });
    },
    async copyPortal() {
      try { await navigator.clipboard.writeText(this.portalUrl); app().toast('success', 'Link copiado', 'Pegalo en WhatsApp o en un mail.'); }
      catch { this.$refs.portalUrl?.select?.(); app().toast('info', 'Copialo a mano', 'Quedó seleccionado: usá Ctrl+C (o ⌘C).'); }
    },

    // ---- estrategia del cliente (resumen; se edita en Estrategia)
    async loadStrategy() {
      const cid = this.cid, gen = ++this.stratGen; this.strat = null; this.stratLoaded = false; this.stratError = '';
      if (!cid) return;
      try { const s = await api().strategy(app().tenant.id, cid); if (gen === this.stratGen) { this.strat = s; this.stratLoaded = true; } }
      catch (e) { if (gen === this.stratGen) { this.stratError = this.missingFeature(e, '20261106000100_strategy') || this.msg(e); this.stratLoaded = true; } }
    },
    get canStrategy() { return app().isEnabled('strategy') && app().hasAny('clientes:view', 'contenidos:view'); },
    /** Lo que usa el equipo al producir (tono, colores, tipografías, pilares, qué sí / qué no): el mismo resumen que la «Guía de marca» de Contenidos. */
    get stratGuide() { return brandGuide(this.strat); },
    get stratPct() { return this.strat ? strategyCompleteness(this.strat) : 0; },
    get stratMissing() { return missingSections(this.strat); },
    stratLabel(st) { return { draft: 'Borrador', in_review: 'Enviada al cliente', approved: 'Aprobada' }[st] || 'Sin estrategia'; },
    stratClass(st) { return { in_review: 'warn', approved: 'ok' }[st] || ''; },
    async openStrategy() { const cid = this.cid; if (await app().go('strategy')) instanceOf('strategy')?.openStrategy(cid, { from: 'clients' }); },
    /** La lista de estrategias de todos los clientes (ya no está en el menú lateral). */
    async openStrategies() { if (await app().go('strategy')) instanceOf('strategy')?.closeEditor(true); },

    // ---- confirmación
    ask(box) { this.confirmBox = { destructive: true, ...box }; this.$refs.confirm.showModal(); },
    async confirmRun() { const f = this.confirmBox.run; this.$refs.confirm.close(); if (f) await f(); },

    // ---- atajos y paleta
    onKey(e) {
      if (app().page !== 'clients') return;
      const drawer = this.$refs.drawer;
      if ((e.metaKey || e.ctrlKey) && e.key === 'Enter' && drawer?.open && !this.$refs.confirm.open && !this.ct && !this.ac) { e.preventDefault(); if (this.dirty && !this.readOnly) this.save(); return; }
      if (shortcutBlocked(e)) return;
      if (e.key === '/') { e.preventDefault(); this.$refs.search?.focus(); }
      else if (e.key.toLowerCase() === 'c' && this.canManage) { e.preventDefault(); this.openCreate(); }
    },
    search(q) {
      if (!q || !this.clients.length) return [];
      return this.clients.filter(c => !c.archived_at && matchClient(c, q)).slice(0, 6).map(c => ({
        label: c.name, sub: [c.legal_name, c.cuit && A.fmtCuit(c.cuit)].filter(Boolean).join(' · ') || this.lbl('clientStatus', c.status), icon: 'building',
        run: () => this.openClient(c.id) }));
    },
    commands() { return this.canManage ? [{ label: 'Crear cliente', icon: 'plus', run: () => this.openCreate() }] : []; },
  };
}

register({
  id: 'clients', component: clientsPage,
  search: q => instanceOf('clients')?.search(q) || [],
  commands: () => instanceOf('clients')?.commands() || [],
});
