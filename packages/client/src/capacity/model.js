// capacity: reglas, textos y cálculos que comparten la pantalla (apps/app/features/capacity/ y apps/web/src/features/capacity/) y la demo. Sin red.
// Reglas (las mismas que la base, docs/DATA-MODEL.md → allocation): week_start siempre lunes, minutes 0–10080,
// único (member_id, project_id, week_start) → upsert. Ver con equipo:view (o la propia), editar con capacidad:manage.
import * as A from '../../../core/src/agency.js';

export const P = { VIEW: 'equipo:view', MANAGE: 'capacidad:manage', H_ALL: 'horas:view_all', H_OWN: 'horas:own' };

export const MAX_WEEK_MIN = 10080;

export const MSG = { noPerm: 'No tenés permiso para planificar.' };

/** Cuántas semanas se ven a la vez. */
export const SPANS = [4, 6, 8];
export const STATE_TEXT = { free: 'Con lugar', ok: 'Bien ocupada', full: 'Completa', over: 'Sobreasignada' };
/** Ícono por estado, de la misma familia circular y todos de trazo (Lucide): ◌ con lugar · ✓ en círculo bien ocupada · ◎ completa · ⚠ sobreasignada. */
export const CAP_ICON = { free: 'circle-dashed', ok: 'circle-check', full: 'target', over: 'alert' };
/** Tono del .state de cada celda: Con lugar va sin tono (gris). */
export const STATE_TONE = { free: null, ok: 'ok', full: 'info', over: 'over' };

export const TOOL_TITLE = { copy: 'Copiar la semana anterior', repeat: 'Repetir una asignación', retainer: 'Planificar un proyecto mensual' };
export const TOOL_HELP = {
  copy: 'Copia las horas planificadas de la semana anterior. Lo que ya está planificado en otros proyectos se mantiene.',
  repeat: 'Las mismas horas en un proyecto, cada semana hasta la fecha que elijas.',
  retainer: 'Reparte las horas incluidas del mes entre las semanas (según su lunes) y las personas que elijas.',
};
export const TOOL_BUTTON = { copy: 'Copiar', repeat: 'Repetir', retainer: 'Planificar' };
export const TOOL_DONE = { copy: 'Semana copiada', repeat: 'Asignación repetida', retainer: 'Proyecto mensual planificado' };
export const HOURS_HELP = 'Escribí las horas de la semana: 8, 7:30 o 12,5 (máximo 168 h).';

// ================================================================ funciones puras (apps/app/features/capacity/capacity.test.mjs)
export const akey = (member_id, project_id, week_start) => member_id + '|' + project_id + '|' + week_start;

/** Estado de una celda persona × semana: free (< 70 %), ok (70–94 %), full (95–100 %), over (> capacidad). */
export function cellState(planned, capacity) {
  const p = Number(planned) || 0, c = Number(capacity) || 0;
  if (p > c) return 'over';
  if (!c || !p) return 'free';
  const pct = (p / c) * 100;
  return pct >= 95 ? 'full' : pct >= 70 ? 'ok' : 'free';
}

/** Qué hacer al escribir en una celda: minutes 0 / vacío = borrar. → 'none' | 'upsert' | 'delete' */
export function planCell(existing, minutes) {
  const m = Number(minutes) || 0, cur = existing ? Number(existing.minutes) || 0 : 0;
  if (m === cur && (existing || !m)) return 'none';
  if (!m) return existing ? 'delete' : 'none';
  return 'upsert';
}

/**
 * Lo que se escribió en una celda → la operación a guardar, o el error para mostrar.
 * { op } | { error: { title, text } } | { none: true }
 */
export function cellEdit(existing, raw, { member_id, project_id, week_start }) {
  const text = String(raw ?? '').trim(), min = text === '' ? 0 : A.parseDuration(text);
  if (min == null || min > MAX_WEEK_MIN) return { error: { title: min == null ? 'No entendí «' + text + '»' : 'Demasiadas horas para una semana', text: HOURS_HELP } };
  const action = planCell(existing, min);
  if (action === 'none') return { none: true };
  return { op: { member_id, project_id, week_start, minutes: action === 'delete' ? 0 : min } };
}

