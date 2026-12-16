// clients: reglas, textos y datos que comparten la pantalla (apps/app/features/clients/) y la demo. Sin red.
import * as A from '../../../core/src/agency.js';
import { LABELS } from '../runtime.js';
import { countList } from '../../../core/src/delete.js';
import { EXPORT_COUNTRIES } from '../../../core/src/arca.js';
import { textOrNull } from '../../../core/src/text.js';
import { usageRanges } from '../queries.js';

export const MANAGE = 'clientes:manage', PORTAL = 'clientes:portal';   // clientes:portal: el link del portal (20261223000300); clientes:manage lo incluye

/** Archivar, restaurar y eliminar clientes: solo dueño o dirección (los dos permisos). La base lo valida igual (20261220000100_client_delete). */
export const CLIENT_ADMIN = ['clientes:manage', 'agencia:manage'];

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const PASSWORD_RX = /(contraseñ|password|passwd|\bclave\b|\bpass\s*[:=]|\bpwd\b)/i;

export const TAX = Object.keys(LABELS.taxCondition), STATUSES = Object.keys(LABELS.clientStatus), HEALTH = Object.keys(LABELS.health);

export const PLATFORMS = Object.keys(LABELS.accessPlatform), ACCESS_STATUS = Object.keys(LABELS.accessStatus), KINDS = Object.keys(LABELS.activityKind);

/** La web solo con https (se muestra como enlace). Devuelve la URL normalizada o ''. */
export function safeHttps(u) { try { const x = new URL(String(u || '').trim()); return x.protocol === 'https:' && x.hostname.includes('.') ? x.href : ''; } catch { return ''; } }

/** Todos los errores de una fila normalizada: [{ field, message }] (un máximo de uno por campo). Mismos textos en la demo y en la base. */
export function clientErrors(c) {
  const out = [], err = (field, message) => { if (!out.some(e => e.field === field)) out.push({ field, message }); };
  if (!c.name || c.name.length < 2) err('name', 'Escribí el nombre del cliente (al menos 2 caracteres).');
  else if (c.name.length > 120) err('name', 'El nombre puede tener hasta 120 caracteres.');
  if (c.legal_name && c.legal_name.length > 200) err('legal_name', 'La razón social puede tener hasta 200 caracteres.');
  if (!TAX.includes(c.tax_condition)) err('tax_condition', 'Elegí la condición fiscal.');
  if (c.cuit && !A.validCuit(c.cuit)) err('cuit', 'El CUIT no es válido: revisá los 11 dígitos (el último es el verificador).');
  if (!/^[A-Z]{2}$/.test(c.country || '')) err('country', 'Elegí el país.');
  if (!/^[A-Z]{3}$/.test(c.currency || '')) err('currency', 'Elegí la moneda en que se le factura.');
  if (!STATUSES.includes(c.status)) err('status', 'Elegí el estado del cliente.');
  if (!HEALTH.includes(c.health)) err('health', 'Elegí la salud del cliente.');
  if (c.status === 'churned' && !c.churned_on) err('churned_on', 'Indicá la fecha en que se perdió el cliente.');
  else if (c.churned_on && c.started_on && c.churned_on < c.started_on) err('churned_on', 'La fecha de baja no puede ser anterior a la de inicio.');
  if (c.website && !safeHttps(c.website)) err('website', 'La web tiene que empezar con https:// (por ejemplo https://cliente.com).');
  if (c.address && c.address.length > 300) err('address', 'El domicilio puede tener hasta 300 caracteres.');
  if (c.foreign_tax_id && c.foreign_tax_id.length > 20) err('foreign_tax_id', 'La identificación tributaria puede tener hasta 20 caracteres (así la recibe ARCA).');
  if (c.notes && c.notes.length > 4000) err('notes', 'Las notas pueden tener hasta 4000 caracteres.');
  return out;
}

