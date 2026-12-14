// invoices: reglas, textos y datos que comparten la pantalla (apps/app/features/invoices/) y la demo. Sin red.
import * as A from '../../../core/src/agency.js';
import { cfg } from '../../../ui/src/core.js';

export const VIEW = 'facturacion:view', MANAGE = 'facturacion:manage';

export const NO_PERM = 'No tenés permiso para facturar.';

export const base = () => cfg.CURRENCY || 'ARS';

// ---------------------------------------------------------------- funciones puras (apps/app/features/invoices/billing.test.mjs)
/**
 * Comprobante y alícuota por defecto según la condición fiscal del cliente (y la de la agencia).
 * Exterior → E sin IVA. Agencia monotributista o exenta → C sin IVA. Agencia RI: cliente RI → A 21 %; monotributo, exento o consumidor final → B 21 %.
 */
export function defaultFiscal(clientTax, agencyTax = 'RI') {
  if (clientTax === 'EXTERIOR') return { fiscal_type: 'E', tax_pct: 0 };
  if (agencyTax === 'MONO' || agencyTax === 'EXENTO') return { fiscal_type: 'C', tax_pct: 0 };
  if (clientTax === 'RI') return { fiscal_type: 'A', tax_pct: 21 };
  return { fiscal_type: 'B', tax_pct: 21 };
}

const monthFmt = new Intl.DateTimeFormat('es-AR', { month: 'long', year: 'numeric', timeZone: 'UTC' });

/** '2026-11-01' → «noviembre 2026». */
export const periodLabel = p => p ? monthFmt.format(A.dayNum(p) * 864e5).replace(' de ', ' ') : '';

/** Descripción de la línea de fee de un retainer: «Social + Ads — noviembre 2026». */
export const feeDescription = (project, period) => `${project.name} — ${periodLabel(period)}`;

/** ¿Ese mes de ese proyecto ya tiene una línea de fee en una factura no anulada? */
export function isPeriodBilled(projectId, period, lines, invoices) {
  const st = new Map((invoices || []).map(i => [i.id, i.status]));
  return (lines || []).some(l => l.kind === 'fee' && l.project_id === projectId && l.period === period && st.has(l.invoice_id) && st.get(l.invoice_id) !== 'void');
}

/** Validación de un cobro por campo (los mismos textos que record_payment): { status, amount, date, fx }. */
export function paymentFieldErrors({ status, amount_cents, balance_cents, date, issue_date, fx_rate, currency, baseCurrency }) {
  const e = {};
  if (status !== 'issued') { e.status = status === 'paid' ? 'La factura ya está cobrada por completo.' : 'Solo se pueden registrar cobros de facturas emitidas.'; return e; }
  if (amount_cents == null || !(amount_cents > 0)) e.amount = 'El importe del cobro tiene que ser mayor a cero.';
  else if (amount_cents > balance_cents) e.amount = 'El cobro supera el saldo de la factura.';
  if (!date) e.date = 'Elegí la fecha del cobro.';
  else if (issue_date && date < issue_date) e.date = 'La fecha del cobro no puede ser anterior a la emisión de la factura.';
  if (currency !== baseCurrency && !(Number(fx_rate) > 0)) e.fx = `Falta el tipo de cambio de ${currency} del día del cobro: cargalo a mano.`;
  return e;
}

/**
 * Validación de un borrador por campo. Devuelve { client, currency, tax, due, lines, total, l<i>_description, l<i>_qty, l<i>_unit, l<i>_project, l<i>_month }
 * (solo las claves con error, en el orden en que se muestran). `draftError` devuelve el primer mensaje.
 */
export function draftFieldErrors(f, { issuing = false } = {}) {
  const e = {};
  if (!f.client_id) e.client = 'Elegí el cliente.';
  if (!/^[A-Z]{3}$/.test(f.currency || '')) e.currency = 'Elegí la moneda.';
  const tax = Number(f.tax_pct);
  if (!Number.isFinite(tax) || tax < 0 || tax > 100) e.tax = 'La alícuota de IVA tiene que estar entre 0 y 100.';
  if (f.issue_date && f.due_date && f.due_date < f.issue_date) e.due = 'El vencimiento no puede ser anterior a la emisión.';
  for (const [i, l] of (f.lines || []).entries()) {
    const n = `Línea ${i + 1}: `;
    if (!String(l.description || '').trim()) e[`l${i}_description`] = n + 'escribí la descripción.';
    if (l.quantity == null || !(l.quantity > 0)) e[`l${i}_qty`] = n + 'la cantidad tiene que ser mayor a cero.';
    if (l.unit_cents == null || l.unit_cents < 0) e[`l${i}_unit`] = n + 'revisá el precio unitario.';
    if (l.kind === 'fee' && !l.project_id) e[`l${i}_project`] = n + 'elegí el proyecto del mes facturado.';
    if (l.kind === 'fee' && !l.period) e[`l${i}_month`] = n + 'elegí el mes facturado.';
  }
  if (issuing) {
    if (!(f.lines || []).length) e.lines = 'Agregá al menos una línea antes de emitir.';
    else if (!(A.invoiceTotals(f.lines, f.tax_pct).total_cents > 0)) e.total = 'El total tiene que ser mayor a cero para emitir.';
  }
  return e;
}

