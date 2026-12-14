// reports: implementación de la demo (?demo) sobre la base en memoria. Devuelve y falla igual que ./real.js.
import * as A from '../../../core/src/agency.js';
import { KPI_CHANNELS, dupMsg, r1, reportCurrency } from './model.js';
import { clone, delay, demoDb, demoToday, fail, requirePerm, table } from '../demo/db.js';

/**
 * La misma forma que agency_reports(p_from, p_to) (docs/DATA-MODEL.md → «Reportes»), a partir de una base como la de la demo.
 * Montos en centavos de `currency` (moneda de reporte), minutos enteros, porcentajes 0–100 con un decimal (null si no hay base). Sin clientes internos.
 *
 *  * months: por mes, ingreso/costo/margen (profitability), MRR y sus movimientos (mrr, mrrMovements), churn, horas en proyectos de clientes
 *    y realización (ingreso ÷ valor estándar de esas horas). Σ movimientos = MRR(m) − MRR(m−1) exacto: los dos lados convierten cada mes
 *    con la cotización del cierre de ese mes, así que la variación del tipo de cambio de un retainer en ARS aparece como expansión/contracción.
 *  * clients: ingreso, margen y sobreservicio del rango; LTV = Σ margen desde started_on hasta hoy; months_active = meses desde started_on hasta
 *    churned_on (u hoy); avg_mrr = Σ MRR de esos meses ÷ months_active.
 *  * members: horas de todo (incluidas las internas), costo, valor estándar de las horas facturables y `realized_cents` (campo extra, pedido en
 *    el reporte para el contrato): el ingreso de cada proyecto y mes repartido entre quienes cargaron horas facturables según su valor estándar
 *    (realización por persona = realized ÷ billable_value).
 *    El mes en curso trae además `in_progress`, `revenue_to_date_cents`, `margin_to_date_cents` y `margin_to_date_pct` (A.profitabilityToDate: el fee fijo se
 *    prorratea por la fracción de mes transcurrida). En un mes cerrado valen lo mismo que revenue/margin.
 *  * pipeline: pipelineStats con ganados/perdidos cerrados dentro del rango (los archivados cuentan). Mensual y puntual SEPARADOS:
 *    open_/weighted_/won_ × monthly_cents|one_off_cents.
 */