/** Copia la planificación de una semana a otra (por defecto, de todos). Devuelve filas para hacer upsert. */
export function copyWeekPlan(allocations, fromWeek, toWeek, memberIds = null) {
  const only = memberIds ? new Set(memberIds) : null;
  return allocations.filter(a => a.week_start === fromWeek && a.minutes > 0 && (!only || only.has(a.member_id)))
    .map(a => ({ member_id: a.member_id, project_id: a.project_id, week_start: toWeek, minutes: a.minutes }));
}

/** Lunes desde `from` hasta `until` (inclusive), máximo 52. */
export function weeksUntil(from, until) {
  const out = []; let w = A.weekStart(from); const end = A.weekStart(until);
  while (w <= end && out.length < 52) { out.push(w); w = A.addDays(w, 7); }
  return out;
}
/** «Repetir hasta»: la misma asignación en cada semana desde `from` hasta `until`. */
export const repeatPlan = ({ member_id, project_id, minutes }, from, until) => weeksUntil(from, until).map(week_start => ({ member_id, project_id, week_start, minutes }));

/** Semanas (lunes) que caen en un mes, según su lunes. */
export const weeksOfMonth = period => A.weeksFrom(A.addDays(period, 6), 6).filter(w => A.periodOf(w) === period);

/**
 * Reparte `total` minutos entre semanas × personas en bloques de 15 minutos, sin perder minutos (el resto va a las primeras celdas).
 * Devuelve filas { member_id, project_id, week_start, minutes } (solo las que tienen minutos).
 */
export function distribute(total, weeks, memberIds, project_id) {
  const cells = weeks.flatMap(w => memberIds.map(m => ({ member_id: m, project_id, week_start: w, minutes: 0 })));
  if (!cells.length || !(total > 0)) return [];
  const units = Math.floor(total / 15), extra = total - units * 15, base = Math.floor(units / cells.length), rest = units % cells.length;
  cells.forEach((c, i) => { c.minutes = (base + (i < rest ? 1 : 0)) * 15; });
  cells[0].minutes += extra;
  return cells.filter(c => c.minutes > 0);
}

/** Planificado de un proyecto en un mes (semanas cuyo lunes cae en el mes) contra las horas incluidas del retainer. */
export function retainerMonthCheck(project, allocations, period) {
  const planned = A.sum(allocations.filter(a => a.project_id === project.id && A.periodOf(a.week_start) === period), a => a.minutes);
  const included = Number(project.hours_budget_minutes) || 0;
  return { period, planned, included, over: planned > included, pct: included ? (planned / included) * 100 : null };
}

/** Horas cargadas por persona y semana: { 'member|week': minutos }. */
export function realByMemberWeek(entries) {
  const out = {};
  for (const e of entries || []) { const k = e.member_id + '|' + A.weekStart(e.date); out[k] = (out[k] || 0) + (Number(e.minutes) || 0); }
  return out;
}

/** Proyectos donde se puede planificar en una semana: activos, sin archivar y que no terminaron antes. */
export const plannable = (p, week) => !!p && !p.archived_at && p.status === 'active' && (!p.end_on || p.end_on >= week) && (!p.start_on || p.start_on <= A.addDays(week, 6));

/** Horas para planificar (decimal, como se planifica): «32» o «28,5». Sin la «h». `num` es el de createFormat (locale de la agencia). */
export const hoursNum = (num, min) => num((Math.round(Number(min) || 0)) / 60, 2);

/** El rango de fechas a pedir para unas semanas: meses completos (el chequeo «planificado del mes vs incluido» usa todas sus semanas) y lo real hasta hoy. */
export function planRange(weeks, today) {
  const last = A.addDays(weeks[weeks.length - 1], 6);
  return { from: A.weekStart(A.periodOf(weeks[0])), to: A.periodEnd(A.periodOf(weeks[weeks.length - 1])), realFrom: weeks[0], realTo: last < today ? last : today, hasPast: weeks[0] <= today };
}

