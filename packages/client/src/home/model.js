// home: reglas, textos y datos que comparten la pantalla (apps/app/features/home/) y la demo. Sin red.
import * as A from '../../../core/src/agency.js';
import { app } from '../runtime.js';

// ================================================================ cálculos puros (sin DOM)
/** Porcentaje con un decimal; null si no hay base (∞, NaN o null). */
export const r1 = v => (v == null || !Number.isFinite(v) ? null : Math.round(v * 10) / 10);

const RISK = { over: 2, warn: 1, ok: 0 };

/** Más riesgosos primero: ritmo (over > warn > ok) y, dentro del mismo ritmo, cuánto se adelanta el consumo al mes transcurrido. */
export const byRisk = (a, b) => (RISK[b.pace] ?? 0) - (RISK[a.pace] ?? 0)
  || ((b.burn_pct ?? 999) - (b.elapsed_pct ?? 0)) - ((a.burn_pct ?? 999) - (a.elapsed_pct ?? 0));

/**
 * Retainers activos en `month` (sin clientes internos), con su consumo, más riesgosos primero.
 * data: { clients, projects, project_fee, time_entry } (los nombres de packages/client/src/demo/seed.js).
 */
export function buildRetainers(data, month, { today, config = {} } = {}) {
  const clients = new Map((data.clients || []).map(c => [c.id, c]));
  const entries = data.time_entry || [], fees = data.project_fee || [];
  const warnPct = config.burn_warn_pct ?? 80, critPct = config.burn_crit_pct ?? 100;
  return (data.projects || [])
    .filter(p => p.kind === 'retainer' && p.status === 'active' && !p.archived_at && !clients.get(p.client_id)?.is_internal && !clients.get(p.client_id)?.archived_at && A.retainerRunsIn(p, month))
    .map(p => {
      const r = A.retainerPeriod(p, month, entries, { today, fees, warnPct, critPct });
      return { project_id: p.id, client_id: p.client_id, name: p.name, client_name: clients.get(p.client_id)?.name || '', owner_id: p.owner_id ?? null, co_owner_id: p.co_owner_id ?? null,
        period: month, fee_cents: r.fee_cents, currency: p.currency, included: r.included, rollover_in: r.rollover_in, available: r.available, used: r.used,
        burn_pct: r1(r.burn_pct), elapsed_pct: r1(r.elapsed_pct), pace: r.pace };
    })
    .sort(byRisk);
}

/** Lunes y domingo de la semana de `today`. */
export function weekOf(today) {
  const dow = new Date(A.dayNum(today) * 864e5).getUTCDay(), from = A.addDays(today, -((dow + 6) % 7));
  return { from, to: A.addDays(from, 6) };
}

// ================================================================ Inicio (lo comparten apps/app/features/home y apps/web/src/features/home)
/** Ritmo de los entregables (A.deliverableProgress.pace) → texto de la fila. Sin entregables: «Sin entregables definidos». */
export const DELIVERY_TEXT = { done: 'Completo', ok: 'Al día', behind: 'Atrasado' };
const DELIVERY_RANK = { behind: 0, ok: 1, done: 2 };
/** Atrasados primero (el que más lejos está del mes transcurrido arriba), después al día, completos y, al final, los que no tienen entregables. */
export const byDelivery = (a, b) => (DELIVERY_RANK[a.dl?.pace] ?? 3) - (DELIVERY_RANK[b.dl?.pace] ?? 3)
  || ((b.dl?.elapsed_pct ?? 0) - (b.dl?.pct ?? 0)) - ((a.dl?.elapsed_pct ?? 0) - (a.dl?.pct ?? 0))
  || String(a.client_name).localeCompare(String(b.client_name)) || String(a.name).localeCompare(String(b.name));
/**
 * Las filas de buildRetainers con el avance de entregables del mes (`dl`: { planned, done, pct, elapsed_pct, pace }; null si el proyecto no tiene entregables),
 * atrasados primero. Es lo que muestra Inicio cuando la agencia no carga horas. deliverables / logs: filas de project_deliverable y deliverable_log.
 */
export function withDeliveries(rows, month, deliverables = [], logs = [], { today } = {}) {
  const dBy = new Map(), projOf = new Map(), lBy = new Map();
  for (const d of deliverables || []) { if (!dBy.has(d.project_id)) dBy.set(d.project_id, []); dBy.get(d.project_id).push(d); projOf.set(d.id, d.project_id); }
  for (const l of logs || []) { const pid = projOf.get(l.deliverable_id); if (pid == null) continue; if (!lBy.has(pid)) lBy.set(pid, []); lBy.get(pid).push(l); }
  return (rows || []).map(r => {
    const mine = dBy.get(r.project_id);
    const p = mine ? A.deliverableProgress({ id: r.project_id, kind: 'retainer' }, month, mine, lBy.get(r.project_id) || [], { today }) : null;
    return { ...r, dl: p?.planned ? { planned: p.planned, done: p.done, pct: r1(p.pct), elapsed_pct: r1(p.elapsed_pct), pace: p.pace } : null };
  }).sort(byDelivery);
}

