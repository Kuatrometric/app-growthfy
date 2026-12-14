// time: implementación real (Supabase: tablas, RPC y Edge Functions). Misma interfaz que ./demo.js (lo vigila tests/client-contract.test.mjs).
import { app, check, db, functionError } from '../../../ui/src/core.js';
import { fail } from '../demo/db.js';

const COLS = 'id, member_id, project_id, task_id, date, minutes, billable, note, invoice_id, created_at';

export const realApi = {
  async refs(tid) {
    const [members, clients, projects, tasks] = await Promise.all([
      db.from(app().memberTable).select('id, name, title, weekly_capacity_minutes, active, auth_user_id').eq('tenant_id', tid).eq('kind', 'human').order('name').then(check),   // sin los agentes de IA
      db.from('client').select('id, name, is_internal, archived_at').eq('tenant_id', tid).order('name').then(check),
      db.from('project').select('id, client_id, name, kind, status, archived_at').eq('tenant_id', tid).order('name').then(check),
      db.from('task').select('id, project_id, title, status, assigned_to').eq('tenant_id', tid).not('project_id', 'is', null).order('title').then(check),
    ]);
    return { members, clients, projects, tasks };
  },
  async entries(tid, { from, to, member_id }) {
    let q = db.from('time_entry').select(COLS).eq('tenant_id', tid).gte('date', from).lte('date', to);
    if (member_id) q = q.eq('member_id', member_id);
    return check(await q.order('date', { ascending: false }).order('created_at', { ascending: false }).limit(10000));
  },
  // Los snapshots de costo y tarifa los pone el trigger: no se mandan.
  async create(row) {
    const { member_id, project_id, task_id, date, minutes, billable, note } = row;
    return check(await db.from('time_entry').insert({ tenant_id: app().tenant.id, member_id, project_id, task_id: task_id || null, date, minutes, billable, note: note || null }).select(COLS).single());
  },
  async update(id, patch) {
    const { project_id, task_id, date, minutes, billable, note } = patch;
    const rows = check(await db.from('time_entry').update({ project_id, task_id: task_id || null, date, minutes, billable, note: note || null }).eq('id', id).select(COLS));
    if (!rows?.length) fail('No existe o no tenés acceso.', 'P0002');
    return rows[0];
  },
  async remove(id) {
    const rows = check(await db.from('time_entry').delete().eq('id', id).select('id'));
    if (!rows?.length) fail('No existe o no tenés acceso.', 'P0002');
  },
  // ---- semanas
  async sheets(tid, { from, to, member_id, status, id } = {}) {
    let q = db.from('timesheet').select('*').eq('tenant_id', tid);
    if (id) q = q.eq('id', id);
    if (from) q = q.gte('week_start', from);
    if (to) q = q.lte('week_start', to);
    if (member_id) q = q.eq('member_id', member_id);
    if (status) q = q.eq('status', status);
    return check(await q.order('week_start').limit(2000));
  },
  async submitWeek(week) { return check(await db.rpc('submit_timesheet', { p_week: week })); },
  async reopenWeek(week, member_id) { check(await db.rpc('reopen_timesheet', { p_week: week, p_member_id: member_id || null })); },
  async reviewWeek(id, approve, note) { return check(await db.rpc('review_timesheet', { p_id: id, p_approve: approve, p_note: note || null })); },
  // ---- calendario (la dirección la ve solo la persona: RLS)
  async calendar() {
    const row = check(await db.from('member_calendar').select('ics_url, updated_at').eq('member_id', app().me.id).maybeSingle());
    return { configured: !!row, url: row?.ics_url || '' };
  },
  async saveCalendar(url) {
    check(await db.from('member_calendar').upsert({ member_id: app().me.id, tenant_id: app().tenant.id, ics_url: url }, { onConflict: 'member_id' }).select('member_id').single());
  },
  async removeCalendar() { check(await db.from('member_calendar').delete().eq('member_id', app().me.id)); },
  async calendarEvents(from, to) {
    const { data, error } = await db.functions.invoke('calendar-events', { body: { from, to } });
    if (error) {
      fail((await functionError(error, 'calendar-events')).message || 'No se pudo leer tu calendario. Probá de nuevo en un rato.');
    }
    return data || { configured: false, events: [] };
  },
};
