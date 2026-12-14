// team: reglas, textos y datos que comparten la pantalla (apps/app/features/team/) y la demo. Sin red.
import { effective, validPattern } from '../../../core/src/rbac.js';

export const MANAGE = 'equipo:manage';

export const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// ---------------------------------------------------------------- reglas (funciones puras: las usa la demo, la vista y apps/app/features/team/team.test.mjs)
export const permsOf = (m, roles) => effective({ role: roles.find(r => r.id === m.role_id)?.perms || [], grants: m.grants || [], denies: m.denies || [] });

/**
 * ¿Qué regla rompe pasar de `before` a `after`? ({ members, roles }). Devuelve el mensaje (el mismo que la base) o ''.
 *  · quien creó la agencia (is_owner) sigue activo y con un rol que tiene «*»;
 *  · si quien hace el cambio administraba el equipo, lo sigue haciendo;
 *  · queda al menos una persona activa con equipo:manage.
 */
export function teamProblem(before, after, meId) {
  for (const m of after.members.filter(x => x.is_owner)) {
    if (m.active === false) return 'No se puede desactivar a quien creó la agencia.';
    if (!(after.roles.find(r => r.id === m.role_id)?.perms || []).includes('*')) return 'Quien creó la agencia tiene que conservar un rol con todos los permisos («*»).';
  }
  const meBefore = before.members.find(x => x.id === meId), meAfter = after.members.find(x => x.id === meId);
  if (meBefore && meAfter && permsOf(meBefore, before.roles).includes(MANAGE) && !(meAfter.active !== false && permsOf(meAfter, after.roles).includes(MANAGE)))
    return 'No podés quitarte a vos mismo el permiso de administrar el equipo.';
  if (!after.members.some(m => m.active !== false && permsOf(m, after.roles).includes(MANAGE))) return 'Tiene que quedar al menos una persona activa que administre el equipo.';
  return '';
}

/** Estado después de cambiar una persona o un rol. */
export const withMember = (s, id, patch) => ({ roles: s.roles, members: s.members.map(m => m.id === id ? { ...m, ...patch } : m) });

export const withRole = (s, id, patch) => ({ members: s.members, roles: s.roles.map(r => r.id === id ? { ...r, ...patch } : r) });

/** Valida una lista de patrones de permisos (rol o excepción). */
export function permsProblem(list) {
  const bad = (list || []).find(p => !validPattern(p));
  return bad ? 'Permiso desconocido: ' + bad : '';
}

/** Valida los datos de una persona que se guardan. */
export function memberFieldsProblem(p) {
  if ('name' in p && String(p.name || '').trim().length < 2) return 'El nombre necesita al menos 2 caracteres.';
  if ('weekly_capacity_minutes' in p && !(Number.isInteger(p.weekly_capacity_minutes) && p.weekly_capacity_minutes >= 0 && p.weekly_capacity_minutes <= 80 * 60))
    return 'La capacidad semanal va de 0 a 80 horas.';
  for (const k of ['cost_rate_cents', 'bill_rate_cents']) if (k in p && !(Number.isInteger(p[k]) && p[k] >= 0)) return 'Las tarifas son importes de 0 o más.';
  if ('rate_currency' in p && !/^[A-Z]{3}$/.test(p.rate_currency || '')) return 'Elegí la moneda de las tarifas.';
  const both = (p.grants || []).find(x => (p.denies || []).includes(x));
  if (both) return `El permiso ${both} no puede estar agregado y quitado a la vez.`;
  return permsProblem([...(p.grants || []), ...(p.denies || [])]);
}
