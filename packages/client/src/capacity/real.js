// capacity: implementación real (Supabase: tablas, RPC y Edge Functions). Misma interfaz que ./demo.js (lo vigila tests/client-contract.test.mjs).
import { P, akey } from './model.js';
import { app, check, db } from '../../../ui/src/core.js';

const COLS = 'id, member_id, project_id, week_start, minutes, note';

// ================================================================ datos
export const realApi = {
  async refs(tid) {
    const [members, clients, projects] = await Promise.all([
      db.from(app().memberTable).select('id, name, title, weekly_capacity_minutes, active, auth_user_id').eq('tenant_id', tid).eq('kind', 'human').order('name').then(check),   // sin los agentes de IA
      db.from('client').select('id, name, is_internal').eq('tenant_id', tid).order('name').then(check),
      db.from('project').select('id, client_id, name, kind, status, archived_at, hours_budget_minutes, start_on, end_on').eq('tenant_id', tid).order('name').then(check),
    ]);
    return { members, clients, projects };
  },
  async allocations(tid, from, to) {
    return check(await db.from('allocation').select(COLS).eq('tenant_id', tid).gte('week_start', from).lte('week_start', to).limit(10000));
  },
  /** Horas reales: solo columnas explícitas (las de tarifa no se pueden leer). La RLS deja ver todas con horas:view_all o las propias. */
  async entries(tid, from, to) {
    if (!app().has(P.H_ALL) && !app().has(P.H_OWN)) return null;
    return check(await db.from('time_entry').select('member_id, project_id, date, minutes').eq('tenant_id', tid).gte('date', from).lte('date', to).limit(20000));
  },
  async apply(ops) {
    const tid = app().tenant.id, up = ops.filter(o => o.minutes > 0), del = ops.filter(o => !(o.minutes > 0));
    let saved = [];
    if (up.length) saved = check(await db.from('allocation').upsert(up.map(o => ({ tenant_id: tid, member_id: o.member_id, project_id: o.project_id, week_start: o.week_start, minutes: o.minutes })),
      { onConflict: 'member_id,project_id,week_start' }).select(COLS));
    for (const o of del) check(await db.from('allocation').delete().eq('tenant_id', tid).eq('member_id', o.member_id).eq('project_id', o.project_id).eq('week_start', o.week_start).select('id'));
    return { saved, deleted: del.map(o => akey(o.member_id, o.project_id, o.week_start)) };
  },
};