/** Une lo que devolvió apply() con lo que ya había: saca lo borrado y lo reemplazado, suma lo guardado. */
export function mergeApplied(allocs, { saved, deleted }) {
  const gone = new Set(deleted), touched = new Set(saved.map(a => akey(a.member_id, a.project_id, a.week_start)));
  return [...allocs.filter(a => { const k = akey(a.member_id, a.project_id, a.week_start); return !gone.has(k) && !touched.has(k); }), ...saved];
}

// ================================================================ el tablero: todo lo que la pantalla deriva de los datos
/**
 * Índices y cálculos de la planificación para unas semanas. Lo usan la pantalla de Alpine y la de React.
 * `real` es { 'member|week': minutos } o null (sin el módulo Horas o sin permiso).
 */
export function capacityBoard({ members = [], clients = [], projects = [], allocs = [], weeks = [], real = null, realAll = false, meId = null, canViewTeam = false, thisWeek = '' }) {
  const memberById = id => members.find(m => m.id === id);
  const projectById = id => projects.find(p => p.id === id);
  const clientOf = p => p && clients.find(c => c.id === p.client_id);
  const isInternal = p => !!clientOf(p)?.is_internal;
  const clientLabel = id => { const c = clientOf(projectById(id)); return c?.is_internal ? 'Interno' : c?.name || ''; };
  const sortProjects = list => [...list].sort((a, b) => isInternal(a) - isInternal(b) || (clientOf(a)?.name || '').localeCompare(clientOf(b)?.name || '', 'es') || a.name.localeCompare(b.name, 'es'));

  /** Personas que se ven: activas y con la invitación aceptada; sin equipo:view, solo la propia. */
  const rows = A.capacityMembers(members).filter(m => canViewTeam || m.id === meId).sort((a, b) => a.name.localeCompare(b.name, 'es'));

  const byKey = {}, psum = {};
  for (const a of allocs) {
    byKey[akey(a.member_id, a.project_id, a.week_start)] = a;
    psum[a.project_id + '|' + a.week_start] = (psum[a.project_id + '|' + a.week_start] || 0) + a.minutes;
  }
  const cap = {};
  for (const [mid, row] of A.capacityGrid(rows, allocs, weeks)) cap[mid] = Object.fromEntries(row);

  const planProjects = sortProjects(projects.filter(p => weeks.some(w => plannable(p, w))));
  const projectGroups = [];
  for (const p of planProjects) {
    const label = clientLabel(p.id) || 'Sin cliente'; let g = projectGroups.find(x => x.label === label);
    if (!g) projectGroups.push(g = { label, projects: [] }); g.projects.push(p);
  }
  const retainers = planProjects.filter(p => p.kind === 'retainer' && !isInternal(p));
  const months = [...new Set(weeks.map(A.periodOf))];

  const c = (mid, w) => cap[mid]?.[w] || { planned: 0, capacity: Number(memberById(mid)?.weekly_capacity_minutes) || 0, free: 0, over: false };
  const st = (mid, w) => { const x = c(mid, w); return cellState(x.planned, x.capacity); };
  const fill = (mid, w) => { const x = c(mid, w); return x.capacity ? Math.min(100, (x.planned / x.capacity) * 100) : x.planned ? 100 : 0; };
  const realMin = (mid, w) => (real && w <= thisWeek && (realAll || mid === meId) ? real[mid + '|' + w] || 0 : null);
  const realPos = (mid, w) => { const x = c(mid, w), r = realMin(mid, w) || 0; return x.capacity ? Math.min(100, (r / x.capacity) * 100) : 0; };
  const overCount = w => rows.filter(m => c(m.id, w).over).length;
  const total = w => {
    const capacity = A.sum(rows, m => c(m.id, w).capacity), planned = A.sum(rows, m => c(m.id, w).planned);
    return { capacity, planned, free: capacity - planned, pct: capacity ? Math.round((planned / capacity) * 100) : 0 };
  };
  /** Proyectos de una persona en estas semanas, más las filas que se agregaron a mano (`extra`). */
  const memberProjects = (mid, extra = []) => {
    const ids = new Set(extra);
    for (const a of allocs) if (a.member_id === mid && weeks.includes(a.week_start)) ids.add(a.project_id);
    return sortProjects([...ids].map(projectById).filter(Boolean));
  };
  const rowTotal = (mid, pid) => A.sum(weeks, w => byKey[akey(mid, pid, w)]?.minutes || 0);
  const addOptions = (mid, extra = []) => {
    const have = new Set(memberProjects(mid, extra).map(p => p.id));
    return projectGroups.map(g => ({ ...g, projects: g.projects.filter(p => !have.has(p.id)) })).filter(g => g.projects.length);
  };
  const pw = (pid, w) => psum[pid + '|' + w] || 0;
  const monthChecks = p => (p.kind !== 'retainer' || isInternal(p) || !p.hours_budget_minutes ? []
    : months.filter(per => A.retainerRunsIn(p, per)).map(per => retainerMonthCheck(p, allocs, per)));
  const projectRows = planProjects.filter(p => weeks.some(w => psum[p.id + '|' + w]) || (p.kind === 'retainer' && !isInternal(p)));
  const kpiWeek = weeks.includes(thisWeek) ? thisWeek : weeks[0];

  return {
    rows, byKey, psum, cap, planProjects, projectGroups, retainers, projectRows, months,
    memberById, projectById, clientOf, isInternal, clientLabel, sortProjects,
    projectName: id => projectById(id)?.name || 'Proyecto',
    c, st, fill, realMin, realPos, overCount, total, memberProjects, rowTotal, addOptions, pw, monthChecks,
    allocMinutes: (mid, pid, w) => byKey[akey(mid, pid, w)]?.minutes || 0,
    kpi: kpiWeek ? { week: kpiWeek, ...total(kpiWeek), over: overCount(kpiWeek) } : { week: '', capacity: 0, planned: 0, free: 0, pct: 0, over: 0 },
    overRetainers: retainers.filter(p => monthChecks(p).some(x => x.over)).length,
  };
}

