// expenses: reglas, textos y datos que comparten la pantalla (apps/app/features/expenses/) y la demo. Sin red.
import { LABELS } from '../runtime.js';
import * as A from '../../../core/src/agency.js';

export const VIEW = 'gastos:view', MANAGE = 'gastos:manage';

export const NO_PERM = 'No tenés permiso para cargar gastos.';

export const LOCKED = 'Este gasto está en una factura: no se puede editar ni eliminar.';

// ---------------------------------------------------------------- funciones puras (apps/app/features/invoices/billing.test.mjs)
/**
 * Validación de un gasto por campo (los mismos textos en la demo y en la pantalla): { kind, description, date, amount, currency, fx, project, client }.
 * @param {any} x
 * @param {{ projects?: any[], baseCurrency?: string }} [options]
 * @returns {Record<string, string>}
 */
export function expenseFieldErrors(x, { projects = [], baseCurrency = 'ARS' } = {}) {
  const e = {};
  if (!LABELS.expenseKind[x.kind]) e.kind = 'Elegí el tipo de gasto.';
  const d = String(x.description || '').trim();
  if (d.length < 2) e.description = 'Escribí qué se pagó (al menos 2 caracteres).';
  else if (d.length > 200) e.description = 'La descripción es demasiado larga (máximo 200 caracteres).';
  if (!x.date) e.date = 'Elegí la fecha del gasto.';
  if (x.amount_cents == null || x.amount_cents === '') e.amount = 'Revisá el importe: escribilo con números (p. ej. 1.234,56).';
  else if (!(Number(x.amount_cents) > 0)) e.amount = 'El importe tiene que ser mayor a cero.';
  if (!/^[A-Z]{3}$/.test(x.currency || '')) e.currency = 'Elegí la moneda.';
  if (x.currency !== baseCurrency && !(Number(x.fx_rate) > 0)) e.fx = `Falta el tipo de cambio de ${x.currency} para esa fecha: cargalo a mano.`;
  if (x.project_id) {
    const p = projects.find(p => p.id === x.project_id);
    if (!p) e.project = 'El proyecto elegido ya no existe.';
    else if (x.client_id && p.client_id !== x.client_id) e.project = 'El proyecto no es de ese cliente.';
  }
  if (x.pass_through && !x.client_id) e.client = 'Un gasto pagado por cuenta del cliente necesita un cliente: elegí cuál.';
  else if (x.rebillable && !x.client_id) e.client = 'Para re-facturarlo, elegí a qué cliente.';
  return e;
}

/**
 * Totales de una lista de gastos: por moneda (sin mezclar) y convertidos a `to` con las cotizaciones del día de cada gasto.
 * Devuelve { byCurrency: [{ currency, cents }], converted, agency, passThrough, missing: [monedas sin cotización] }.
 * @param {any[]} list
 * @param {string} to
 * @param {{ rates?: any[], base?: string }} [options]
 */
export function expenseTotals(list, to, { rates = [], base = 'ARS' } = {}) {
  const m = new Map(); let converted = 0, agency = 0, passThrough = 0; const missing = new Set();
  for (const x of list) {
    const c = Number(x.amount_cents) || 0;
    m.set(x.currency, (m.get(x.currency) || 0) + c);
    const v = A.convert(c, x.currency, to, { rates, date: x.date, base });
    if (v == null) { missing.add(x.currency); continue; }
    converted += v; if (x.pass_through) passThrough += v; else agency += v;
  }
  const byCurrency = [...m].map(([currency, cents]) => ({ currency, cents })).sort((a, b) => b.cents - a.cents);
  return { byCurrency, converted, agency, passThrough, missing: [...missing] };
}

/** Filtros de la lista: «Quién lo paga». */
export const PASS = [{ key: '', label: 'Todos' }, { key: 'agency', label: 'De la agencia' }, { key: 'pass', label: 'Por cuenta del cliente' }];
/** Un único texto para la marca «pagado por cuenta del cliente» (checkbox, ayuda y página). */
export const PASS_HELP = 'Lo pagó la agencia por cuenta del cliente: no cuenta como costo ni ingreso. Marcá «Se le re-factura» si se lo vas a cobrar.';

/**
 * Los gastos que se muestran: del mes (AAAA-MM, o todos con ''), con los filtros y la búsqueda, del más nuevo al más viejo.
 * `text(x)` = lo que se busca además de descripción y proveedor (cliente, proyecto y tipo).
 * @template T
 * @param {T[]} list
 * @param {{ month?: string, q?: string, kind?: string, client?: string, project?: string, pass?: string }} [filters]
 * @param {(x: T) => string} [text]
 * @returns {T[]}
 */
