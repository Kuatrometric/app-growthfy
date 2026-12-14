// home: implementación real (Supabase: tablas, RPC y Edge Functions). Misma interfaz que ./demo.js (lo vigila tests/client-contract.test.mjs).
import * as A from '../../../core/src/agency.js';
import { alertConfig, buildRetainers, weekOf } from './model.js';
import { app, check, db, tid } from '../../../ui/src/core.js';
import { table } from '../demo/db.js';
import { usage } from '../queries.js';

export const realApi = {
  async metrics(month) { return check(await db.rpc('agency_metrics', { p_month: month })); },
  /**
   * Sin finanzas:view no hay agency_metrics: los retainers se arman con project_usage (horas agregadas de todo el equipo, paginadas)
   * desde el mes anterior (para el rollover) + A.usageToEntries + la misma buildRetainers que usa la demo.
   */
  async retainers(month, { meId, all }) {
    let q = db.from('project').select('id, name, kind, status, client_id, owner_id, co_owner_id, currency, hours_budget_minutes, rollover, rollover_cap_minutes, start_on, end_on, archived_at, client:client_id(name, is_internal, archived_at)')
      .eq('tenant_id', tid()).eq('kind', 'retainer').eq('status', 'active').is('archived_at', null);
    if (!all) q = q.or(`owner_id.eq.${meId},co_owner_id.eq.${meId}`);   // responsable principal o segundo
    const projects = (check(await q) || []).filter(p => !p.client?.is_internal && !p.client?.archived_at && A.retainerRunsIn(p, month));
    if (!projects.length) return [];
    const ids = projects.map(p => p.id);
    const [entries, fees] = await Promise.all([
      usage(A.addMonths(month, -1), A.periodEnd(month), ids),
      // el fee no se muestra acá (sin finanzas:view) y sin proyectos:fees ni se puede leer: project.fee_cents no se pide (20261218000100_no_money)
      app().has('proyectos:fees') ? db.from('project_fee').select('project_id, effective_on, fee_cents').eq('tenant_id', tid()).in('project_id', ids) : { data: [], error: null },
    ]);
    const clients = projects.map(p => ({ id: p.client_id, name: p.client?.name || '', is_internal: false }));
    return buildRetainers({ projects, clients, project_fee: check(fees) || [], time_entry: entries }, month, { today: app().today, config: alertConfig() });
  },
  async myDay(meId, today) {
    const { from, to } = weekOf(today);
    const [tasks, entries, mem] = await Promise.all([
      db.from('task').select('id, title, status, priority, end_date, project_id, client_id, project:project_id(name), client:client_id(name)')
        .eq('tenant_id', tid()).eq('assigned_to', meId).neq('status', 'done').lte('end_date', to).order('end_date').limit(60),
      db.from('time_entry').select('minutes, billable, date').eq('tenant_id', tid()).eq('member_id', meId).gte('date', from).lte('date', to),
      db.from('member_public').select('weekly_capacity_minutes').eq('id', meId).maybeSingle(),
    ]);
    return { tasks: (check(tasks) || []).map(t => ({ ...t, project_name: t.project?.name || '', client_name: t.client?.name || '' })),
      entries: check(entries) || [], capacity: Number(check(mem)?.weekly_capacity_minutes) || 0 };
  },
  /** Cuántas cosas hay cargadas, solo conteos (sin traer filas). Lo que la persona no puede ver no se cuenta: setupSteps no le muestra ese paso. */
  async setupCounts(meId, sample) {
    const n = async (q) => { const { count, error } = await q; if (error) throw error; return count || 0; };
    const t = tid(), head = { count: 'exact', head: true };
    // los datos de ejemplo no cuentan como hechos (si no, cargarlos completaría la guía)
    const real = (q, table) => { const ids = sample?.ids(table) || []; return ids.length ? q.not('id', 'in', '(' + ids.join(',') + ')') : q; };
    const [clients, projects, members, entries, invoices] = await Promise.all([
      n(real(db.from('client').select('id', head).eq('tenant_id', t).eq('is_internal', false), 'client')),
      n(real(db.from('project').select('id, client!inner(is_internal)', head).eq('tenant_id', t).eq('client.is_internal', false), 'project')),
      n(db.from('member_public').select('id', head).eq('tenant_id', t).eq('active', true).eq('kind', 'human')),
      n(real(db.from('time_entry').select('id', head).eq('tenant_id', t).eq('member_id', meId), 'time_entry')),
      n(real(db.from('invoice').select('id', head).eq('tenant_id', t), 'invoice')),
    ]);
    return { clients, projects, members, entries, invoices };
  },
  /** Entregables pactados y lo entregado (sin Horas, la medida de los proyectos). Si la migración no está o no hay permiso, listas vacías. */
  async deliverables(month) {
    try {
      const [deliverables, logs] = await Promise.all([
        db.from('project_deliverable').select('id, project_id, name, quantity, position').eq('tenant_id', tid()),
        db.from('deliverable_log').select('id, deliverable_id, period, done').eq('tenant_id', tid()).eq('period', month),
      ]);
      return { deliverables: check(deliverables) || [], logs: check(logs) || [] };
    } catch (_) { return { deliverables: [], logs: [] }; }
  },
  /** Preferencias de interfaz de la persona (member_ui_pref, solo la propia fila). */
  async prefs(meId) { return check(await db.from('member_ui_pref').select('prefs').eq('member_id', meId).maybeSingle())?.prefs || {}; },
  async setPref(key, value) { return check(await db.rpc('set_ui_pref', { p_key: key, p_value: value })); },
  async overdueInvoices(today) {
    const list = check(await db.from('invoice').select('id, number, client_id, status, due_date, issue_date, currency, total_cents, paid_cents, client:client_id(name)')
      .eq('tenant_id', tid()).eq('status', 'issued').lt('due_date', today).order('due_date').limit(50)) || [];
    return list.map(i => ({ ...i, client_name: i.client?.name || '' }));
  },
};