/** Mis tareas abiertas: vencidas, para hoy y para el resto de la semana (las sin fecha o de más adelante no entran). */
export function groupMyTasks(tasks, today) {
  const { to } = weekOf(today), out = { overdue: [], today: [], week: [] };
  for (const t of tasks) {
    if (t.status === 'done' || !t.end_date) continue;
    if (t.end_date < today) out.overdue.push(t); else if (t.end_date === today) out.today.push(t); else if (t.end_date <= to) out.week.push(t);
  }
  const pr = { urgent: 0, high: 1, normal: 2, low: 3 };
  for (const k in out) out[k].sort((a, b) => a.end_date.localeCompare(b.end_date) || (pr[a.priority] ?? 2) - (pr[b.priority] ?? 2));
  return out;
}
/** Minutos que «tocaría» llevar cargados hoy: capacidad semanal ÷ 5 × días hábiles de la semana hasta hoy. */
export function expectedByToday(weeklyCapacity, today) {
  const { from } = weekOf(today);
  return Math.round(Math.min(5, A.workdays(from, today)) * (Number(weeklyCapacity) || 0) / 5);
}

/**
 * Primeros pasos de una agencia nueva. `counts` = cuántas cosas hay cargadas ({ clients, projects, members, entries, invoices }, sin contar los datos de ejemplo);
 * `can(perm)` = permisos de la persona. Solo aparecen los pasos que esa persona puede hacer. Cada uno sabe si ya está hecho, a qué pantalla lleva y qué método abre
 * (docs/MODULES.md → «Comunicación entre módulos»). Si se pasa `opts.canOpen(id)`, se excluyen los destinos que la navegación no permite abrir.
 * Pasos opcionales (no cuentan para el progreso): «Probá con datos de ejemplo» (`opts.sample`: false = no se ofrece, 'loaded' = ya están) e
 * «Importá tus datos desde una planilla» (`opts.hasImport`: existe el módulo 'import'; solo mientras no haya clientes).
 * `opts.hours: false` (módulo Horas apagado): no aparece «Cargá tus primeras horas» y los textos no hablan de horas.
 */
/** @param {Record<string, number>} [counts] @param {(perm: string) => boolean} [can] @param {{ sample?: false | 'loaded' | 'available', hasImport?: boolean, hours?: boolean, canOpen?: (id: string) => boolean }} [opts] */
export function setupSteps(counts = {}, can = () => true, opts = {}) {
  const hours = opts.hours !== false;
  const available = step => can(step.perm) && (!opts.canOpen || opts.canOpen(step.module));
  const extra = [
    { key: 'sample', optional: true, perm: 'agencia:manage', module: 'home', method: '', icon: 'package', title: 'Probá con datos de ejemplo',
      hint: hours ? 'Cargamos 3 clientes con proyectos, tareas, horas y una factura en borrador. Los borrás con un clic.' : 'Cargamos 3 clientes con proyectos, tareas y una factura en borrador. Los borrás con un clic.', cta: 'Cargar datos de ejemplo',
      done: opts.sample === 'loaded', show: !!opts.sample },
    { key: 'import', optional: true, perm: 'clientes:manage', module: 'import', method: 'openImport', icon: 'download', title: 'Importá tus datos desde una planilla',
      hint: (hours ? 'Clientes, proyectos, horas y facturas' : 'Clientes, proyectos y facturas') + ' desde un CSV. Lo más rápido si ya los tenés en una planilla.', cta: 'Importar', done: false,
      show: !!opts.hasImport && !(counts.clients > 0) },
  ].filter(x => x.show && available(x)).map(({ show, ...x }) => x);
  const all = [
    { key: 'clients', perm: 'clientes:manage', module: 'clients', method: 'openCreate', icon: 'building', title: 'Cargá tu primer cliente', hint: 'Con sus datos fiscales y contactos. Al crearlo se arma su checklist de onboarding.', cta: 'Nuevo cliente', done: (counts.clients || 0) > 0 },
    { key: 'projects', perm: 'proyectos:manage', module: 'projects', method: 'openCreate', icon: 'briefcase', title: 'Creá su primer proyecto', hint: hours ? 'Mensual (fee y horas incluidas) o puntual. Es lo que después te dice cuánto consume y cuánto rinde.' : 'Mensual (fee y entregables) o puntual. Es lo que después te dice cómo viene la entrega y cuánto rinde.', cta: 'Crear proyecto', done: (counts.projects || 0) > 0 },
    { key: 'team', perm: 'equipo:manage', module: 'team', method: 'openInvite', icon: 'users', title: 'Invitá a tu equipo', hint: 'Cada persona entra con su rol y solo ve lo que le corresponde.', cta: 'Invitar', done: (counts.members || 0) > 1 },
    { key: 'time', perm: 'horas:own', module: 'time', method: 'openLog', icon: 'timer', title: 'Cargá tus primeras horas', hint: 'Con el cronómetro o a mano («1:30»). Sin horas no hay rentabilidad.', cta: 'Cargar horas', done: (counts.entries || 0) > 0 },
    { key: 'invoices', perm: 'facturacion:manage', module: 'invoices', method: 'openCreate', icon: 'receipt', title: 'Armá tu primera factura', hint: 'Queda como borrador: no se emite hasta que lo confirmes.', cta: 'Nueva factura', done: (counts.invoices || 0) > 0 },
  ].filter(x => (hours || x.key !== 'time') && available(x));
  const done = all.filter(x => x.done).length;
  const steps = extra.find(x => x.key === 'sample') ? [extra.find(x => x.key === 'sample'), ...all] : [...all];
  const imp = extra.find(x => x.key === 'import'); if (imp) steps.splice(steps.findIndex(x => x.key === 'clients') + 1 || steps.length, 0, imp);
  return { steps, done, total: all.length, pct: all.length ? Math.round(done / all.length * 100) : 0, complete: all.length > 0 && done === all.length,
    next: all.find(x => !x.done)?.key || '' };
}

