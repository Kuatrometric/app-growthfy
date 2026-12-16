// reports: reglas, textos y datos que comparten la pantalla (apps/app/features/reports/) y la demo. Sin red.
import * as A from '../../../core/src/agency.js';
import { LABELS, cfg } from '../runtime.js';
import { demoDb } from '../demo/db.js';

// ================================================================ cálculos puros (sin DOM)
/** Porcentaje con un decimal; null si no hay base (∞, NaN o null). */
export const r1 = v => (v == null || !Number.isFinite(v) ? null : Math.round(v * 10) / 10);

export const KPI_CHANNELS = Object.keys(LABELS.kpiChannel);

// ================================================================ datos
export const reportCurrency = () => cfg.REPORT_CURRENCY || demoDb.settings.report_currency || 'USD';

export const dupMsg = 'Ya hay KPIs de ese canal para ese mes. Editá ese registro en lugar de crear otro.';

// ================================================================ reportes (cálculos puros: rangos, comercial, KPIs y CSV)
export const dayOf = ts => (ts ? String(ts).slice(0, 10) : '');
export const MAX_RANGE_MONTHS = 36;

/**
 * Rango de meses de un preset: '6m' (últimos 6, incluido el actual), '12m', 'ytd' (desde enero) o 'custom' ({ from, to } en 'AAAA-MM' o períodos).
 * Devuelve { from, to } como períodos (día 1). El personalizado se ordena, no pasa del mes actual y tiene como máximo 36 meses.
 */
export function rangeFor(preset, today, custom = {}) {
  const cur = A.periodOf(today);
  if (preset === '12m') return { from: A.addMonths(cur, -11), to: cur };
  if (preset === 'ytd') return { from: cur.slice(0, 4) + '-01-01', to: cur };
  if (preset === 'custom') {
    const ok = v => /^\d{4}-\d{2}/.test(String(v || ''));
    let from = ok(custom.from) ? A.periodOf(custom.from) : A.addMonths(cur, -5), to = ok(custom.to) ? A.periodOf(custom.to) : cur;
    if (from > to) [from, to] = [to, from];
    if (to > cur) to = cur;
    if (from > to) from = to;
    if (A.monthsBetween(from, to) >= MAX_RANGE_MONTHS) from = A.addMonths(to, -(MAX_RANGE_MONTHS - 1));
    return { from, to };
  }
  return { from: A.addMonths(cur, -5), to: cur };
}

/** Motivo de pérdida normalizado a una clave de LABELS.lostReason («competencia: eligió X» → competencia). */
export function lostReasonKey(reason) {
  const s = String(reason || '').trim().toLowerCase(); if (!s) return 'otro';
  return Object.keys(LABELS.lostReason).sort((a, b) => b.length - a.length).find(k => s === k || s.startsWith(k)) || 'otro';
}

/**
 * Comercial por mes, motivo y origen (deals cerrados o creados en el rango), en `currency`.
 * Mensual y puntual nunca se suman: cada monto viene en dos campos (`_monthly_cents` y `_one_off_cents`, según `deal.value_kind`).
 * Devuelve { months: [{ period, won_count, won_monthly_cents, won_one_off_cents, lost_count, lost_monthly_cents, lost_one_off_cents }],
 *            reasons: [{ reason, count, monthly_cents, one_off_cents }],
 *            sources: [{ source, count, won_count, lost_count, won_monthly_cents, won_one_off_cents, win_rate_pct }], missing_fx }.
 * @param {any[]} deals @param {string} from @param {string} to @param {string} currency
 * @param {{ rates?: any[], base?: string, today?: string }} [opts]
 */
