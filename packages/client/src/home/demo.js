// home: implementación de la demo (?demo) sobre la base en memoria. Devuelve y falla igual que ./real.js.
import * as A from '../../../core/src/agency.js';
import { buildRetainers, r1, weekOf } from './model.js';
import { cfg } from '../../../ui/src/core.js';
import { clone, delay, demoDb, demoMeId, demoToday, fail, requirePerm, table } from '../demo/db.js';

/** Ventana de la utilización: el mes completo si `month` ya pasó; si no, los últimos 30 días hasta hoy. */
export function utilizationWindow(month, today) {
  return month < A.periodOf(today) ? { from: month, to: A.periodEnd(month) } : { from: A.addDays(today, -29), to: today };
}

/** Fecha de corte de las cuentas por cobrar de un mes: hoy si es el actual (o futuro); el último día del mes si ya pasó. */
export function asOfFor(month, today) { return A.periodOf(month) < A.periodOf(today) ? A.periodEnd(month) : today; }

/**
 * Saldos de las facturas a una fecha (`asOf`): facturas no anuladas ni borrador emitidas hasta `asOf`, con su total menos los cobros fechados hasta `asOf`.
 * `overdue` = vencía antes de `asOf` y seguía con saldo. Si `asOf` es hoy o después, se usa el saldo actual de la factura (`paid_cents`).
 * Devuelve [{ invoice, balance, overdue }] solo con las que tienen saldo.
 */
export function invoiceBalancesAsOf(invoices, payments, asOf, today) {
  const paid = new Map();
  for (const p of payments || []) if (p.date <= asOf) paid.set(p.invoice_id, (paid.get(p.invoice_id) || 0) + (Number(p.amount_cents) || 0));
  const out = [];
  for (const inv of invoices || []) {
    if (!['issued', 'paid', 'partial'].includes(inv.status) || !inv.issue_date || inv.issue_date > asOf) continue;
    const balance = asOf >= today ? A.balanceOf(inv) : Math.max(0, (Number(inv.total_cents) || 0) - (paid.get(inv.id) || 0));
    if (balance > 0) out.push({ invoice: inv, balance, overdue: !!inv.due_date && inv.due_date < asOf });
  }
  return out;
}

/**
 * La misma forma que agency_metrics(p_month) (docs/DATA-MODEL.md → «Forma de agency_metrics»), a partir de una base como la de la demo.
 * Montos en centavos de `currency` (moneda de reporte), minutos enteros, porcentajes 0–100 con un decimal (null si no hay base).
 * Los clientes internos (y sus proyectos) quedan fuera de ingresos, margen, MRR y churn; sus horas sí cuentan para la utilización.
 */
export function buildAgencyMetrics(data, month, { today, base = 'ARS', currency = 'USD', config = {} } = {}) {
  month = A.periodOf(month);
  const rates = data.fx_rate || [], fees = data.project_fee || [], entries = data.time_entry || [], expenses = data.expense || [];
  const allClients = data.clients || [];
  const internal = new Set(allClients.filter(c => c.is_internal).map(c => c.id));
  const clients = allClients.filter(c => !internal.has(c.id));
  const projects = (data.projects || []).filter(p => !internal.has(p.client_id));
  const ctx = { rates, base, fees, entries, expenses, today };
  let missing_fx = false;
  const conv = (cents, from, date) => { const v = A.convert(cents, from, currency, { rates, date, base }); if (v == null) { missing_fx = true; return 0; } return v; };

  // MRR del mes, del anterior y de los 12 meses que terminan en `month`
  const mrrOf = period => { const m = A.mrr(projects, period, currency, { rates, base, fees, today }); if (m.missing_fx) missing_fx = true; return m; };
  const now = mrrOf(month), prev = mrrOf(A.addMonths(month, -1));
  const mrr_series = [];
  for (let i = 11; i >= 0; i--) { const period = A.addMonths(month, -i); mrr_series.push({ period, mrr_cents: i === 0 ? now.mrr : mrrOf(period).mrr }); }
  const countedRetainers = projects.filter(p => p.kind === 'retainer' && p.status === 'active' && A.retainerRunsIn(p, month));

  // rentabilidad del mes: total y por cliente
  const total = A.profitabilityToDate(projects, month, currency, ctx);
  if (total.missing_fx) missing_fx = true;
  const byClient = [];
  for (const c of clients) {
    const mine = projects.filter(p => p.client_id === c.id);
    if (!mine.length) continue;
    const pr = A.profitabilityToDate(mine, month, currency, ctx);
    if (!pr.revenue && !pr.cost && !pr.minutes) continue;
    byClient.push({ client_id: c.id, name: c.name, revenue_cents: pr.revenue, cost_cents: pr.cost, margin_cents: pr.margin, margin_pct: r1(pr.margin_pct), minutes: pr.minutes,
      revenue_to_date_cents: pr.revenue_to_date, margin_to_date_cents: pr.margin_to_date, margin_to_date_pct: r1(pr.margin_to_date_pct) });
  }
  byClient.sort((a, b) => b.revenue_cents - a.revenue_cents || a.name.localeCompare(b.name));

  // cobranzas: saldo a la fecha de corte `as_of` (hoy en el mes actual; fin de mes en un mes pasado); cobros con fecha en el mes
  const as_of = asOfFor(month, today);
  let receivable = 0, overdue = 0, collected = 0;
  for (const b of invoiceBalancesAsOf((data.invoice || []).filter(i => !internal.has(i.client_id)), data.payment, as_of, today)) {
    const v = conv(b.balance, b.invoice.currency, as_of);
    receivable += v;
    if (b.overdue) overdue += v;
  }
  const end = A.periodEnd(month);
  const invoiceById = new Map((data.invoice || []).map(i => [i.id, i]));
  for (const p of data.payment || []) {
    if (p.date < month || p.date > end || internal.has(invoiceById.get(p.invoice_id)?.client_id)) continue;
    collected += conv(Number(p.amount_cents) || 0, p.currency, p.date);
  }

  // equipo (incluye las horas internas)
  const win = utilizationWindow(month, today);
  const members = data.members || [];
  const u = A.utilization(members, entries, win.from, win.to);
  const nameOf = new Map(members.map(m => [m.id, m.name]));
  const team = u.rows.filter(r => r.capacity || r.logged).map(r => ({ member_id: r.member_id, name: nameOf.get(r.member_id) || '', capacity: r.capacity, logged: r.logged,
    billable: r.billable, utilization_pct: r1(r.utilization_pct), billable_pct: r1(r.billable_pct) }))
    .sort((a, b) => (b.utilization_pct ?? 0) - (a.utilization_pct ?? 0) || a.name.localeCompare(b.name));

  const ch = A.churn(clients, month);
  return {
    month, currency, missing_fx, missing_rates: total.missing_rates, as_of,
    mrr_cents: now.mrr, mrr_prev_cents: prev.mrr, active_retainers: now.count, active_clients: clients.filter(c => c.status === 'active').length,   // como agency_metrics: clientes con estado «activo»
    revenue_cents: total.revenue, cost_cents: total.cost, margin_cents: total.margin, margin_pct: r1(total.margin_pct),
    in_progress: total.in_progress, elapsed_pct: r1(total.elapsed_pct), revenue_to_date_cents: total.revenue_to_date, margin_to_date_cents: total.margin_to_date,
    margin_to_date_pct: r1(total.margin_to_date_pct),
    receivable_cents: receivable, overdue_cents: overdue, collected_cents: collected,
    utilization_pct: u.total.capacity ? r1(u.total.utilization_pct) : null, billable_pct: u.total.capacity ? r1(u.total.billable_pct) : null,
    churn_pct: ch.at_start ? r1(ch.churn_pct) : null,
    mrr_series, clients: byClient, retainers: buildRetainers({ ...data, projects }, month, { today, config }), team,
  };
}

