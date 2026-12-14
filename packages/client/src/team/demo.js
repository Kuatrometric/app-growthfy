// team: implementación de la demo (?demo) sobre la base en memoria. Devuelve y falla igual que ./real.js.
import { EMAIL, MANAGE, memberFieldsProblem, permsProblem, teamProblem, withMember, withRole } from './model.js';
import { clone, delay, demoDb, demoHas, demoMeId, fail, requirePerm, table } from '../demo/db.js';
import { sortPerms } from '../../../core/src/rbac.js';

const demoState = () => ({ members: demoDb.members, roles: demoDb.roles });

const demoGuard = after => { const p = teamProblem(demoState(), after, demoMeId()); if (p) fail(p); };

const publicRow = m => { const { cost_rate_cents, ...rest } = m; return rest; };   // como la vista member_public

export const demoApi = {
  async members() { await delay(); const rows = table('member').list(); return demoHas('finanzas:view') || demoHas(MANAGE) ? rows : rows.map(publicRow); },
  async roles() { await delay(120); return table('role').list(); },
  async entries(_, from, to) {
    await delay(120); const me = demoMeId(), all = demoHas('horas:view_all');
    return table('time_entry').list(e => e.date >= from && e.date <= to && (all || e.member_id === me)).map(({ member_id, date, minutes, billable }) => ({ member_id, date, minutes, billable }));
  },
  async invite(a) {
    await delay(450); requirePerm(MANAGE, 'No tenés permiso para invitar personas.');
    if (String(a.name || '').trim().length < 2) fail('El nombre necesita al menos 2 caracteres.');
    if (!EMAIL.test(a.email || '')) fail('El email no es válido.');
    if (demoDb.members.some(m => m.email.toLowerCase() === a.email.toLowerCase())) fail('Ya hay una persona con ese email.', '23505');
    if (!demoDb.roles.some(r => r.id === a.role_id)) fail('El rol no existe.', 'P0002');
    const s = demoDb.settings;
    return table('member').insert({ auth_user_id: null, name: a.name.trim(), email: a.email.toLowerCase(), role_id: a.role_id, grants: [], denies: [], title: a.title || null,
      cost_rate_cents: 0, bill_rate_cents: 0, rate_currency: s.currency || 'ARS', weekly_capacity_minutes: (Number(s.weekly_hours_default) || 40) * 60, active: true, is_owner: false });
  },
  async resendInvite(memberId) {
    await delay(450); requirePerm(MANAGE, 'No tenés permiso para invitar personas.');
    const m = table('member').list(x => x.id === memberId)[0];
    if (!m) fail('No se encontró a esa persona.', 'P0002');
    if (m.auth_user_id) fail('Esa persona ya aceptó la invitación: si no puede entrar, que use «¿Olvidaste tu contraseña?».');
  },
  async pendingInvites() { return table('member').list(m => !m.auth_user_id && m.kind !== 'ai').map(m => m.id); },
  async updateMember(_, id, patch) {
    await delay(); requirePerm(MANAGE, 'No tenés permiso para cambiar los datos del equipo.');
    const cur = demoDb.members.find(m => m.id === id); if (!cur) fail('No existe o no tenés acceso.', 'P0002');
    const p = memberFieldsProblem(patch); if (p) fail(p, '22023');
    if (patch.role_id && !demoDb.roles.some(r => r.id === patch.role_id)) fail('El rol no existe.', 'P0002');
    demoGuard(withMember(demoState(), id, patch));
    return table('member').update(id, clone(patch));
  },
  async createRole(_, r) {
    await delay(); requirePerm(MANAGE, 'No tenés permiso para crear roles.');
    const p = permsProblem(r.perms); if (p) fail(p, '22023');
    if (demoDb.roles.some(x => x.name.toLowerCase() === r.name.toLowerCase())) fail('Ya hay un rol con ese nombre.', '23505');
    return table('role').insert({ name: r.name, perms: sortPerms(r.perms), preset: null });
  },
  async updateRole(_, id, r) {
    await delay(); requirePerm(MANAGE, 'No tenés permiso para cambiar roles.');
    const p = permsProblem(r.perms); if (p) fail(p, '22023');
    if (r.name && demoDb.roles.some(x => x.id !== id && x.name.toLowerCase() === r.name.toLowerCase())) fail('Ya hay un rol con ese nombre.', '23505');
    demoGuard(withRole(demoState(), id, r));
    return table('role').update(id, { ...r, ...(r.perms ? { perms: sortPerms(r.perms) } : {}) });
  },
  async deleteRole(_, id) {
    await delay(); requirePerm(MANAGE, 'No tenés permiso para eliminar roles.');
    if (demoDb.members.some(m => m.role_id === id)) fail('No se puede eliminar un rol que tiene personas asignadas: reasignalas antes.', '23503');
    table('role').remove(id);
  },
};
