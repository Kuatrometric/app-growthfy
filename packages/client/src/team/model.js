// team: reglas, textos y datos que comparten la pantalla (apps/app/features/team/ en Alpine, apps/web/src/features/team/ en React) y la demo. Sin red.
import { CATALOG, CODES, GROUPS, IMPLIED, PRESETS, effective, matches, sortPerms, validPattern } from '../../../core/src/rbac.js';
import { capacityMembers, centsToInput, parseDuration, sum, toCents } from '../../../core/src/agency.js';
import { agentProblem } from '../../../core/src/agents.js';
import { isDenied } from '../../../core/src/errors.js';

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

// ---------------------------------------------------------------- pantalla (Alpine y React)
/** Texto de cada permiso del catálogo. */
export const LABEL = Object.fromEntries(CATALOG.map(c => [c.code, c.label]));
/** Utilización: últimos 30 días hasta hoy. */
export const UTIL_DAYS = 30;
/** El permiso para sumar o configurar IA sin administrar el equipo. */
export const AI_MANAGE = 'ia:manage';
/** Para los mensajes de error que vienen de la base. */
export const MIGRATION = 'equipo';

/**
 * Grupos de permisos que se ofrecen en roles, matriz y excepciones. Con el módulo Horas apagado el grupo `horas` no se muestra
 * (lo guardado en cada rol no se toca: solo se oculta).
 */
export function permGroups(groups, { hours = true } = {}) { return hours ? groups : groups.filter(g => g.module !== 'horas'); }
/** Cuántos permisos de `codes` están entre los grupos que se muestran (para «12 de 20 permisos» sin contar los ocultos). */
export function countShown(codes, groups) { const shown = new Set(groups.flatMap(g => g.items.map(i => i.code))); return (codes || []).filter(c => shown.has(c)).length; }
/** Cuántos permisos se ofrecen en total. */
export const totalShown = groups => groups.reduce((n, g) => n + g.items.length, 0);

/** Prende o apaga un permiso en una lista de patrones. Si venía por un comodín («*» o «módulo:*»), el comodín se reemplaza por la lista concreta sin ese permiso. */
export function togglePerm(perms, code) {
  const has = effective({ role: perms }).includes(code);
  if (!has) return sortPerms([...perms, code]);
  if (perms.includes(code)) return sortPerms(perms.filter(p => p !== code));
  const mod = code.split(':')[0];
  let out = [...perms];
  if (out.includes('*')) out = [...out.filter(p => p !== '*'), ...CODES];
  if (out.includes(mod + ':*')) out = [...out.filter(p => p !== mod + ':*'), ...CODES.filter(c => c.startsWith(mod + ':'))];
  return sortPerms(out.filter(p => p !== code));
}
/** Todo un grupo: si ya están todos, los apaga (también los que venían por comodín); si no, los prende. */
export function toggleGroup(perms, group) {
  const keys = group.items.map(i => i.code), all = keys.every(k => effective({ role: perms }).includes(k));
  if (!all) return sortPerms([...perms, ...keys]);
  let out = perms;
  for (const k of keys) if (effective({ role: out }).includes(k)) out = togglePerm(out, k);
  return out;
}

/** «Hay 2 cosas para revisar». */
export const reviewText = n => (n === 1 ? 'Hay 1 cosa para revisar' : `Hay ${n} cosas para revisar`);
/** Minutos → «37,5» para el campo de horas por semana. */
export const hoursInput = min => String(Math.round(((Number(min) || 0) / 60) * 100) / 100).replace('.', ',');