export function dealBreakdowns(deals, from, to, currency, { rates = [], base = 'ARS', today } = {}) {
  const periods = A.periodsBetween(from, to), end = A.periodEnd(A.periodOf(to)), start = A.periodOf(from);
  let missing_fx = false;
  const conv = d => { const v = A.convert(Number(d.value_cents) || 0, d.currency, currency, { rates, date: today || end, base }); if (v == null) { missing_fx = true; return 0; } return v; };
  const inR = ts => { const d = dayOf(ts); return !!d && d >= start && d <= end; };
  const months = periods.map(period => ({ period, won_count: 0, won_monthly_cents: 0, won_one_off_cents: 0, lost_count: 0, lost_monthly_cents: 0, lost_one_off_cents: 0 }));
  const kind = d => (d.value_kind === 'one_off' ? 'one_off' : 'monthly');
  const mi = new Map(months.map(m => [m.period, m]));
  const reasons = new Map(), sources = new Map();
  for (const d of deals || []) {
    const won = d.stage === 'won' && inR(d.won_at), lost = d.stage === 'lost' && inR(d.lost_at);
    if (won) { const m = mi.get(A.periodOf(dayOf(d.won_at))); m.won_count++; m[`won_${kind(d)}_cents`] += conv(d); }
    if (lost) {
      const m = mi.get(A.periodOf(dayOf(d.lost_at))); m.lost_count++; m[`lost_${kind(d)}_cents`] += conv(d);
      const k = lostReasonKey(d.lost_reason), r = reasons.get(k) || { reason: k, count: 0, monthly_cents: 0, one_off_cents: 0 }; r.count++; r[kind(d) + '_cents'] += conv(d); reasons.set(k, r);
    }
    if (inR(d.created_at) || won || lost) {
      const k = d.source || 'other', s = sources.get(k) || { source: k, count: 0, won_count: 0, lost_count: 0, won_monthly_cents: 0, won_one_off_cents: 0, win_rate_pct: null };
      s.count++; if (won) { s.won_count++; s[`won_${kind(d)}_cents`] += conv(d); } if (lost) s.lost_count++;
      sources.set(k, s);
    }
  }
  for (const s of sources.values()) s.win_rate_pct = s.won_count + s.lost_count ? r1((s.won_count / (s.won_count + s.lost_count)) * 100) : null;
  return { months, reasons: [...reasons.values()].sort((a, b) => b.count - a.count || (b.monthly_cents + b.one_off_cents) - (a.monthly_cents + a.one_off_cents)),
    sources: [...sources.values()].sort((a, b) => b.count - a.count || b.won_count - a.won_count), missing_fx };
}

/**
 * Filas para un total que mezcla canales. Las conversiones y ventas del canal `web` (Google Analytics) son de todo el sitio e incluyen las que
 * ya cuenta cada canal: sumarlas las contaría dos veces y falsearía el CPA y el ROAS. Si hay otros canales, del sitio solo suman las sesiones.
 */
export const forTotal = rows => (rows.some(r => r.channel !== 'web') ? rows.map(r => (r.channel === 'web' ? { ...r, conversions: null, revenue_cents: null } : r)) : rows);

/**
 * KPIs de un cliente agrupados por mes (más reciente primero). Cada fila trae sus derivados (A.kpiDerived) en su moneda;
 * el total del mes (A.kpiSum) convierte la plata a `currency` (si falta una cotización, missing_fx y ese monto no se suma).
 * Devuelve { periods: [{ period, rows, total }], total, series: [{ period, ...total }] (ascendente), channels, missing_fx, mixed }.
 * @param {any[]} snaps
 * @param {{ currency?: string, rates?: any[], base?: string, from?: string, to?: string, channel?: string }} [opts]
 */
export function kpiReport(snaps, { currency, rates = [], base = 'ARS', from = '0000-01-01', to = '9999-12-01', channel = '' } = {}) {
  let missing_fx = false;
  const order = new Map(KPI_CHANNELS.map((c, i) => [c, i]));
  const all = (snaps || []).filter(k => k.period >= from && k.period <= to);
  const channels = KPI_CHANNELS.filter(c => all.some(k => k.channel === c));
  const list = all.filter(k => !channel || k.channel === channel);
  const mixed = new Set(list.map(k => k.currency)).size > 1 || list.some(k => k.currency !== currency);
  const money = (v, k) => {
    if (v == null) return null;
    if (k.currency === currency) return Number(v);
    const c = A.convert(Number(v), k.currency, currency, { rates, date: A.periodEnd(k.period), base });
    if (c == null) { missing_fx = true; return null; } return c;
  };
  const toCur = k => ({ ...k, spend_cents: money(k.spend_cents, k), revenue_cents: money(k.revenue_cents, k), currency });
  const totalOf = rows => { const s = A.kpiSum(forTotal(rows).map(toCur)); return { ...s, ...A.kpiDerived(s), currency }; };
  const byPeriod = new Map();
  for (const k of list) { if (!byPeriod.has(k.period)) byPeriod.set(k.period, []); byPeriod.get(k.period).push(k); }
  const periods = [...byPeriod.keys()].sort().reverse().map(period => {
    const rows = byPeriod.get(period).sort((a, b) => (order.get(a.channel) ?? 99) - (order.get(b.channel) ?? 99)).map(k => ({ ...k, ...A.kpiDerived(k) }));
    return { period, rows, total: totalOf(rows) };
  });
  const series = [...periods].reverse().map(p => ({ period: p.period, ...p.total }));
  return { periods, total: totalOf(list), series, channels, missing_fx, mixed };
}

