// expenses: reglas, textos y datos que comparten la pantalla (apps/app/features/expenses/) y la demo. Sin red.
import { LABELS } from '../../../ui/src/core.js';

export const VIEW = 'gastos:view', MANAGE = 'gastos:manage';

export const NO_PERM = 'No tenés permiso para cargar gastos.';

export const LOCKED = 'Este gasto está en una factura: no se puede editar ni eliminar.';

// ---------------------------------------------------------------- funciones puras (apps/app/features/invoices/billing.test.mjs)
/** Validación de un gasto por campo (los mismos textos en la demo y en la pantalla): { kind, description, date, amount, currency, fx, project, client }. */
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

// ---------------------------------------------------------------- acceso a datos
export const COLS = ['client_id', 'project_id', 'kind', 'description', 'supplier', 'date', 'amount_cents', 'currency', 'fx_rate', 'pass_through', 'rebillable'];