/** Los permisos que da un rol. */
export const roleEffective = r => effective({ role: r?.perms || [] });
export const roleName = (roles, id) => roles.find(r => r.id === id)?.name || 'Sin rol';
export const membersOf = (members, roleId) => members.filter(m => m.role_id === roleId);
/** «Ana G., Tomás P. +2»: quiénes tienen un rol. */
export function peek(members, roleId) {
  const ms = membersOf(members, roleId), short = m => { const [f, ...rest] = (m.name || '').trim().split(/\s+/); return rest.length ? f + ' ' + rest[rest.length - 1][0] + '.' : f; };
  return ms.slice(0, 3).map(short).join(', ') + (ms.length > 3 ? ' +' + (ms.length - 3) : '');
}
/** Excepciones a su rol: «+2 −1 permisos» ('' sin excepciones). */
export function ovText(m) {
  const g = (m.grants || []).length, d = (m.denies || []).length;
  if (!g && !d) return '';
  return [g ? '+' + g : '', d ? '−' + d : ''].filter(Boolean).join(' ') + (g + d === 1 ? ' permiso' : ' permisos');
}
/** Texto de un patrón de permiso (también los comodines). */
export const permLabel = code => (code === '*' ? 'Todos los permisos' : code.endsWith(':*') ? 'Todo ' + (GROUPS.find(g => g.module === code.slice(0, -2))?.label || code) : LABEL[code] || code);

/** ¿El permiso está prendido solo porque lo incluye otro (IMPLIED: clientes:portal por clientes:manage, horas:own por horas:view_all, proyectos:edit y proyectos:fees por proyectos:manage)? */
export const impliedOn = (code, perms) => { const via = IMPLIED[code]; return !!via && effective({ role: perms }).includes(via) && !perms.some(p => matches(p, code)); };
export const impliedShort = code => ({ 'clientes:portal': 'crear y editar clientes', 'horas:own': 'ver las de todos', 'proyectos:edit': 'crear y editar proyectos', 'proyectos:fees': 'crear y editar proyectos' }[code] || LABEL[IMPLIED[code]] || '');
/** ¿Lo tiene por un comodín o por otro permiso, no porque esté en la lista? */
export const viaWildcard = (code, perms) => effective({ role: perms }).includes(code) && !perms.includes(code);
/** Patrones que no son un permiso del catálogo (comodines). */
export const wildcards = perms => (perms || []).filter(p => !(p in LABEL));
/** Por qué una celda de la matriz está prendida sin estar en la lista ('' si está en la lista). */
export function viaText(perms, code) {
  if (perms.includes('*')) return 'Por el comodín «*» (todos los permisos). Tocá para reemplazarlo por la lista y quitar este.';
  if (perms.includes(code.split(':')[0] + ':*')) return `Por el comodín «${code.split(':')[0]}:*». Tocá para reemplazarlo por la lista y quitar este.`;
  if (impliedOn(code, perms)) return 'Incluido en «' + LABEL[IMPLIED[code]] + '».';
  return '';
}

// ---- lista
/** Personas filtradas (búsqueda y activas/inactivas/todas), con quien mira primero. */
/** @param {any[]} members @param {{ q?: string, show?: string, roles?: any[], meId?: string | null }} [opts] */
export function filterMembers(members, { q = '', show = 'active', roles = [], meId = null } = {}) {
  const t = q.trim().toLowerCase();
  return members.filter(m => (show === 'all' || (show === 'active') === (m.active !== false))
    && (!t || `${m.name} ${m.email} ${m.title || ''} ${roleName(roles, m.role_id)}`.toLowerCase().includes(t)))
    .sort((a, b) => (b.id === meId) - (a.id === meId) || a.name.localeCompare(b.name));
}
export function filterAgents(agents, { q = '', show = 'active' } = {}) {
  const t = q.trim().toLowerCase();
  return agents.filter(a => (show === 'all' || (show === 'active') === (a.active !== false))
    && (!t || `${a.name} ${a.owner?.name || ''} ${a.role?.name || ''} ia`.toLowerCase().includes(t)));
}
/** Números de arriba: activas, inactivas, capacidad semanal, invitaciones pendientes y la utilización del equipo. */
export function teamKpis(members, pendingIds, utilTotal) {
  const act = members.filter(m => m.active !== false);
  return { active: act.length, inactive: members.length - act.length, capacity: sum(capacityMembers(members), m => m.weekly_capacity_minutes),
    pending: act.filter(m => pendingIds.includes(m.id)).length, util: utilTotal };
}
/** Roles que se le pueden dar a una IA: nunca el de dueño; con ia:manage (sin equipo:manage), solo los que no ven más que uno. */
/** @param {any[]} roles @param {{ canManage: boolean, mine?: string[] }} opts */
export const aiRoles = (roles, { canManage, mine = [] }) =>
  roles.filter(r => !(r.perms || []).includes('*') && (canManage || effective({ role: r.perms || [] }).every(c => mine.includes(c))));