export function validateContact(ct) {
  const err = (field, message) => ({ field, message });
  if (!ct.name || ct.name.length < 2) return err('name', 'Escribí el nombre del contacto.');
  if (ct.name.length > 120) return err('name', 'El nombre puede tener hasta 120 caracteres.');
  if (ct.email && !EMAIL.test(ct.email)) return err('email', 'Revisá el email: tiene que ser como nombre@empresa.com.');
  if (ct.phone && ct.phone.replace(/\D/g, '').length < 6) return err('phone', 'Revisá el teléfono: tiene muy pocos dígitos.');
  if (ct.notes && ct.notes.length > 1000) return err('notes', 'Las notas pueden tener hasta 1000 caracteres.');
  return null;
}

export function validateAccess(a) {
  const err = (field, message) => ({ field, message });
  if (!PLATFORMS.includes(a.platform)) return err('platform', 'Elegí la plataforma.');
  if (!ACCESS_STATUS.includes(a.status)) return err('status', 'Elegí el estado del acceso.');
  if (a.account_ref && a.account_ref.length > 300) return err('account_ref', 'La cuenta puede tener hasta 300 caracteres.');
  if (a.notes && a.notes.length > 1000) return err('notes', 'Las notas pueden tener hasta 1000 caracteres.');
  for (const f of ['account_ref', 'notes']) if (PASSWORD_RX.test(a[f] || ''))
    return err(f, 'No guardes contraseñas acá: anotá solo la cuenta y guardá la clave en el gestor de contraseñas de la agencia.');
  return null;
}

export function validateItemTitle(t) {
  const s = String(t ?? '').trim();
  return !s ? 'Escribí el ítem del checklist.' : s.length > 200 ? 'El ítem puede tener hasta 200 caracteres.' : '';
}

export function validateActivity(a, now = Date.now()) {
  const body = String(a.body ?? '').trim();
  if (!KINDS.includes(a.kind)) return 'Elegí el tipo de registro.';
  if (!body) return 'Escribí qué pasó (un resumen alcanza).';
  if (body.length > 4000) return 'El registro puede tener hasta 4000 caracteres.';
  const t = Date.parse(a.happened_at);
  if (!Number.isFinite(t)) return 'Revisá la fecha y la hora.';
  if (t > now + 5 * 60e3) return 'La fecha no puede ser futura.';
  return '';
}

// ---------------------------------------------------------------- eliminar un cliente
const DELETE_BLOCKERS = [['invoices', 'factura', 'facturas'], ['time_entries', 'carga de horas', 'cargas de horas'], ['expenses', 'gasto', 'gastos']];

const DELETE_GOES = [['projects', 'proyecto', 'proyectos'], ['tasks', 'tarea', 'tareas'], ['content_items', 'contenido', 'contenidos'], ['contacts', 'contacto', 'contactos'],
  ['accesses', 'acceso registrado', 'accesos registrados'], ['onboarding_items', 'ítem de onboarding', 'ítems de onboarding'], ['activities', 'nota de actividad', 'notas de actividad'],
  ['kpi_snapshots', 'mes de KPIs', 'meses de KPIs'], ['share_links', 'link compartido', 'links compartidos'], ['strategy', 'estrategia', 'estrategias']];

const DELETE_STAYS = [['deals', 'oportunidad', 'oportunidades'], ['proposals', 'propuesta', 'propuestas']];

/** Los conteos en palabras, para la confirmación: { blockers, deletes, unlinks } → listas de «2 facturas», «1 proyecto»… (sin los ceros). */
export const deleteImpactText = imp => ({ blockers: countList(imp?.blockers, DELETE_BLOCKERS), deletes: countList(imp?.deletes, DELETE_GOES), unlinks: countList(imp?.unlinks, DELETE_STAYS) });

export const FEES = 'proyectos:fees';

// ================================================================ ficha (cálculos puros: fiscal, saldos, consumo; compartido con apps/web)
export const isClientAdmin = has => CLIENT_ADMIN.every(p => has(p));
export const COUNTRIES = { AR: 'Argentina', UY: 'Uruguay', CL: 'Chile', PY: 'Paraguay', BO: 'Bolivia', BR: 'Brasil', PE: 'Perú', CO: 'Colombia',
  EC: 'Ecuador', MX: 'México', US: 'Estados Unidos', ES: 'España', GB: 'Reino Unido', DE: 'Alemania', CA: 'Canadá' };

