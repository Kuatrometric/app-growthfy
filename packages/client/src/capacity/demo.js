// capacity: implementación de la demo (?demo) sobre la base en memoria. Devuelve y falla igual que ./real.js.
import * as A from '../../../core/src/agency.js';
import { MAX_WEEK_MIN, MSG, P, akey } from './model.js';
import { delay, demoDb, demoHas, demoMeId, fail, requirePerm, table } from '../demo/db.js';

/** Valida una fila como la base. Devuelve el mensaje de error o null. */
export function validateAllocation(a) {
  if (!a?.member_id) return 'Elegí una persona.';
  if (!a.project_id) return 'Elegí un proyecto.';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(a.week_start || '')) return 'Elegí la semana.';
  if (A.weekStart(a.week_start) !== a.week_start) return 'La semana tiene que empezar un lunes.';
  if (!Number.isInteger(a.minutes) || a.minutes < 0 || a.minutes > MAX_WEEK_MIN) return 'Las horas de una semana van de 0 a 168.';
  return null;
}

const demoCanSee = memberId => demoHas(P.VIEW) || memberId === demoMeId();

export const demoApi = {
  async refs() {
    await delay(160);
    return {
      members: table('member').list(m => m.kind !== 'ai').map(({ id, name, title, weekly_capacity_minutes, active, auth_user_id }) => ({ id, name, title, weekly_capacity_minutes, active, auth_user_id })),
      clients: table('client').list().map(({ id, name, is_internal }) => ({ id, name, is_internal })),
      projects: table('project').list().map(({ id, client_id, name, kind, status, archived_at, hours_budget_minutes, start_on, end_on }) =>
        ({ id, client_id, name, kind, status, archived_at, hours_budget_minutes, start_on, end_on })),
    };
  },
  async allocations(_, from, to) {
    await delay(180);
    return table('allocation').list(a => a.week_start >= from && a.week_start <= to && demoCanSee(a.member_id)).map(({ id, member_id, project_id, week_start, minutes, note }) => ({ id, member_id, project_id, week_start, minutes, note }));
  },
  async entries(_, from, to) {
    await delay(120);
    const all = demoHas(P.H_ALL); if (!all && !demoHas(P.H_OWN)) return null;
    const me = demoMeId();
    return demoDb.time_entry.filter(e => e.date >= from && e.date <= to && (all || e.member_id === me)).map(({ member_id, project_id, date, minutes }) => ({ member_id, project_id, date, minutes }));
  },
  /** Todo o nada: se valida todo antes de tocar la tabla. */
  async apply(ops) {
    await delay();
    requirePerm(P.MANAGE, MSG.noPerm);
    for (const o of ops) {
      const err = validateAllocation({ ...o, minutes: o.minutes || 0 }); if (err) fail(err);
      if (!table('member').get(o.member_id)) fail('La persona no existe o no tenés acceso.', 'P0002');
      const p = table('project').get(o.project_id); if (!p) fail('El proyecto no existe o no tenés acceso.', 'P0002');
      if (o.minutes > 0 && (p.archived_at || p.status === 'cancelled')) fail('No se puede planificar en un proyecto archivado o cancelado.');
    }
    const rows = table('allocation').rows(), saved = [], deleted = [];
    for (const o of ops) {
      const i = rows.findIndex(a => a.member_id === o.member_id && a.project_id === o.project_id && a.week_start === o.week_start);
      if (o.minutes > 0) {
        if (i >= 0) { rows[i].minutes = o.minutes; saved.push({ ...rows[i] }); }
        else saved.push(table('allocation').insert({ member_id: o.member_id, project_id: o.project_id, week_start: o.week_start, minutes: o.minutes, note: null }));
      } else if (i >= 0) { rows.splice(i, 1); deleted.push(akey(o.member_id, o.project_id, o.week_start)); }
    }
    return { saved: saved.map(({ id, member_id, project_id, week_start, minutes, note }) => ({ id, member_id, project_id, week_start, minutes, note })), deleted };
  },
};