/** Entero no negativo desde un input («12.500» o «12500»). '' → null. Devuelve NaN si no es válido. */
export function parseCount(v) {
  let s = String(v ?? '').trim(); if (!s) return null;
  if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
  return /^\d+$/.test(s) ? Number(s) : NaN;
}
const COUNT_FIELDS = [['impressions', 'las impresiones'], ['clicks', 'los clics'], ['sessions', 'las sesiones'], ['leads', 'los leads'], ['conversions', 'las conversiones']];
const MONEY_FIELDS = [['spend', 'spend_cents', 'la inversión', 'La inversión no puede ser negativa.'], ['revenue', 'revenue_cents', 'las ventas atribuidas', 'Las ventas atribuidas no pueden ser negativas.']];
/**
 * Errores de un formulario de KPIs por campo: { client_id, month, channel, currency, spend, revenue, impressions, clicks, sessions, leads, conversions }
 * (solo los campos con error, en el orden en que se muestran). draft: { id?, client_id, month ('AAAA-MM'), channel, currency, spend, impressions, clicks, sessions, leads,
 * conversions, revenue, notes }. Además de formato y signo: clics ≤ impresiones y conversiones ≤ clics (si se cargaron los dos).
 */
export function kpiDraftErrors(d) {
  const e = {};
  if (!d.client_id) e.client_id = 'Elegí el cliente.';
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(String(d.month || ''))) e.month = 'Elegí el mes.';
  if (!KPI_CHANNELS.includes(d.channel)) e.channel = 'Elegí el canal.';
  if (!/^[A-Z]{3}$/.test(String(d.currency || ''))) e.currency = 'Elegí la moneda.';
  const vals = {};
  for (const [k, col, name, negMsg] of MONEY_FIELDS) {
    const raw = String(d[k] ?? '').trim();
    if (!raw) { vals[col] = null; continue; }
    const c = A.toCents(raw);
    if (c == null) e[k] = `Revisá ${name}: tiene que ser un importe (por ejemplo 1.250,50).`;
    else if (c < 0) e[k] = negMsg;
    vals[col] = c;
  }
  for (const [k, name] of COUNT_FIELDS) {
    const n = parseCount(d[k]);
    if (Number.isNaN(n)) e[k] = `Revisá ${name}: tiene que ser un número entero, sin decimales ni signo.`;
    vals[k] = n;
  }
  if (!Object.keys(e).length && ['spend_cents', 'revenue_cents', 'impressions', 'clicks', 'sessions', 'leads', 'conversions'].every(k => vals[k] == null))
    e.spend = 'Cargá al menos un dato: inversión, impresiones, clics, sesiones, leads, conversiones o ventas.';
  if (vals.clicks != null && vals.impressions != null && !Number.isNaN(vals.clicks) && !Number.isNaN(vals.impressions) && vals.clicks > vals.impressions && !e.clicks)
    e.clicks = `Hay más clics (${vals.clicks.toLocaleString('es-AR')}) que impresiones (${vals.impressions.toLocaleString('es-AR')}): revisá los dos números.`;
  if (vals.conversions != null && vals.clicks != null && !Number.isNaN(vals.conversions) && !Number.isNaN(vals.clicks) && vals.conversions > vals.clicks && !e.conversions)
    e.conversions = `Hay más conversiones (${vals.conversions.toLocaleString('es-AR')}) que clics (${vals.clicks.toLocaleString('es-AR')}): revisá los dos números.`;
  const notes = String(d.notes ?? '').trim();
  if (notes.length > 500) e.notes = 'La nota es demasiado larga (máximo 500 caracteres).';
  return e;
}
/** Formulario → fila de kpi_snapshot. Devuelve { row } o { error, field } (texto y campo del primer problema). */
export function parseKpiDraft(d) {
  const errs = kpiDraftErrors(d), field = Object.keys(errs)[0];
  if (field) return { error: errs[field], field };
  const row = { client_id: d.client_id, period: d.month + '-01', channel: d.channel, currency: d.currency };
  for (const [k, col] of MONEY_FIELDS) { const raw = String(d[k] ?? '').trim(); row[col] = raw ? A.toCents(raw) : null; }
  for (const [k] of COUNT_FIELDS) row[k] = parseCount(d[k]);
  row.notes = String(d.notes ?? '').trim() || null;
  return { row };
}

