// time: implementación de la demo (?demo) sobre la base en memoria. Devuelve y falla igual que ./real.js.
import * as A from '../../../core/src/agency.js';
import { MSG, P, byDateDesc, validateEntry } from './model.js';
import { app } from '../../../ui/src/core.js';
import { delay, demoDb, demoHas, demoMeId, deny, fail, nowIso, requirePerm, table } from '../demo/db.js';
import { weekLock, weekLockMessage } from '../../../core/src/timesheets.js';

// ================================================================ datos
const strip = e => { if (!e) return e; const { cost_rate_cents, bill_rate_cents, rate_currency, tenant_id, ...rest } = e; return rest; };

// Demo: las mismas reglas y mensajes que la base (RLS + triggers).
const demoCtx = row => {
  const project = table('project').get(row.project_id), client = project && table('client').get(project.client_id);
  const task = row.task_id ? table('task').get(row.task_id) : null;
  return { project, task, internal: !!client?.is_internal };
};

const demoCanWrite = memberId => { requirePerm(P.OWN, MSG.noPerm); if (memberId !== demoMeId() && !demoHas(P.MANAGE)) deny(MSG.own); };

/** Semana bloqueada (disparador c_time_entry_week_lock): sin horas:manage_all no se toca una semana enviada, aprobada o cerrada. */
const demoLock = (memberId, date) => {
  if (demoHas(P.MANAGE) || !memberId || !date) return;
  const week = A.weekStart(date), sheet = demoDb.timesheet.find(s => s.member_id === memberId && s.week_start === week);
  const reason = weekLock({ status: sheet?.status, week, today: app().today, lockDays: demoDb.settings.timesheet_lock_days ?? null });
  if (reason) fail(weekLockMessage(reason, week));
};

const demoSheetVisible = s => s.member_id === demoMeId() || demoHas(P.ALL) || demoHas(P.MANAGE);

/** Eventos ficticios del calendario de la demo (lo que devolvería calendar-events). */
export function demoCalendarEvents(from, to) {
  const slots = [   // [día de la semana 1–5 (0 = todos los hábiles), inicio, fin, título]
    [0, '09:30', '09:45', 'Daily del equipo'], [1, '15:00', '16:00', 'Reunión de planificación semanal'], [2, '11:00', '12:00', 'Reunión con Panadería López'],
    [3, '10:00', '10:30', 'Llamada con Clínica Sonrisa'], [3, '16:00', '16:50', 'Revisión de campaña FitBox'], [4, '12:00', '13:00', 'Kickoff de canales con TechNova'],
    [5, '11:30', '12:15', 'Resultados del mes: Vinos del Sur'],
  ];
  const out = [];
  for (let d = from; d <= to; d = A.addDays(d, 1)) {
    const dow = new Date(A.dayNum(d) * 864e5).getUTCDay(); if (!dow || dow === 6) continue;
    for (const [w, a, b, title] of slots) {
      if (w && w !== dow) continue;
      const start = new Date(`${d}T${a}:00-03:00`), end = new Date(`${d}T${b}:00-03:00`);
      out.push({ uid: `demo-${title}-${d}`, title, date: d, start: start.toISOString(), end: end.toISOString(), minutes: Math.round((end - start) / 60000) });
    }
  }
  return out;
}