// ================================================================ herramientas (copiar, repetir, repartir un mensual)
export const blankTool = () => ({ kind: 'copy', scope: 'all', member_id: '', target: '', project_id: '', from: '', until: '', hours: '', period: '', people: [] });

/** Semanas para elegir en las herramientas: 8 para atrás y 26 para adelante. */
export const toolWeeks = thisWeek => Array.from({ length: 35 }, (_, i) => A.addDays(thisWeek, (i - 8) * 7));
/** Meses para planificar un mensual: el anterior, este y tres más. */
export const toolPeriods = today => { const p = A.periodOf(today); return [-1, 0, 1, 2, 3].map(n => A.addMonths(p, n)); };

/** Con qué arranca una herramienta: la semana visible (esta, si se ve) y las siguientes. */
export function newTool(kind, { weeks, thisWeek, preset = {} }) {
  const w0 = weeks.includes(thisWeek) ? thisWeek : weeks[0];
  return { ...blankTool(), kind, target: A.addDays(w0, 7), from: w0, until: A.addDays(w0, 7 * 7), period: A.periodOf(A.addDays(w0, 6)), ...preset };
}

/** Horas y personas que se proponen para un mensual: las incluidas y quienes ya tienen horas ese mes en el proyecto. */
export function retainerDefaults(tool, { project, allocs, rows, num }) {
  const weeks = weeksOfMonth(tool.period), ids = new Set(allocs.filter(a => a.project_id === tool.project_id && weeks.includes(a.week_start)).map(a => a.member_id));
  return { hours: project?.hours_budget_minutes ? hoursNum(num, project.hours_budget_minutes) : '', people: rows.filter(m => ids.has(m.id)).map(m => m.id) };
}