// ---- invitar
/** Invitación nueva: con el rol de especialista (o el primero sin «*») ya elegido. */
export const blankInvite = (roles, meId) => ({ kind: 'human', name: '', email: '', title: '', owner: meId || '',
  role_id: roles.find(r => r.preset === 'SPECIALIST')?.id || roles.find(r => !(r.perms || []).includes('*'))?.id || roles[0]?.id || '' });
/** Pasar la invitación a IA: sugiere el nombre («Grok de Ana») y un rol que gestione tareas. */
export function inviteAsAI(inv, { members, roles, aiRoles: allowed }) {
  const next = { ...inv, kind: 'ai' };
  const o = members.find(m => m.id === next.owner);
  if (!next.name.trim() && o) next.name = 'Grok de ' + o.name.split(' ')[0];
  if (roles.find(r => r.id === next.role_id)?.perms?.includes('*') || !allowed.some(r => r.id === next.role_id))
    next.role_id = allowed.find(r => r.preset === 'ACCOUNT')?.id || allowed[0]?.id || '';
  return next;
}
/** Errores por campo de la invitación: { name, email, role_id } (persona) o { name, owner, role_id } (IA). */
/** @param {any} v @param {{ members: any[], agents?: any[], roles: any[] }} ctx */
export function inviteErrors(v, { members, agents = [], roles }) {
  const e = {}, email = (v.email || '').trim().toLowerCase();
  if (v.kind === 'ai') {
    const p = agentProblem({ name: v.name, owner: v.owner, role: v.role_id }, { roles, members: [...members, ...agents] });
    if (/nombre/i.test(p)) e.name = p; else if (/de quién/i.test(p)) e.owner = p; else if (p) e.role_id = p;
    return e;
  }
  if ((v.name || '').trim().length < 2) e.name = 'Escribí el nombre (al menos 2 letras).';
  if (!email) e.email = 'Escribí el email de la persona.';
  else if (!EMAIL.test(email)) e.email = 'Revisá el email: tiene que ser como nombre@dominio.com.';
  else if (members.some(m => (m.email || '').toLowerCase() === email)) e.email = 'Ya hay una persona con ese email.';
  if (!v.role_id) e.role_id = 'Elegí un rol.';
  return e;
}