export function buildAgencyReports(data, from, to, { today, base = 'ARS', currency = 'USD' } = {}) {
  from = A.periodOf(from); to = A.periodOf(to); if (from > to) [from, to] = [to, from];
  const periods = A.periodsBetween(from, to), inRange = new Set(periods), nowPeriod = A.periodOf(today);
  const rates = data.fx_rate || [], fees = data.project_fee || [], entries = data.time_entry || [], expenses = data.expense || [];
  const allClients = data.clients || [], internal = new Set(allClients.filter(c => c.is_internal).map(c => c.id));
  const clients = allClients.filter(c => !internal.has(c.id));
  const projects = (data.projects || []).filter(p => !internal.has(p.client_id));
  const projectIds = new Set(projects.map(p => p.id));
  const clientEntries = entries.filter(e => projectIds.has(e.project_id));
  const entriesOf = new Map(); for (const e of clientEntries) { if (!entriesOf.has(e.project_id)) entriesOf.set(e.project_id, []); entriesOf.get(e.project_id).push(e); }
  const ctx = { rates, base, fees, entries: clientEntries, expenses, today };
  const mctx = { rates, base, fees, today };
  let missing_fx = false;
  const flag = r => { if (r?.missing_fx) missing_fx = true; return r; };
  const conv = (cents, cur, date) => { const v = A.convert(cents, cur || base, currency, { rates, date, base }); if (v == null) { missing_fx = true; return 0; } return v; };
  const standardOf = e => conv(Math.round(e.minutes * (Number(e.bill_rate_cents) || 0) / 60), e.rate_currency, e.date);

  // ---- por mes
  const months = periods.map(period => {
    const pr = flag(A.profitabilityToDate(projects, period, currency, ctx));
    const now = flag(A.mrr(projects, period, currency, mctx)); flag(A.mrr(projects, A.addMonths(period, -1), currency, mctx));
    const mv = A.mrrMovements(projects, period, currency, mctx);
    const ch = A.churn(clients, period);
    const mine = clientEntries.filter(e => A.periodOf(e.date) === period);
    for (const cur of new Set(mine.map(e => e.rate_currency || base))) if (A.convert(100, cur, currency, { rates, date: A.periodEnd(period), base }) == null) missing_fx = true;
    return {
      period, missing_rates: pr.missing_rates, revenue_cents: pr.revenue, cost_cents: pr.cost, margin_cents: pr.margin, margin_pct: r1(pr.margin_pct),
      in_progress: !!pr.in_progress, revenue_to_date_cents: pr.revenue_to_date, margin_to_date_cents: pr.margin_to_date, margin_to_date_pct: r1(pr.margin_to_date_pct),
      mrr_cents: now.mrr, mrr_new_cents: mv.new, mrr_expansion_cents: mv.expansion, mrr_contraction_cents: mv.contraction, mrr_churned_cents: mv.churned,
      clients_start: ch.at_start, clients_lost: ch.lost, churn_pct: ch.at_start ? r1(ch.churn_pct) : null,
      logged_minutes: A.sum(mine, e => e.minutes), billable_minutes: A.sum(mine.filter(e => e.billable !== false), e => e.minutes),
      realization_pct: r1(A.realization(pr.revenue, mine, currency, { rates, base })),
    };
  });

  // ---- por cliente
  const oosTasks = new Set((data.task || []).filter(t => t.out_of_scope).map(t => t.id));
  const clientRows = [];
  for (const c of clients) {
    const mine = projects.filter(p => p.client_id === c.id);
    const start = c.started_on ? A.periodOf(c.started_on) : null;
    if (start && start > to) continue;                              // todavía no era cliente
    if (c.churned_on && c.churned_on < from) continue;              // se fue antes del rango
    if (!start && !mine.length) continue;
    const endLife = A.periodOf(c.churned_on && c.churned_on < today ? c.churned_on : today);
    const life = start && start <= endLife ? A.periodsBetween(start, endLife) : [];
    const pr = flag(A.profitability(mine, periods, currency, ctx));
    const live = inRange.has(nowPeriod) ? A.profitabilityToDate(mine, nowPeriod, currency, ctx) : null;
    const deferred = live ? live.revenue - live.revenue_to_date : 0;
    const ltv = life.length ? flag(A.profitability(mine, life, currency, ctx)).margin : 0;
    const mrrSum = A.sum(life, p => A.mrrByClient(mine, p, currency, mctx).get(c.id) || 0);
    let over = 0;
    for (const p of mine.filter(x => x.kind === 'retainer')) for (const per of periods) {
      if (per > nowPeriod || !A.retainerRunsIn(p, per)) continue;
      over += A.overservice(p, per, entriesOf.get(p.id) || [], { today, fees });
    }
    const ids = new Set(mine.map(p => p.id));
    over += A.sum(clientEntries.filter(e => ids.has(e.project_id) && e.task_id && oosTasks.has(e.task_id) && inRange.has(A.periodOf(e.date))), e => e.minutes);
    clientRows.push({ client_id: c.id, name: c.name, status: c.status, started_on: c.started_on || null, months_active: life.length,
      revenue_cents: pr.revenue, margin_cents: pr.margin, margin_pct: r1(pr.margin_pct), ltv_cents: ltv,
      revenue_to_date_cents: pr.revenue - deferred, margin_to_date_cents: pr.margin - deferred,
      avg_mrr_cents: life.length ? Math.round(mrrSum / life.length) : 0, overservice_minutes: over });
  }
  clientRows.sort((a, b) => b.revenue_cents - a.revenue_cents || a.name.localeCompare(b.name, 'es'));

  // ---- por persona (todas las horas, también las internas)
  const rangeEntries = entries.filter(e => inRange.has(A.periodOf(e.date)));
  const realized = new Map();
  const byProjMonth = new Map();
  for (const e of rangeEntries) {
    if (!projectIds.has(e.project_id) || e.billable === false) continue;   // misma base que billable_value_cents
    const k = e.project_id + '|' + A.periodOf(e.date);
    if (!byProjMonth.has(k)) byProjMonth.set(k, new Map());
    const g = byProjMonth.get(k); g.set(e.member_id, (g.get(e.member_id) || 0) + standardOf(e));
  }
  const projById = new Map(projects.map(p => [p.id, p]));
  for (const [k, g] of byProjMonth) {
    const [pid, per] = k.split('|'), p = projById.get(pid), S = A.sum([...g.values()]);
    if (!S) continue;
    const rev = A.revenueFor(p, per, entriesOf.get(pid) || [], fees, today); if (!rev) continue;
    const R = conv(rev, p.currency, A.periodEnd(per));
    for (const [mid, s] of g) realized.set(mid, (realized.get(mid) || 0) + (R * s) / S);
  }
  const members = (data.members || []).map(m => {
    const mine = rangeEntries.filter(e => e.member_id === m.id); if (!mine.length) return null;
    const bill = mine.filter(e => e.billable !== false);
    return { member_id: m.id, name: m.name, logged_minutes: A.sum(mine, e => e.minutes), billable_minutes: A.sum(bill, e => e.minutes),
      cost_cents: A.sum(mine, e => conv(A.entryCost(e), e.rate_currency, e.date)), billable_value_cents: A.sum(bill, standardOf),
      realized_cents: Math.round(realized.get(m.id) || 0) };
  }).filter(Boolean).sort((a, b) => b.logged_minutes - a.logged_minutes || a.name.localeCompare(b.name, 'es'));

  // ---- comercial
  const ps = A.pipelineStats(data.deal || [], currency, { rates, base, from, to: A.periodEnd(to), today });
  if (ps.missing_fx) missing_fx = true;
  const pipeline = { open_count: ps.open_count, open_monthly_cents: ps.open_monthly_cents, open_one_off_cents: ps.open_one_off_cents,
    weighted_monthly_cents: ps.weighted_monthly_cents, weighted_one_off_cents: ps.weighted_one_off_cents, won_count: ps.won_count,
    won_monthly_cents: ps.won_monthly_cents, won_one_off_cents: ps.won_one_off_cents, lost_count: ps.lost_count, win_rate_pct: r1(ps.win_rate_pct),
    avg_days_to_close: ps.avg_days_to_close };

  return { currency, missing_fx, months, clients: clientRows, members, pipeline };
}