/**
 * Errores de la ficha de una entidad facturadora, por campo: { name, cuit, gross_income, activity_start }. El CUIT es opcional pero, si está, tiene que
 * ser válido. Ingresos Brutos (hasta 40 caracteres) e inicio de actividades (no futuro: `today` en AAAA-MM-DD; sin `today` no se compara) son opcionales,
 * con las mismas reglas que en Configuración (`issuerDataErrors` de agency.js).
 */
export function entityErrors(e, today = null) {
  const r = {}, d = e.activity_start;
  if (!String(e.name || '').trim()) r.name = 'Poné un nombre para reconocerla (por ejemplo «Norte SRL»).';
  if (String(e.cuit || '').trim() && !A.validCuit(e.cuit)) r.cuit = 'El CUIT no es válido: revisá los 11 números (el último es el dígito verificador).';
  if (String(e.gross_income ?? '').trim().length > 40) r.gross_income = 'Ingresos Brutos admite hasta 40 caracteres: poné el número o «Exento».';
  if (d != null && d !== '') {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || Number.isNaN(Date.parse(d + 'T00:00:00Z')) || d < '1900-01-01') r.activity_start = 'La fecha de inicio de actividades no es válida.';
    else if (today && d > today) r.activity_start = 'El inicio de actividades no puede ser una fecha futura.';
  }
  return r;
}

/** Mismo (proyecto, mes) de fee repetido dentro de una factura. */
export function duplicatedPeriod(lines) {
  const seen = new Set();
  for (const l of lines || []) if (l.kind === 'fee' && l.project_id && l.period) { const k = l.project_id + '|' + l.period; if (seen.has(k)) return l; seen.add(k); }
  return null;
}

/**
 * Estado fiscal en ARCA de una factura: { key, label, tone, doc, nc }.
 *   na (sin comprobante fiscal o borrador) · manual (CAE cargado a mano) · none (sin emitir en ARCA) · pending · authorized · rejected · error.
 */
export function arcaState(inv, docs = []) {
  const doc = (docs || []).find(d => d.invoice_id === inv?.id && d.kind === 'invoice') || null;
  const nc = (docs || []).find(d => d.invoice_id === inv?.id && d.kind === 'credit_note') || null;
  const out = (key, label, tone) => ({ key, label, tone, doc, nc });
  if (!inv || inv.fiscal_type === 'none' || inv.status === 'draft') return out('na', '', '');
  if (doc?.status === 'authorized') return out('authorized', doc.environment === 'produccion' ? 'Emitida en ARCA' : 'Emitida en ARCA (prueba)', doc.environment === 'produccion' ? 'ok' : 'accent');
  if (doc?.status === 'pending') return out('pending', 'Emitiendo en ARCA…', 'accent');
  if (doc?.status === 'rejected') return out('rejected', 'Rechazada por ARCA', 'bad');
  if (doc?.status === 'error') return out('error', doc.cbte_nro ? 'Sin confirmar en ARCA' : 'Error al emitir en ARCA', 'bad');
  if (inv.cae) return out('manual', 'CAE cargado a mano', '');
  return out('none', 'Sin emitir en ARCA', 'muted');
}

/** Punto de venta con el que una factura pide el CAE: la Factura E usa el de exportación del emisor; A, B y C, el de siempre. null si falta. */
export const arcaPosFor = (inv, config) => (inv?.fiscal_type === 'E' ? config?.export_point_of_sale : config?.point_of_sale) || null;

/** ¿El error dice que falta una columna? (Postgres 42703, PostgREST PGRST204): hay una migración sin aplicar. */
export const isMissingColumn = e => ['42703', 'PGRST204'].includes(e?.code);

/** ¿La anulación de esta factura exige nota de crédito? (CAE de producción) */
export const needsCreditNote = st => st.key === 'authorized' && st.doc?.environment === 'produccion' && st.nc?.status !== 'authorized';

/** Validación de la configuración de ARCA de un emisor: { point_of_sale, export_point_of_sale, environment }. El punto de venta de exportación es opcional. */
export function arcaConfigErrors(f) {
  const e = {}, pos = Number(String(f.point_of_sale ?? '').trim()), xs = String(f.export_point_of_sale ?? '').trim(), xpos = Number(xs);
  if (!Number.isInteger(pos) || pos < 1 || pos > 99998) e.point_of_sale = 'El punto de venta es un número entre 1 y 99998 (el de «Factura electrónica - Web Services» en ARCA).';
  if (xs && (!/^\d+$/.test(xs) || xpos < 1 || xpos > 99998)) e.export_point_of_sale = 'El punto de venta de exportación es un número entre 1 y 99998 (el de «Comprobantes de Exportación - Web Services» en ARCA). Dejalo vacío si no emitís Factura E.';
  else if (xs && xpos === pos) e.export_point_of_sale = 'El punto de venta de exportación tiene que ser distinto del de las facturas A, B y C: en ARCA son dos puntos de venta de tipos diferentes.';
  if (!['homologacion', 'produccion'].includes(f.environment)) e.environment = 'Elegí el ambiente.';
  return e;
}

export const LINE_COLS = ['description', 'quantity', 'unit_cents', 'project_id', 'period', 'expense_id', 'kind'];

export const headOf = f => ({ client_id: f.client_id, billing_entity_id: f.billing_entity_id || null, currency: f.currency, fiscal_type: f.fiscal_type, tax_pct: Number(f.tax_pct) || 0, issue_date: f.issue_date || null,
  due_date: f.due_date || null, notes: f.notes?.trim() || null, fiscal_number: f.fiscal_number?.trim() || null, cae: f.cae?.trim() || null });
