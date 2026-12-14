// projects: implementación real (Supabase: tablas, RPC y Edge Functions). Misma interfaz que ./demo.js (lo vigila tests/client-contract.test.mjs).
import * as A from '../../../core/src/agency.js';
import { FEES, PROJECT_COLS, withMoney } from './model.js';
import { agencyProfitability, fetchAll, usage } from '../queries.js';
import { app, check, db, tid } from '../../../ui/src/core.js';

// ================================================================ API real (Supabase)
export const realApi = {
  async list(today) {
    const t = tid(), prev = A.addMonths(A.periodOf(today), -1);
    const money = app().has(FEES);
    const [projects, clients, members, fees, recent, amounts] = await Promise.all([
      db.from('project').select(PROJECT_COLS).eq('tenant_id', t).order('name').then(check),
      db.from('client').select('id, name, currency, is_internal, status, archived_at').eq('tenant_id', t).order('name').then(check),
      db.from(app().memberTable).select('id, name, active').eq('tenant_id', t).eq('kind', 'human').order('name').then(check),   // sin los agentes de IA
      money ? fetchAll(() => db.from('project_fee').select('id, project_id, effective_on, fee_cents, reason').eq('tenant_id', t).order('effective_on').order('id')) : [],
      usage(prev, A.periodEnd(A.periodOf(today))),
      money ? db.rpc('project_money').then(check) : null,
    ]);
    // puntuales: también las horas anteriores al mes pasado (el presupuesto es de todo el proyecto)
    const oneOff = projects.filter(p => p.kind === 'one_off' && !p.archived_at && A.periodOf(p.start_on) < prev);
    const first = oneOff.map(p => A.periodOf(p.start_on)).sort()[0];
    const older = oneOff.length ? await usage(first, A.addDays(prev, -1), oneOff.map(p => p.id)) : [];
    return { projects: withMoney(projects, amounts), clients, members, fees, entries: [...recent, ...older] };
  },
  async count() {
    const { count, error } = await db.from('project').select('id, client!inner(is_internal)', { count: 'exact', head: true })
      .eq('tenant_id', tid()).eq('status', 'active').is('archived_at', null).eq('client.is_internal', false);
    if (error) throw error; return count;
  },
  async create(row) { return this._money(check(await db.from('project').insert({ ...row, tenant_id: tid() }).select(PROJECT_COLS).single())); },   // el trigger crea el primer project_fee
  async update(id, patch) { return this._money(check(await db.from('project').update(patch).eq('tenant_id', tid()).eq('id', id).select(PROJECT_COLS).single())); },
  /** El proyecto recién guardado con sus montos (si se pueden ver). */
  async _money(p) { return withMoney([p], app().has(FEES) ? check(await db.rpc('project_money', { p_ids: [p.id] })) : null)[0]; },
  async setArchived(id, archived) { return this.update(id, { archived_at: archived ? new Date().toISOString() : null }); },
  async remove(id) { check(await db.from('project').delete().eq('tenant_id', tid()).eq('id', id).select('id').single()); },   // horas, gastos o facturas lo frenan (23503)
  async applyAdjustment(id, effective_on, fee_cents, reason) {
    check(await db.rpc('apply_fee_adjustment', { p_project_id: id, p_effective_on: effective_on, p_fee_cents: fee_cents, p_reason: reason }));
  },
  /** Corrige un monto mal cargado (no es un ajuste): public.correct_project_fee. Con `dry` solo devuelve qué cambiaría. */
  async correctFee(id, fee_cents, fee_id = null, note = '', dry = false) {
    return check(await db.rpc('correct_project_fee', { p_project_id: id, p_fee_cents: fee_cents, p_fee_id: fee_id, p_note: note || null, p_dry_run: dry }));
  },
  async corrections(id) {
    if (!app().has(FEES)) return [];
    const q = cols => db.from('project_fee_correction').select('id, fee_id, field, effective_on, old_cents, new_cents, note, member_id, created_at' + cols)
      .eq('tenant_id', tid()).eq('project_id', id).order('created_at', { ascending: false }).limit(50);
    const r = await q(', old_currency, new_currency');   // sin la migración 20261222000200, sin la moneda de cada valor
    return check(r.error ? await q('') : r);
  },
  async fees(id) { if (!app().has(FEES)) return []; return check(await db.from('project_fee').select('*').eq('tenant_id', tid()).eq('project_id', id).order('effective_on', { ascending: false })); },
  async periods(p, periods) {
    if (!periods.length) return [];
    const rows = check(await db.rpc('retainer_periods', { p_project_id: p.id, p_from: periods[periods.length - 1], p_to: periods[0] })) || [];
    return rows.map(r => (typeof r === 'string' ? JSON.parse(r) : r)).map(r => ({ period: String(r.period).slice(0, 10), fee_cents: r.fee_cents == null ? null : Number(r.fee_cents),
      included: Number(r.included ?? 0), rollover_in: Number(r.rollover_in ?? 0), used: Number(r.used ?? 0), invoice_id: r.invoice_id ?? null }))
      .sort((a, b) => b.period.localeCompare(a.period));
  },
  /** Entregables pactados y lo entregado por mes. Sin la migración 20261125 (o sin permiso) la lista sigue andando sin entregables. */
  async deliverables() {
    try {
      const t = tid();
      const [deliverables, logs] = await Promise.all([
        fetchAll(() => db.from('project_deliverable').select('id, project_id, name, quantity, position').eq('tenant_id', t).order('position').order('id')),
        fetchAll(() => db.from('deliverable_log').select('id, deliverable_id, period, done').eq('tenant_id', t).order('period').order('id')),
      ]);
      return { deliverables, logs };
    } catch (_) { return { deliverables: [], logs: [] }; }
  },
  async saveDeliverable({ id, ...row }) {
    return id ? check(await db.from('project_deliverable').update(row).eq('tenant_id', tid()).eq('id', id).select().single())
      : check(await db.from('project_deliverable').insert({ ...row, tenant_id: tid() }).select().single());
  },
  async removeDeliverable(id) { check(await db.from('project_deliverable').delete().eq('tenant_id', tid()).eq('id', id).select('id').single()); },   // lo entregado se borra en cascada
  async setDone(id, period, done) { return check(await db.rpc('set_deliverable_done', { p_deliverable_id: id, p_period: period, p_done: done })); },
  async monthEntries(id, period) { return usage(period, A.periodEnd(period), [id]); },
  async openTasks(id) {
    return check(await db.from('task').select('id, title, status, priority, end_date, assigned_to').eq('tenant_id', tid()).eq('project_id', id).neq('status', 'done').order('end_date').limit(100));
  },
  async finance(p, from) {
    return agencyProfitability(from, app().today, { projectId: p.id });
  },
};