/** Escala del gráfico «Margen por cliente»: un −213 % no aplasta a los demás (packages/ui/src/charts.js → hbars `clip`). */
export const MARGIN_CLIP = [-100, 100];
/** Nombre del mes de un período AAAA-MM-01 («junio», «jun»), sin puntos. @param {string} period @param {Intl.DateTimeFormatOptions} opts @param {string} [locale] */
export const fmtMonth = (period, opts, locale) => { try { return new Intl.DateTimeFormat(locale || 'es-AR', { timeZone: 'UTC', ...opts }).format(A.dayNum(period) * 864e5).replace(/\./g, ''); } catch (_) { return period.slice(0, 7); } };

/** Qué significa cada KPI (se muestra en el «?» de cada uno). */
const HINTS = {
  mrr: 'Suma de los fees mensuales de los proyectos mensuales activos, convertida a la moneda de reporte. Es lo que la agencia factura todos los meses.',
  revenue: 'Ingreso reconocido del mes: fees de proyectos mensuales, la parte del mes de los proyectos puntuales y las horas de los proyectos por hora. La pauta pagada por cuenta del cliente no cuenta.',
  margin: 'Ingreso menos el costo de entrega (horas × costo por hora + gastos que no se pagan por cuenta del cliente). En el mes en curso es «a la fecha»: el ingreso fijo se prorratea por los días transcurridos, porque el costo se va acumulando día a día. En un mes cerrado es el mes completo.',
  receivable: 'Saldo de las facturas emitidas que todavía no se cobraron. «Vencido» es la parte con fecha de vencimiento pasada. En un mes pasado es el saldo a fin de ese mes.',
  utilization: 'Horas facturables ÷ capacidad del equipo. Cuenta solo a las personas activas que ya aceptaron la invitación. En la lista de abajo, cada persona se marca igual que en Equipo: verde de 60 % a 100 %, naranja por debajo y rojo por encima.',
  churn: 'Clientes que pasaron a «Perdido» en el mes ÷ clientes activos al inicio del mes.',
};
/** Los mismos textos para una agencia que no carga horas (`hours: false`): ingreso y margen se explican sin horas y no hay utilización. */
export function kpiHints(hours = true) {
  if (hours) return HINTS;
  const { utilization, ...rest } = HINTS;
  return { ...rest,
    revenue: 'Ingreso reconocido del mes: fees de proyectos mensuales y la parte del mes de los proyectos puntuales. La pauta pagada por cuenta del cliente no cuenta.',
    margin: 'Ingreso menos gastos (los que no se pagan por cuenta del cliente). En el mes en curso es «a la fecha»: el ingreso fijo se prorratea por los días transcurridos. En un mes cerrado es el mes completo.' };
}


/** Clave de member_ui_pref de «Ocultar esta guía». */
export const GUIDE_PREF = 'home.setup_hidden';