/** Cliente del exterior: condición de IVA «Cliente del exterior» o un país que no es Argentina. Es a quien se le emite la Factura E (docs/ARCA.md). */
export const isForeign = c => c?.tax_condition === 'EXTERIOR' || (!!c?.country && String(c.country).toUpperCase() !== 'AR');
/**
 * Aviso (no frena el guardado) sobre el país de un cliente del exterior: sin país del exterior, o con uno del que Growthfy no tiene el código de
 * ARCA, la Factura E no se puede emitir desde Growthfy. '' si no hay nada que avisar.
 */
export function exportCountryHint(c) {
  if (!isForeign(c)) return '';
  const iso = String(c.country || '').toUpperCase();
  if (!iso || iso === 'AR') return 'Elegí el país del cliente: ARCA lo pide para la Factura E.';
  return EXPORT_COUNTRIES[iso] ? '' : 'Growthfy todavía no tiene el código de ARCA de ese país: la Factura E habrá que emitirla en ARCA.';
}
/** Columnas de la migración 20261206000100_factura_e.sql: mientras no esté aplicada, la base no las conoce. */
export const EXPORT_COLS = ['address', 'foreign_tax_id'];
/** ¿El error dice que falta una columna? (Postgres 42703, PostgREST PGRST204): hay una migración sin aplicar. */
export const isMissingColumn = e => ['42703', 'PGRST204'].includes(e?.code);
/**
 * Lo que se manda a guardar: la fila sin las columnas nuevas que no cambiaron respecto de lo guardado (`prev`; null en un alta). Así, con la
 * migración de la Factura E sin aplicar, la ficha se sigue guardando mientras nadie cargue el domicilio ni la identificación tributaria.
 */
/** @param {Record<string, unknown>} row @param {Record<string, unknown> | null} [prev] */
export function clientPatch(row, prev = null) {
  const out = { ...row };
  for (const k of EXPORT_COLS) if ((out[k] ?? null) === (prev?.[k] ?? null)) delete out[k];
  return out;
}

/**
 * Fila de `client` lista para guardar a partir del formulario. Reglas: CUIT solo dígitos; churned_on solo si está perdido;
 * al pasar a activo sin fecha de inicio, la fecha de inicio es hoy; la identificación tributaria en su país solo si es del exterior.
 */
export function normalizeClient(d, today) {
  const status = d.status || 'onboarding';
  const row = {
    name: textOrNull(d.name), legal_name: textOrNull(d.legal_name), cuit: String(d.cuit ?? '').replace(/\D/g, '') || null,
    tax_condition: d.tax_condition || 'RI', country: (textOrNull(d.country) || 'AR').toUpperCase(), currency: (textOrNull(d.currency) || 'ARS').toUpperCase(),
    status, health: d.health || 'good', owner_id: d.owner_id || null, industry: textOrNull(d.industry), website: textOrNull(d.website), notes: textOrNull(d.notes),
    started_on: d.started_on || null, churned_on: status === 'churned' ? d.churned_on || null : null,
    address: textOrNull(d.address), foreign_tax_id: null,
  };
  // La identificación tributaria en su país es solo de clientes del exterior (el campo no se muestra para los demás).
  if (isForeign(row)) row.foreign_tax_id = textOrNull(d.foreign_tax_id);
  if (status === 'active' && !row.started_on) row.started_on = today;
  return row;
}

export function normalizeContact(ct) {
  return { id: ct.id || undefined, client_id: ct.client_id, name: textOrNull(ct.name), role: textOrNull(ct.role), email: textOrNull(ct.email)?.toLowerCase() || null,
    phone: textOrNull(ct.phone), whatsapp: !!ct.whatsapp && !!textOrNull(ct.phone), is_primary: !!ct.is_primary, notes: textOrNull(ct.notes) };
}

export function normalizeAccess(a, today) {
  const status = a.status || 'requested';
  return { id: a.id || undefined, client_id: a.client_id, platform: a.platform, account_ref: textOrNull(a.account_ref), status,
    granted_on: status === 'requested' ? null : (a.granted_on || (status === 'granted' ? today : null)), notes: textOrNull(a.notes) };
}