// ---- ficha de una persona
/** El borrador de la ficha: los campos como se escriben y el estado de cada permiso ('' | 'grant' | 'deny'). */
export function memberDraft(m, currency = 'ARS') {
  const state = {};
  for (const c of CATALOG) state[c.code] = (m.denies || []).includes(c.code) ? 'deny' : (m.grants || []).includes(c.code) ? 'grant' : '';
  const extra = [...(m.grants || []).filter(p => !(p in LABEL)).map(p => ({ p, effect: 'grant' })), ...(m.denies || []).filter(p => !(p in LABEL)).map(p => ({ p, effect: 'deny' }))];
  return { id: m.id, name: m.name, email: m.email, title: m.title || '', role_id: m.role_id, hours: hoursInput(m.weekly_capacity_minutes), active: m.active !== false,
    cost: centsToInput(m.cost_rate_cents), bill: centsToInput(m.bill_rate_cents), cur: m.rate_currency || currency, state, extra,
    showPerms: !!(extra.length || (m.grants || []).length || (m.denies || []).length) };
}
/** Para saber si la ficha cambió (mostrar u ocultar el detalle de permisos no cuenta). */
export const draftKey = ed => { const { showPerms, ...rest } = ed || {}; return JSON.stringify(rest); };
/** Las excepciones del borrador: { grants, denies }. */
export function draftPerms(ed) {
  const s = ed.state, ex = ed.extra || [];
  return { grants: [...Object.keys(s).filter(k => s[k] === 'grant'), ...ex.filter(x => x.effect === 'grant').map(x => x.p)],
           denies: [...Object.keys(s).filter(k => s[k] === 'deny'), ...ex.filter(x => x.effect === 'deny').map(x => x.p)] };
}
/** Los permisos que tendría con el borrador. */
export const draftEffective = (ed, roles) => { const d = draftPerms(ed); return effective({ role: roles.find(r => r.id === ed.role_id)?.perms || [], grants: d.grants, denies: d.denies }); };
/** Lo que se guardaría: solo los campos que cambiaron. */
export function memberPatch(m, e, { showCapacity, canSeeCosts }) {
  const d = draftPerms(e), p = {};
  const set = (k, v) => { if (JSON.stringify(v) !== JSON.stringify(m[k] ?? null)) p[k] = v; };
  set('name', e.name.trim()); set('title', e.title.trim() || null); set('role_id', e.role_id); set('active', !!e.active);
  if (showCapacity) { const h = parseDuration(e.hours); set('weekly_capacity_minutes', h == null ? NaN : h); }
  const g = sortPerms(d.grants), dn = sortPerms(d.denies), same = (a, b) => JSON.stringify(sortPerms(a || [])) === JSON.stringify(b);
  if (!same(m.grants, g) || !same(m.denies, dn)) Object.assign(p, { grants: g, denies: dn });   // las excepciones van siempre juntas
  if (canSeeCosts) {
    const c = e.cost.trim() === '' ? 0 : toCents(e.cost), b = e.bill.trim() === '' ? 0 : toCents(e.bill);
    set('cost_rate_cents', c == null ? NaN : c); set('bill_rate_cents', b == null ? NaN : b); set('rate_currency', e.cur);
  }
  return p;
}
/** Errores por campo de la ficha: { name, hours, cost, bill, general }. `general` = reglas del equipo (no son de un campo). */
export function memberErrors(m, e, { state, meId, showCapacity, canSeeCosts }) {
  const p = memberPatch(m, e, { showCapacity, canSeeCosts }), err = {};
  if (e.name.trim().length < 2) err.name = 'Escribí el nombre (al menos 2 letras).';
  const h = showCapacity ? parseDuration(e.hours) : 0;
  if (h == null || !Number.isFinite(h)) err.hours = 'Escribí las horas por semana en números (por ejemplo 40 o 37,5).';
  else if (h < 0 || h > 80 * 60) err.hours = 'La capacidad semanal va de 0 a 80 horas.';
  if (canSeeCosts) {
    const bad = v => v.trim() !== '' && !(toCents(v) != null && toCents(v) >= 0);
    if (bad(e.cost)) err.cost = 'Escribí un importe (por ejemplo 15000 o 15.000,50).';
    if (bad(e.bill)) err.bill = 'Escribí un importe (por ejemplo 15000 o 15.000,50).';
  }
  if (!Object.keys(err).length) { const g = memberFieldsProblem(p) || teamProblem(state, withMember(state, e.id, p), meId); if (g) err.general = g; }
  return err;
}
/** Horas por mes de una capacidad semanal escrita («40» → 173). */
export const monthlyHours = hours => { const h = parseDuration(hours); return h ? Math.round((h / 60) * 52 / 12) : 0; };
/** Costo por hora desde el sueldo y las cargas: (sueldo × (1 + cargas)) ÷ horas del mes, en centavos (null si falta algo). */
export function costFromSalary(salary, charges, hours) {
  const s = toCents(salary), pct = Number(String(charges).replace(',', '.')) || 0, mh = monthlyHours(hours);
  return s && mh ? Math.round((s * (1 + pct / 100)) / mh) : null;
}
/** Margen por hora facturada a tarifa, en % (null sin tarifa). */
export function rateMargin(cost, bill) {
  const c = toCents(cost || ''), b = toCents(bill || '');
  return c != null && b ? Math.round(((b - c) / b) * 100) : null;
}
/** Roles que se le pueden dar: a quien creó la agencia, solo los que tienen «*». */
export const memberRoles = (roles, member) => (member?.is_owner ? roles.filter(r => (r.perms || []).includes('*')) : roles);