/** Barra «Mi semana»: % cargado y % esperado a hoy sobre la capacidad, y el ritmo. @param {{ logged: number, capacity: number, expected: number }} d */
export function weekStats(d) {
  const pct = d.capacity ? Math.min(100, (d.logged / d.capacity) * 100) : 0, expectedPct = d.capacity ? Math.min(100, (d.expected / d.capacity) * 100) : 0;
  const pace = !d.expected ? 'ok' : d.logged >= d.expected * 0.9 ? 'ok' : d.logged >= d.expected * 0.5 ? 'warn' : 'over';
  return { pct, expectedPct, pace };
}
/** Diferencia del MRR con el mes anterior: { diff, pct } (pct null si el anterior era 0). @param {any} d */
export function mrrDelta(d) {
  if (!d) return null;
  const diff = d.mrr_cents - d.mrr_prev_cents;
  return { diff, pct: d.mrr_prev_cents ? (diff / d.mrr_prev_cents) * 100 : null };
}
/** Filas de «Utilización del equipo»: anchos de facturable, no facturable y la marca del 100 % en una escala que llega al máximo. @param {any[]} rows */
export function teamRows(rows) {
  const top = Math.max(100, ...(rows || []).map(r => r.utilization_pct || 0));
  return (rows || []).map(r => ({ ...r, scale: top, bw: ((r.billable_pct || 0) / top) * 100, nw: (((r.utilization_pct || 0) - (r.billable_pct || 0)) / top) * 100, cap: (100 / top) * 100 }));
}
/** «Cobranzas vencidas»: las vencidas (con la gracia de la agencia), con saldo y días, la más vieja arriba; las 5 primeras y cuántas son. @param {any[]} list @param {string} today @param {number} grace */
export function overdueRows(list, today, grace) {
  const all = (list || []).filter(i => A.invoiceDisplayStatus(i, today, grace) === 'overdue')
    .map(i => ({ ...i, balance: A.balanceOf(i), days: A.daysOverdue(i, today) })).sort((a, b) => b.days - a.days);
  return { count: all.length, rows: all.slice(0, 5) };
}
/** Total vencido por moneda (solo si la tarjeta lista todas las facturas): [[moneda, centavos]]. @param {{ count: number, rows: any[] }} coll */
export function collTotals(coll) {
  if (coll.rows.length < 2 || coll.count !== coll.rows.length) return [];
  /** @type {Record<string, number>} */ const by = {};
  for (const i of coll.rows) by[i.currency] = (by[i.currency] || 0) + i.balance;
  return Object.entries(by);
}
/** Cuántos proyectos hay por ritmo. @param {any[]} rows @returns {Record<string, number>} */
export function retCounts(rows) { /** @type {Record<string, number>} */ const c = { over: 0, warn: 0, ok: 0 }; for (const r of rows) c[r.pace]++; return c; }
/** @param {any[]} rows @returns {Record<string, number>} */
export function dlCounts(rows) { /** @type {Record<string, number>} */ const c = { behind: 0, ok: 0, done: 0, none: 0 }; for (const r of rows) c[r.dl?.pace || 'none']++; return c; }
/** Barra de consumo: hasta 100 %; la marca del mes se reescala si el proyecto se pasó. @param {any} r */
export const burnWidth = r => Math.min(100, r.burn_pct ?? (r.used ? 100 : 0));
/** @param {any} r */
export const markLeft = r => (r.burn_pct > 100 ? +(r.elapsed_pct * 100 / r.burn_pct).toFixed(1) : r.elapsed_pct);
/** @param {any} r */
export const paceText = r => (r.pace === 'over' ? 'Superado' : r.pace === 'warn' ? 'En riesgo' : 'En ritmo');

const SEV_RANK = { critical: 0, warning: 1, info: 2 };
/** Las alertas de «Necesitan atención»: los grupos de la campana sin los que son solo facturas vencidas si la tarjeta de Cobranzas ya las lista
 *  (un grupo mixto muestra arriba su otra alerta más grave). @param {any[]} groups @param {boolean} collShown */
export function homeAlertGroups(groups, collShown) {
  const gs = groups || []; if (!collShown) return gs;
  const isInv = /** @param {any} a */ a => a.rule === 'invoice_overdue';
  const out = gs.filter(g => !g.items.every(isInv)).map(g => { if (!isInv(g.top)) return g; const top = g.items.find(/** @param {any} a */ a => !isInv(a)); return { ...g, top, severity: top.severity }; });
  return out.sort((a, b) => /** @type {Record<string, number>} */ (SEV_RANK)[a.severity] - /** @type {Record<string, number>} */ (SEV_RANK)[b.severity]);
}
/** Críticas que se ven en las filas y las facturas vencidas críticas que ya lista Cobranzas. @param {any[]} critical @param {any[]} shownGroups @param {boolean} collShown */
export function critSplit(critical, shownGroups, collShown) {
  const crit = critical || [];
  const inColl = collShown ? crit.filter(a => a.rule === 'invoice_overdue').length : 0;
  return { shown: crit.length - inColl, inColl, groups: shownGroups.filter(x => x.items.some(/** @param {any} a */ a => crit.includes(a) && !(collShown && a.rule === 'invoice_overdue'))).length };
}

// ================================================================ datos
export const alertConfig = () => ({ ...(app().settings?.alert_config || {}) });