/** [{ currency, cents }] → sumado por moneda (nunca se mezclan monedas), en orden de moneda. */
export function sumByCurrency(items) {
  const m = new Map();
  for (const { currency, cents } of items) if (cents) m.set(currency, (m.get(currency) || 0) + Number(cents));
  return [...m].map(([currency, cents]) => ({ currency, cents })).sort((a, b) => a.currency.localeCompare(b.currency));
}
/** Fee mensual total de los retainers activos de un cliente en `period`, por moneda. */
export function monthlyFees(projects, clientId, period, fees = []) {
  return sumByCurrency(projects.filter(p => p.client_id === clientId && p.kind === 'retainer' && p.status === 'active' && !p.archived_at && A.retainerRunsIn(p, period))
    .map(p => ({ currency: p.currency, cents: A.feeFor(p, period, fees) })));
}
/** Saldo abierto y vencido de un cliente (facturas emitidas con saldo), por moneda. */
export function balances(invoices, clientId, today, grace = 0) {
  const open = invoices.filter(i => i.client_id === clientId && i.status === 'issued' && A.balanceOf(i) > 0);
  const overdue = open.filter(i => A.invoiceDisplayStatus(i, today, grace) === 'overdue');
  const by = list => sumByCurrency(list.map(i => ({ currency: i.currency, cents: A.balanceOf(i) })));
  return { open: by(open), overdue: by(overdue), openCount: open.length, overdueCount: overdue.length };
}
/** Grupo del filtro segmentado: Activos = activos + onboarding. */
export const statusGroup = s => (s === 'active' || s === 'onboarding' ? 'active' : s);
/** ¿El cliente coincide con la búsqueda? (nombre, razón social, industria o CUIT con o sin guiones). */
const fold = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
export function matchClient(c, q) {
  q = fold(q).trim(); if (!q) return true;
  const digits = q.replace(/\D/g, '');
  return [c.name, c.legal_name, c.industry].some(v => fold(v).includes(q)) || (digits.length >= 3 && digits.length === q.replace(/[\s.-]/g, '').length && (c.cuit || '').includes(digits));
}

/** Los gastos y el margen usan tres meses cerrados. El tope y el consumo de un puntual cuentan desde su inicio. */
export function clientWorkQuery(projects, today, { hours, finance }) {
  const ids = projects.map(p => p.id), from = A.addMonths(A.periodOf(today), finance ? -3 : -1);
  const ranges = [];
  if (ids.length && (finance || hours)) ranges.push({ p_from: from, p_to: today, p_project_ids: ids });
  const older = projects.filter(p => p.kind === 'one_off' && p.start_on < from &&
    ((finance && p.pricing === 'capped') || (hours && !p.archived_at && ['active', 'paused'].includes(p.status))));
  // project_usage acepta hasta diez años por consulta. Cada tramo termina antes de empezar el siguiente.
  const first = older.map(p => A.periodOf(p.start_on)).sort()[0];
  if (first) {
    for (const range of usageRanges(first, A.addDays(from, -1))) {
      const active = older.filter(p => p.start_on <= range.p_to);
      ranges.push({ ...range, p_project_ids: active.map(p => p.id) });
    }
  }
  return { ids, from, ranges, finance, hours, today };
}
/** Monedas sin tipo de cambio en alguna de las fechas (para decir cuál falta). */
export function missingRates(currencies, rates, base, dates) {
  return [...new Set(currencies)].filter(c => c && dates.some(d => A.rateOn(rates, c, d, base) == null)).sort();
}
/** Consumo de un proyecto para la barra .burn: retainer → mes en curso; puntual → presupuesto total. */
export function projectBurn(p, entries, fees, today, { warnPct = 80, critPct = 100 } = {}) {
  if (p.kind === 'retainer') {
    const period = A.periodOf(today);
    if (!A.retainerRunsIn(p, period)) return null;
    const r = A.retainerPeriod(p, period, entries, { today, fees, warnPct, critPct });
    return { used: r.used, total: r.available, pct: r.burn_pct, elapsed: r.elapsed_pct, pace: r.pace, fee: r.fee_cents, rollover: r.rollover_in };
  }
  const b = A.oneOffBudget(p, entries, { warnPct, critPct });
  let elapsed = null;
  if (p.start_on && p.end_on && p.end_on > p.start_on) elapsed = Math.max(0, Math.min(100, ((A.dayNum(today) - A.dayNum(p.start_on)) / (A.dayNum(p.end_on) - A.dayNum(p.start_on))) * 100));
  return { used: b.used, total: b.budget, pct: b.burn_pct, elapsed, pace: b.pace, fee: null, rollover: 0 };
}
/** Ritmo de los entregables (A.deliverableProgress.pace) → texto de la barra. */
export const DELIVERY_TEXT = { done: 'Completo', ok: 'Al día', behind: 'Atrasado' };
/**
 * Avance de entregables de un proyecto para la barra .burn (la medida del proyecto cuando la agencia no carga horas):
 * mensual → lo entregado en el mes en curso; puntual → el total hasta hoy. null si el mensual no corre este mes.
 * Devuelve { done, planned, pct, elapsed, pace, tone, label }; sin entregables definidos: planned 0 y pace null.
 */