export const demoApi = {
  async refs() {
    await delay(160);
    return {
      members: table('member').list(m => m.kind !== 'ai').map(({ id, name, title, weekly_capacity_minutes, active, auth_user_id }) => ({ id, name, title, weekly_capacity_minutes, active, auth_user_id })),
      clients: table('client').list().map(({ id, name, is_internal, archived_at }) => ({ id, name, is_internal, archived_at })),
      projects: table('project').list().map(({ id, client_id, name, kind, status, archived_at }) => ({ id, client_id, name, kind, status, archived_at })),
      tasks: table('task').list(t => t.project_id).map(({ id, project_id, title, status, assigned_to }) => ({ id, project_id, title, status, assigned_to })),
    };
  },
  async entries(_, { from, to, member_id }) {
    await delay(200);
    if (!demoHas(P.OWN) && !demoHas(P.ALL)) deny('No tenés permiso para ver horas.');
    const me = demoMeId(), all = demoHas(P.ALL);
    return table('time_entry').list(e => e.date >= from && e.date <= to && (!member_id || e.member_id === member_id) && (all || e.member_id === me)).map(strip).sort(byDateDesc);
  },
  async create(row) {
    await delay();
    const member_id = row.member_id || demoMeId();
    demoCanWrite(member_id);
    const c = demoCtx(row), r = { ...row, member_id, task_id: row.task_id || null, note: (row.note || '').trim() || null, billable: c.internal ? false : row.billable !== false };
    const err = validateEntry(r, { today: app().today, project: c.project, task: c.task }); if (err) fail(err);
    const mem = demoDb.members.find(m => m.id === member_id); if (!mem) fail('Esa persona no existe.', 'P0002');
    demoLock(member_id, r.date);
    return strip(table('time_entry').insert({ member_id, project_id: r.project_id, task_id: r.task_id, date: r.date, minutes: r.minutes, billable: r.billable, note: r.note,
      cost_rate_cents: mem.cost_rate_cents, bill_rate_cents: mem.bill_rate_cents, rate_currency: mem.rate_currency, invoice_id: null }));
  },
  async update(id, patch) {
    await delay();
    const cur = table('time_entry').get(id); if (!cur) fail('No existe o no tenés acceso.', 'P0002');
    if (!demoHas(P.ALL) && cur.member_id !== demoMeId()) fail('No existe o no tenés acceso.', 'P0002');
    demoCanWrite(cur.member_id);
    if (cur.invoice_id) fail(MSG.invoiced);
    const next = { ...cur, ...patch, member_id: cur.member_id };
    next.task_id = next.task_id || null; next.note = (next.note || '').trim() || null;
    const c = demoCtx(next); if (c.internal) next.billable = false;
    const err = validateEntry(next, { today: app().today, project: c.project, task: c.task, checkProject: next.project_id !== cur.project_id }); if (err) fail(err);
    demoLock(cur.member_id, cur.date); demoLock(next.member_id, next.date);
    return strip(table('time_entry').update(id, { project_id: next.project_id, task_id: next.task_id, date: next.date, minutes: next.minutes, billable: next.billable !== false, note: next.note }));
  },
  async remove(id) {
    await delay();
    const cur = table('time_entry').get(id); if (!cur || (!demoHas(P.ALL) && cur.member_id !== demoMeId())) fail('No existe o no tenés acceso.', 'P0002');
    demoCanWrite(cur.member_id);
    if (cur.invoice_id) fail(MSG.invoiced);
    demoLock(cur.member_id, cur.date);
    table('time_entry').remove(id);
  },
  // ---- semanas (submit_timesheet, reopen_timesheet, review_timesheet: mismas reglas y mensajes)
  async sheets(_, { from, to, member_id, status, id } = {}) {
    await delay(120);
    return table('timesheet').list(s => demoSheetVisible(s) && (!id || s.id === id) && (!from || s.week_start >= from) && (!to || s.week_start <= to)
      && (!member_id || s.member_id === member_id) && (!status || s.status === status)).sort((a, b) => a.week_start.localeCompare(b.week_start));
  },
  async submitWeek(week) {
    await delay();
    requirePerm(P.OWN, MSG.noPerm);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(week || '') || A.weekStart(week) !== week) fail('La semana tiene que empezar un lunes.', '22023');
    if (week > A.weekStart(app().today)) fail('No se puede enviar una semana que todavía no empezó.');
    const me = demoMeId(), cur = table('timesheet').find(s => s.member_id === me && s.week_start === week);
    if (cur?.status === 'submitted') fail('Esta semana ya está enviada.');
    if (cur?.status === 'approved') fail('Esta semana ya está aprobada.');
    const v = { status: 'submitted', submitted_at: nowIso(), reviewed_by: null, reviewed_at: null, review_note: null };
    return cur ? table('timesheet').update(cur.id, v) : table('timesheet').insert({ member_id: me, week_start: week, ...v });
  },
  async reopenWeek(week, member_id) {
    await delay();
    const me = demoMeId(), mid = member_id || me, cur = table('timesheet').find(s => s.member_id === mid && s.week_start === week);
    if (!demoHas(P.MANAGE)) {
      if (mid !== me) deny('No tenés permiso para reabrir la semana de otra persona.');
      if (cur?.status === 'approved') deny('La semana ya está aprobada. Si hace falta corregirla, pedile a quien aprueba las horas que la reabra.');
    }
    if (!cur) fail('Esta semana no está enviada.', 'P0002');
    table('timesheet').remove(cur.id);
  },
  async reviewWeek(id, approve, note) {
    await delay();
    requirePerm(P.MANAGE, 'No tenés permiso para aprobar horas.');
    const cur = table('timesheet').get(id); if (!cur) fail('No existe o no tenés acceso.', 'P0002');
    if (cur.status !== 'submitted') fail('Esta semana no está esperando aprobación.');
    const n = String(note ?? '').trim() || null;
    if (!approve && (n || '').length < 3) fail('Escribí por qué la rechazás (al menos 3 caracteres).', '22023');
    if (n && n.length > 1000) fail('La nota puede tener hasta 1000 caracteres.', '22023');
    return table('timesheet').update(id, { status: approve ? 'approved' : 'rejected', reviewed_by: demoMeId(), reviewed_at: nowIso(), review_note: n });
  },
  // ---- calendario: en la demo, eventos ficticios
  async calendar() { await delay(80); const r = demoDb.member_calendar.find(c => c.member_id === demoMeId()); return { configured: !!r, url: r?.ics_url || '' }; },
  async saveCalendar(url) {
    await delay();
    const u = String(url || '').trim().replace(/^webcals?:\/\//i, 'https://');
    if (!/^https:\/\/[^\s/]+\.[^\s/]+\/\S*$/.test(u) || u.length > 2000) fail('La dirección tiene que empezar con https:// (o webcal://).', '22023');
    const r = demoDb.member_calendar.find(c => c.member_id === demoMeId());
    if (r) Object.assign(r, { ics_url: u, updated_at: nowIso() }); else demoDb.member_calendar.push({ tenant_id: 'demo', member_id: demoMeId(), ics_url: u, updated_at: nowIso(), created_at: nowIso() });
  },
  async removeCalendar() { await delay(); demoDb.member_calendar = demoDb.member_calendar.filter(c => c.member_id !== demoMeId()); },
  async calendarEvents(from, to) {
    await delay(350);
    return demoDb.member_calendar.some(c => c.member_id === demoMeId()) ? { configured: true, events: demoCalendarEvents(from, to) } : { configured: false, events: [] };
  },
};