/** Conectores que escriben KPIs solos (kpi_snapshot.source). Lo que no está acá (o no tiene source) es carga manual. */
export const KPI_SOURCES = { search_console: 'Search Console', ga4: 'Google Analytics', google_ads: 'Google Ads', meta_ads: 'Meta Ads' };
/** Origen de una fila sincronizada: { source, label, synced_at } o null si se cargó a mano. */
export function kpiOrigin(k) {
  const label = k ? KPI_SOURCES[k.source] : null;
  return label ? { source: k.source, label, synced_at: k.synced_at || null } : null;
}
/** Columnas opcionales de la tabla de KPIs que tienen algún dato en esas filas (con sus derivados); las vacías se ocultan. */
export function kpiColumns(rows) {
  const has = f => (rows || []).some(r => r[f] != null);
  return { impressions: has('impressions'), clicks: has('clicks'), ctr: has('ctr_pct'), cpc: has('cpc_cents'), sessions: has('sessions'), leads: has('leads'), cpl: has('cpl_cents'),
    conversions: has('conversions'), cpa: has('cpa_cents'), revenue: has('revenue_cents'), roas: has('roas') };
}
/** Resumen del total de un mes: «$ 500 mil invertidos · 12.000 sesiones · 80 leads · 12 conversiones · ROAS 3,20×» (solo lo que tiene dato). `f`: { money, num, roas }. */
export function kpiTotalText(t, f) {
  return [t.spend_cents != null ? f.money(t.spend_cents) + ' invertidos' : '', t.sessions != null ? f.num(t.sessions) + ' sesiones' : '', t.leads != null ? f.num(t.leads) + ' leads' : '',
    t.conversions != null ? f.num(t.conversions) + ' conversiones' : '', t.roas != null ? 'ROAS ' + f.roas(t.roas) : ''].filter(Boolean).join('\u00a0· ');
}
/** CSV de KPIs: { header, rows } a partir de las filas del reporte (con sus derivados). `channelLabel`: texto del canal. */
export function kpiCsv(rows, { channelLabel = c => c } = {}) {
  const header = ['Mes', 'Canal', 'Moneda', 'Inversión', 'Impresiones', 'Clics', 'Sesiones', 'Leads', 'Conversiones', 'Ventas atribuidas', 'CTR %', 'CPC', 'CPL', 'CPA', 'ROAS', 'Nota'];
  return { header, rows: (rows || []).map(k => [k.period.slice(0, 7), channelLabel(k.channel), k.currency, csvMoney(k.spend_cents), k.impressions ?? '', k.clicks ?? '', k.sessions ?? '', k.leads ?? '',
    k.conversions ?? '', csvMoney(k.revenue_cents), csvNum(k.ctr_pct, 2), csvMoney(k.cpc_cents), csvMoney(k.cpl_cents), csvMoney(k.cpa_cents), csvNum(k.roas, 2), k.notes || '']) };
}

/** Centavos → «1234,56» (sin separador de miles: planillas). */
export const csvMoney = c => (c == null ? '' : (Math.round(Number(c)) / 100).toFixed(2).replace('.', ','));
export const csvNum = (v, d = 1) => (v == null || !Number.isFinite(Number(v)) ? '' : String(Math.round(Number(v) * 10 ** d) / 10 ** d).replace('.', ','));
export const csvHours = m => csvNum((Number(m) || 0) / 60, 2);

/** Ordena filas por una clave (null siempre al final). dir 1 asc, -1 desc. */
export function sortBy(rows, key, dir = -1) {
  return [...rows].sort((a, b) => {
    const x = a[key], y = b[key];
    if (x == null && y == null) return 0; if (x == null) return 1; if (y == null) return -1;
    return (typeof x === 'string' ? x.localeCompare(y, 'es') : x - y) * dir;
  });
}