export const demoApi = {
  async metrics(month) {
    await delay(); requirePerm('finanzas:view', 'No tenés permiso para ver las métricas de la agencia.');
    const s = demoDb.settings;
    return clone(buildAgencyMetrics(demoDb, month, { today: demoToday(), base: s.currency, currency: cfg.REPORT_CURRENCY || s.report_currency, config: s.alert_config }));
  },
  async retainers(month, { meId, all }) {
    await delay(); requirePerm('proyectos:view', 'No tenés permiso para ver los proyectos.');
    return clone(buildRetainers(demoDb, month, { today: demoToday(), config: demoDb.settings.alert_config }).filter(r => all || A.isProjectOwner(r, meId)));
  },
  async myDay(meId, today) {
    await delay(160);
    const { from, to } = weekOf(today);
    const projects = new Map(demoDb.projects.map(p => [p.id, p])), clients = new Map(demoDb.clients.map(c => [c.id, c]));
    const tasks = demoDb.task.filter(t => t.assigned_to === meId && t.status !== 'done' && t.end_date && t.end_date <= to)
      .map(t => ({ ...t, project_name: projects.get(t.project_id)?.name || '', client_name: clients.get(t.client_id ?? projects.get(t.project_id)?.client_id)?.name || '' }));
    const entries = demoDb.time_entry.filter(e => e.member_id === meId && e.date >= from && e.date <= to);
    return clone({ tasks, entries, capacity: Number(demoDb.members.find(m => m.id === meId)?.weekly_capacity_minutes) || 0 });
  },
  async setupCounts(meId, sample) {
    await delay(60);
    const internal = new Set(demoDb.clients.filter(c => c.is_internal).map(c => c.id)), real = t => x => !sample?.has(t, x.id);
    return { clients: demoDb.clients.filter(c => !c.is_internal).filter(real('client')).length, projects: demoDb.projects.filter(p => !internal.has(p.client_id)).filter(real('project')).length,
      members: demoDb.members.filter(m => m.active !== false && m.kind !== 'ai').length, entries: demoDb.time_entry.filter(e => e.member_id === meId).filter(real('time_entry')).length,
      invoices: demoDb.invoice.filter(real('invoice')).length };
  },
  async deliverables(month) {
    await delay(60);
    try { return clone({ deliverables: table('project_deliverable').list(), logs: table('deliverable_log').list(l => l.period === month) }); }
    catch (_) { return { deliverables: [], logs: [] }; }
  },
  async prefs(meId) { await delay(40); return clone((demoDb.member_ui_pref ||= {})[meId] || {}); },
  async setPref(key, value) {
    await delay(60);
    if (!/^[a-z][a-z0-9_.-]{0,63}$/.test(key)) fail('La preferencia no es válida.', '22023');
    const all = (demoDb.member_ui_pref ||= {}), mine = (all[demoMeId()] ||= {});
    if (value == null) delete mine[key]; else mine[key] = clone(value);
    return clone(mine);
  },
  async overdueInvoices(today) {
    await delay(); requirePerm('facturacion:view', 'No tenés permiso para ver las facturas.');
    const clients = new Map(demoDb.clients.map(c => [c.id, c]));
    return clone(demoDb.invoice.filter(i => i.status === 'issued' && i.due_date && i.due_date < today)
      .sort((a, b) => a.due_date.localeCompare(b.due_date)).map(i => ({ ...i, client_name: clients.get(i.client_id)?.name || '' })));
  },
};