/** Las mismas reglas que la base para una fila ya armada (la demo las aplica antes de guardar). null = válida. */
export function kpiRowError(r) {
  if (!r || !r.client_id || !/^\d{4}-\d{2}-01$/.test(String(r.period || ''))) return 'Elegí el cliente y el mes.';
  if (!KPI_CHANNELS.includes(r.channel)) return 'Canal desconocido.';
  for (const k of ['spend_cents', 'revenue_cents', 'impressions', 'clicks', 'sessions', 'leads', 'conversions'])
    if (r[k] != null && (!Number.isInteger(r[k]) || r[k] < 0)) return 'Los valores tienen que ser números enteros no negativos.';
  return null;
}

export const demoApi = {
  async reports(from, to) {
    await delay(); requirePerm('finanzas:view', 'No tenés permiso para ver los reportes financieros.');
    const s = demoDb.settings;
    return clone(buildAgencyReports(demoDb, from, to, { today: demoToday(), base: s.currency, currency: reportCurrency() }));
  },
  async deals() { await delay(120); requirePerm('crm:view', 'No tenés permiso para ver las oportunidades.'); return table('deal').list(); },
  async rates() { await delay(60); return table('fx_rate').list(); },
  async kpiClients() {
    await delay(120); requirePerm('clientes:view', 'No tenés permiso para ver los clientes.');
    return table('client').list(c => !c.is_internal && !c.archived_at).sort((a, b) => a.name.localeCompare(b.name, 'es'));
  },
  async kpis(clientId) {
    await delay(); requirePerm('reportes:view', 'No tenés permiso para ver los KPIs.');
    return table('kpi_snapshot').list(k => k.client_id === clientId).sort((a, b) => b.period.localeCompare(a.period));
  },
  async saveKpi(row) {
    await delay(); requirePerm('clientes:manage', 'No tenés permiso para cargar KPIs.');
    const err = kpiRowError(row); if (err) fail(err);
    const cl = table('client').get(row.client_id); if (!cl || cl.is_internal) fail('No existe o no tenés acceso.', 'P0002');
    const { id, ...rest } = row, t = table('kpi_snapshot');
    const same = t.find(k => k.client_id === rest.client_id && k.period === rest.period && k.channel === rest.channel);
    const manual = { ...rest, source: 'manual', synced_at: null };   // como el trigger de la base: lo que guarda una persona es manual y la sincronización ya no lo toca
    if (id) { if (same && same.id !== id) fail(dupMsg, '23505'); return t.update(id, manual); }
    return same ? t.update(same.id, manual) : t.insert(rest);   // upsert por (client_id, period, channel)
  },
  async deleteKpi(id) { await delay(); requirePerm('clientes:manage', 'No tenés permiso para borrar KPIs.'); table('kpi_snapshot').remove(id); },
};