export function filterExpenses(list, { month = '', q = '', kind = '', client = '', project = '', pass = '' } = {}, text = () => '') {
  const needle = q.trim().toLowerCase();
  return list.filter(x => {
    if (month && String(x.date).slice(0, 7) !== month) return false;
    if (kind && x.kind !== kind) return false;
    if (client && x.client_id !== client) return false;
    if (project && x.project_id !== project) return false;
    if (pass === 'pass' && !x.pass_through) return false;
    if (pass === 'agency' && x.pass_through) return false;
    return !needle || [x.description, x.supplier, text(x)].join(' ').toLowerCase().includes(needle);
  }).sort((a, b) => b.date.localeCompare(a.date) || String(b.created_at).localeCompare(String(a.created_at)));
}

const monthFmt = new Intl.DateTimeFormat('es-AR', { month: 'long', year: 'numeric', timeZone: 'UTC' });
/** «Noviembre 2026» para un mes AAAA-MM. */
export function monthName(month) { const t = monthFmt.format(A.dayNum(month + '-01') * 864e5).replace(' de ', ' '); return t[0].toUpperCase() + t.slice(1); }
/** Meses del selector: los últimos 12 desde `today`, los que tienen gastos y el elegido, del más nuevo al más viejo. */
export function monthOptions(list, today, selected = '') {
  const cur = today.slice(0, 7), set = new Set(list.map(x => String(x.date).slice(0, 7)));
  for (let i = 0; i < 12; i++) set.add(A.addMonths(cur + '-01', -i).slice(0, 7));
  if (selected) set.add(selected);
  return [...set].sort().reverse().map(key => ({ key, label: monthName(key) }));
}
/** El mes AAAA-MM corrido `n` meses. */
export const shiftMonth = (month, n) => A.addMonths(month + '-01', n).slice(0, 7);

const fxText = r => (r == null ? '' : String(r).replace('.', ','));
/** Borrador de un gasto nuevo: lo de la pantalla (importe y cambio como texto). */
export const newExpenseDraft = ({ date, currency, client_id = '', project_id = '' }) => ({ id: null, kind: 'freelancer', description: '', supplier: '', date, amount: '', currency, fx: '1', fxTouched: false,
  client_id, project_id, pass_through: false, rebillable: false, invoice_id: null, kindTouched: false });
/** Borrador para editar un gasto guardado. */
export const expenseDraft = x => ({ id: x.id, kind: x.kind, description: x.description, supplier: x.supplier || '', date: x.date,
  amount: ((Number(x.amount_cents) || 0) / 100).toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }), currency: x.currency,
  fx: fxText(x.fx_rate), fxTouched: true, client_id: x.client_id || '', project_id: x.project_id || '', pass_through: !!x.pass_through, rebillable: !!x.rebillable,
  invoice_id: x.invoice_id || null, kindTouched: true });
/** Tipo de cambio propuesto para el borrador: 1 en la moneda base; si no, la última cotización cargada a esa fecha. */
export const proposedFx = (draft, rates, base) => (draft.currency === base ? '1' : fxText(A.rateOn(rates, draft.currency, draft.date, base)));
/** La fila que se guarda, a partir del borrador. */
export const expenseRow = (d, base) => ({ id: d.id, kind: d.kind, description: d.description.trim(), supplier: d.supplier.trim() || null, date: d.date, amount_cents: A.toCents(d.amount), currency: d.currency,
  fx_rate: d.currency === base ? 1 : Number(String(d.fx).replace(',', '.')), client_id: d.client_id || null, project_id: d.project_id || null,
  pass_through: d.pass_through, rebillable: d.rebillable });
/** En la moneda base, lo que vale el borrador en otra moneda (o null si falta el importe o el cambio). */
export function draftConverted(d, base) {
  if (!d || d.currency === base) return null;
  const c = A.toCents(d.amount), r = Number(String(d.fx).replace(',', '.'));
  return c != null && r > 0 ? Math.round(c * r) : null;
}
/** Número de factura con cuatro dígitos («#0042»). */
const invNumber = n => '#' + String(n).padStart(4, '0');
/** Texto de la marca de un gasto re-facturado. */
export const invoiceText = inv => (!inv ? 'Re-facturado' : inv.number != null ? 'Re-facturado ' + invNumber(inv.number) : 'En un borrador');
/** Aviso de un gasto que ya está en una factura (borrador o emitida). */
export function lockText(inv, clientName) {
  if (!inv) return 'Este gasto ya está en una factura: no se puede editar ni eliminar.';
  if (inv.number == null) return `Este gasto está en el borrador de factura${clientName ? ' de ' + clientName : ''}: para editarlo, sacalo de ese borrador.`;
  return `Ya se re-facturó en la ${invNumber(inv.number)}: no se puede editar ni eliminar. Si hay que corregirlo, anulá esa factura primero.`;
}
export const lockButton = inv => (!inv ? 'Ver la factura' : inv.number == null ? 'Ver el borrador' : 'Ver factura ' + invNumber(inv.number));

// ---------------------------------------------------------------- acceso a datos
export const COLS = ['client_id', 'project_id', 'kind', 'description', 'supplier', 'date', 'amount_cents', 'currency', 'fx_rate', 'pass_through', 'rebillable'];