/** Vista previa del reparto de un mensual. */
export function retainerPreview(tool, allocs) {
  const min = A.parseDuration(tool.hours), weeks = weeksOfMonth(tool.period);
  if (!tool.project_id || !min || !tool.people.length) return { weeks, rows: [], min: min || 0, others: 0, per: {} };
  const rows = distribute(min, weeks, tool.people, tool.project_id);
  const others = A.sum(allocs.filter(a => a.project_id === tool.project_id && weeks.includes(a.week_start) && !tool.people.includes(a.member_id)), a => a.minutes);
  return { weeks, rows, min, others, per: Object.fromEntries(tool.people.map(id => [id, A.sum(rows.filter(r => r.member_id === id), r => r.minutes)])) };
}

/** Errores de los campos de una herramienta ({} si está todo bien). */
export function toolErrors(tool) {
  const errs = {};
  if (tool.kind === 'copy') {
    if (!tool.target) errs.target = 'Elegí la semana a completar.';
    if (tool.scope === 'member' && !tool.member_id) errs.member_id = 'Elegí la persona.';
  } else if (tool.kind === 'repeat') {
    const min = A.parseDuration(tool.hours);
    if (!tool.member_id) errs.member_id = 'Elegí la persona.';
    if (!tool.project_id) errs.project_id = 'Elegí el proyecto.';
    if (min == null || min < 1 || min > MAX_WEEK_MIN) errs.hours = HOURS_HELP.replace('de la semana', 'por semana');
    if (!tool.until || tool.until < tool.from) errs.until = '«Hasta» tiene que ser igual o posterior a «Desde».';
    else if (A.dayNum(tool.until) - A.dayNum(tool.from) >= 52 * 7) errs.until = 'Se puede repetir hasta 52 semanas por vez.';
  } else {
    if (!tool.project_id) errs.project_id = 'Elegí el proyecto mensual.';
    if (!A.parseDuration(tool.hours)) errs.hours = 'Escribí las horas del mes a repartir: 40 o 37:30.';
    if (!tool.people.length) errs.people = 'Elegí al menos una persona.';
  }
  return errs;
}

/**
 * Las operaciones de una herramienta ya validada. Para copiar hace falta lo planificado la semana anterior (`source`).
 * { ops } o { error } (nada para guardar).
 */
export function toolOps(tool, { allocs, rows, projectById, source = [], fmtShort = d => d }) {
  if (tool.kind === 'copy') {
    const prev = A.addDays(tool.target, -7), ids = tool.scope === 'member' ? [tool.member_id] : rows.map(m => m.id);
    const ops = copyWeekPlan(source, prev, tool.target, ids).filter(o => plannable(projectById(o.project_id), tool.target));
    return ops.length ? { ops } : { error: 'La semana del ' + fmtShort(prev) + ' no tiene horas planificadas para copiar.' };
  }
  if (tool.kind === 'repeat') {
    let ops = repeatPlan({ member_id: tool.member_id, project_id: tool.project_id, minutes: A.parseDuration(tool.hours) }, tool.from, tool.until);
    const p = projectById(tool.project_id); if (p?.end_on) ops = ops.filter(o => o.week_start <= p.end_on);
    return ops.length ? { ops } : { error: 'El proyecto termina antes de esa semana.' };
  }
  // mensual: quienes se eligieron quedan con exactamente lo repartido (las semanas sin horas se borran)
  const pv = retainerPreview(tool, allocs), have = new Set(pv.rows.map(r => akey(r.member_id, r.project_id, r.week_start)));
  return { ops: [...pv.rows, ...allocs.filter(a => a.project_id === tool.project_id && pv.weeks.includes(a.week_start) && tool.people.includes(a.member_id) && !have.has(akey(a.member_id, a.project_id, a.week_start)))
    .map(a => ({ member_id: a.member_id, project_id: a.project_id, week_start: a.week_start, minutes: 0 }))] };
}

/** Semana previa que hay que leer para copiar. */
export const copySource = tool => A.addDays(tool.target, -7);