export function projectDelivery(p, deliverables, logs, today) {
  const period = A.periodOf(today);
  if (p.kind === 'retainer' && !A.retainerRunsIn(p, period)) return null;
  const mine = (deliverables || []).filter(d => d.project_id === p.id), ids = new Set(mine.map(d => d.id));
  const d = A.deliverableProgress(p, period, mine, (logs || []).filter(l => ids.has(l.deliverable_id)), { today });
  return { done: d.done, planned: d.planned, pct: Math.min(100, Math.max(0, d.pct || 0)), elapsed: d.elapsed_pct, pace: d.pace,
    tone: d.pace === 'behind' ? 'warn' : 'ok', label: DELIVERY_TEXT[d.pace] || '' };
}


// ================================================================ vista
/** Formulario vacío del cliente. `meId`: responsable propuesto; `currency`: la de la agencia. */
export const blankDraft = (meId = '', currency = 'ARS') => ({ name: '', legal_name: '', cuit: '', tax_condition: 'RI', country: 'AR', currency, status: 'onboarding', health: 'good',
  owner_id: meId, industry: '', website: '', notes: '', started_on: '', churned_on: '', address: '', foreign_tax_id: '' });
/** Formulario a partir de un cliente guardado. */
/** @param {Record<string, any>} c */
export const draftOf = c => ({ name: c.name || '', legal_name: c.legal_name || '', cuit: c.cuit ? A.fmtCuit(c.cuit) : '', tax_condition: c.tax_condition || 'RI', country: c.country || 'AR',
  currency: c.currency || 'ARS', status: c.status, health: c.health || 'good', owner_id: c.owner_id || '', industry: c.industry || '', website: c.website || '',
  notes: c.notes || '', started_on: c.started_on || '', churned_on: c.churned_on || '', address: c.address || '', foreign_tax_id: c.foreign_tax_id || '' });
/** «AAAA-MM-DDTHH:MM» local (datetime-local). */
export const localInput = (d = new Date()) => { const p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`; };
/** @type {Record<string, string>} */
export const FIELD_LABEL = { name: 'Nombre comercial', legal_name: 'Razón social', cuit: 'CUIT', tax_condition: 'Condición fiscal', country: 'País', currency: 'Moneda', status: 'Estado', health: 'Salud', churned_on: 'Fecha de baja', website: 'Web', notes: 'Notas', address: 'Domicilio', foreign_tax_id: 'Identificación tributaria' };
/** @type {Record<string, string>} */
export const ACT_ICON = { note: 'pencil', call: 'phone', meeting: 'users', email: 'mail', whatsapp: 'message' };
/** @type {Record<string, string>} */
export const STATUS_CLASS = { onboarding: 'accent', active: '', paused: 'warn', churned: 'muted' };
/** @type {Record<string, string>} */
export const HEALTH_PACE = { good: 'pace-ok', watch: 'pace-warn', risk: 'pace-over' };
/** @type {Record<string, string>} */
export const ACCESS_CLASS = { granted: 'ok', requested: 'warn', revoked: 'muted' };
/** @type {Record<string, string>} */
export const INV_CLASS = { draft: 'muted', issued: '', partial: 'accent', overdue: 'bad', paid: 'ok', void: 'muted' };