// ---- roles
/** El borrador de un rol: uno guardado, su copia o uno nuevo (desde el de especialista). */
/** @param {{ id: string, name: string, preset: string | null, perms: string[] } | null} [r] @param {boolean} [copy] */
export const roleDraft = (r = null, copy = false) => (r
  ? { id: copy ? null : r.id, name: copy ? r.name + ' (copia)' : r.name, preset: copy ? null : r.preset, perms: [...(r.perms || [])], from: '' }
  : { id: null, name: '', preset: null, perms: [...PRESETS.SPECIALIST[1]], from: 'SPECIALIST' });
export const roleKey = rl => JSON.stringify([rl?.name || '', sortPerms([...(rl?.perms || [])])]);
/** «Empezar desde»: un rol de fábrica o uno existente. */
export const roleSources = roles => [...Object.entries(PRESETS).map(([k, [name]]) => ({ key: k, label: 'De fábrica: ' + name })), ...roles.map(r => ({ key: 'role:' + r.id, label: 'Copiar de: ' + r.name }))];
export const sourcePerms = (roles, key) => (key.startsWith('role:') ? [...(roles.find(r => r.id === key.slice(5))?.perms || [])] : [...PRESETS[key][1]]);
/** Errores por campo del rol: { name, perms, general }. */
export function roleErrors(rl, { state, meId }) {
  const e = {}, name = rl.name.trim();
  if (name.length < 2 || name.length > 60) e.name = 'El nombre del rol va de 2 a 60 caracteres.';
  else if (state.roles.some(x => x.id !== rl.id && x.name.toLowerCase() === name.toLowerCase())) e.name = 'Ya hay un rol con ese nombre: elegí otro.';
  if (!rl.perms.length) e.perms = 'Elegí al menos un permiso.';
  if (!e.perms) { const g = permsProblem(rl.perms) || (rl.id ? teamProblem(state, withRole(state, rl.id, { perms: rl.perms }), meId) : ''); if (g) e.general = g; }
  return e;
}

// ---- matriz de permisos
export const matrixOf = roles => Object.fromEntries(roles.map(r => [r.id, [...(r.perms || [])]]));
/** Tocar una celda: volver al estado guardado (p. ej. prender de nuevo lo que se apagó de un «*») deja el rol como estaba, con su comodín. */
export function matrixToggle(mx, r, code) {
  const next = togglePerm(mx[r.id] || [], code), orig = r.perms || [];
  return { ...mx, [r.id]: JSON.stringify(effective({ role: next })) === JSON.stringify(effective({ role: orig })) ? [...orig] : next };
}
export const matrixChanged = (roles, mx) => roles.filter(r => JSON.stringify(sortPerms(r.perms || [])) !== JSON.stringify(sortPerms(mx[r.id] || [])));
export function matrixProblem(state, mx, meId) {
  const changed = matrixChanged(state.roles, mx);
  let after = state;
  for (const r of changed) { if (!(mx[r.id] || []).length) return `El rol «${r.name}» se quedó sin permisos.`; after = withRole(after, r.id, { perms: mx[r.id] }); }
  return changed.length ? teamProblem(state, after, meId) : '';
}

/** Error de la base o de la Edge Function en palabras (sin «falta la migración»: eso lo resuelve cada app). */
export function teamErrorText(e) {
  if (e?.code === '23503') return 'El rol tiene personas asignadas: reasignalas antes de eliminarlo.';
  if (e?.code === '23505') return /role/i.test(e?.message || '') ? 'Ya hay un rol con ese nombre.' : (e?.message?.startsWith('Ya hay') ? e.message : 'Ya hay una persona con ese email.');
  if (isDenied(e)) return e?.message && !/row-level|permission denied/i.test(e.message) ? e.message : 'No tenés permiso para hacer este cambio.';
  return '';
}