/**
 * Pestañas que se ofrecen según permisos y módulos (en orden). Sin el módulo Horas no hay «Equipo»: todo lo que muestra
 * (horas cargadas, facturable de lo cargado, realización) sale de las horas.
 */
export function reportTabIds({ fin = false, sales = false, kpi = false, hours = true } = {}) {
  return [fin && 'revenue', fin && 'clients', fin && hours && 'team', fin && sales && 'sales', kpi && 'kpis'].filter(Boolean);
}
/** CSV de «Rentabilidad por cliente»: { header, rows }. Sin el módulo Horas no lleva la columna de sobreservicio. `statusLabel`: texto del estado del cliente. */
export function clientsCsv(rows, currency, { hours = true, statusLabel = s => s } = {}) {
  const header = ['Cliente', 'Estado', 'Desde', 'Meses activo', `Ingresos (${currency})`, 'Margen', 'Margen %', 'LTV', 'MRR promedio', ...(hours ? ['Sobreservicio (h)'] : [])];
  return { header, rows: (rows || []).map(r => [r.name, statusLabel(r.status), r.started_on || '', r.months_active, csvMoney(r.revenue_cents), csvMoney(r.margin_cents), csvNum(r.margin_pct),
    csvMoney(r.ltv_cents), csvMoney(r.avg_mrr_cents), ...(hours ? [csvHours(r.overservice_minutes)] : [])]) };
}

// ================================================================ vista (compartido con apps/web)
/** «nov 2026», «noviembre»… del período, sin puntos. `locale`: el de la agencia. */
export const fmtMonth = (period, opts, locale = cfg.LOCALE || 'es-AR') => { try { return new Intl.DateTimeFormat(locale, { timeZone: 'UTC', ...opts }).format(A.dayNum(period) * 864e5).replace(/\./g, ''); } catch (_) { return period.slice(0, 7); } };
/** Colores de las series (variables de packages/ui/src/charts.css). */
export const C = { mrr: 'var(--viz-c1)', new: 'var(--viz-c3)', exp: 'var(--viz-c1)', con: 'var(--viz-c5)', churn: 'var(--viz-c8)', rev: 'var(--viz-c1)', cost: 'var(--viz-c2)',
  margin: 'var(--viz-ink)', pct: 'var(--viz-c3)', won: 'var(--viz-c3)', lost: 'var(--viz-c8)', leads: 'var(--viz-c7)', conv: 'var(--viz-c3)', spend: 'var(--viz-c1)', roas: 'var(--viz-c2)' };
/** Pestañas de Reportes: id, texto e ícono (cuáles se ofrecen: reportTabIds). */
export const TABS = [
  { id: 'revenue', label: 'Ingresos y MRR', icon: 'trending-up' }, { id: 'clients', label: 'Clientes', icon: 'building' },
  { id: 'team', label: 'Equipo', icon: 'users' }, { id: 'sales', label: 'Comercial', icon: 'funnel' }, { id: 'kpis', label: 'KPIs de performance', icon: 'target' },
];
export const PRESETS = [{ id: '6m', label: '6 meses' }, { id: '12m', label: '12 meses' }, { id: 'ytd', label: 'Este año' }, { id: 'custom', label: 'Personalizado' }];
export const HINTS = {
  movements: 'Por cliente, contra el mes anterior: nuevo (no tenía MRR), expansión (subió), contracción (bajó sin llegar a 0) y churned (pasó a 0).',
  realization: 'Ingreso reconocido ÷ valor estándar de las horas (horas × tarifa de referencia). Menos de 100 % = se trabajó más de lo que se cobró.',
  ltv: 'Margen acumulado del cliente desde que empezó (histórico, no proyectado).',
  overservice: 'Horas cargadas por encima de las disponibles del proyecto mensual en cada mes, más las horas de tareas marcadas fuera de alcance.',
};

/** Formulario vacío de KPIs: el mes anterior y Meta. */
export function emptyDraft(clientId, currency, today) {
  return { id: null, client_id: clientId, month: A.addMonths(A.periodOf(today), -1).slice(0, 7), channel: 'meta', currency: currency || cfg.CURRENCY || 'ARS',
    spend: '', impressions: '', clicks: '', sessions: '', leads: '', conversions: '', revenue: '', notes: '' };
}
