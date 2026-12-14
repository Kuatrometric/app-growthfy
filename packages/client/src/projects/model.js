// projects: reglas, textos y datos que comparten la pantalla (apps/app/features/projects/) y la demo. Sin red.
import * as A from '../../../core/src/agency.js';

export const VIEW = 'proyectos:view', EDIT = 'proyectos:edit', MANAGE = 'proyectos:manage', FEES = 'proyectos:fees';

export const { PROJECT_COLS, withMoney, stripMoney } = A;

const KINDS = ['retainer', 'one_off'], STATUSES = ['active', 'paused', 'done', 'cancelled'], PRICINGS = ['fixed', 'hourly', 'capped'];

const ROLLOVERS = ['none', 'next_month', 'capped'], ADJUSTS = ['none', 'ipc', 'usd', 'fixed_pct'];

export const NAME_MIN = 2, NAME_MAX = 160;   // 160: el máximo de la base (project_name_len) y del MCP; con menos, un proyecto creado por el MCP no se podía editar

const pad = n => String(n).padStart(2, '0');

/** Fecha desplazada n meses conservando el día (31 ene + 1 → 28/29 feb). */
export function addMonthsDate(d, n) {
  const day = Number(String(d).slice(8, 10)) || 1, p = A.addMonths(A.periodOf(d), n);
  return p.slice(0, 8) + pad(Math.min(day, A.daysInPeriod(p)));
}

/** Próxima fecha de ajuste después de aplicar uno que vale desde `effectiveOn`: corre next_adjust_on cada adjust_every_months. */
export function nextAdjustAfter(p, effectiveOn) {
  const every = Number(p.adjust_every_months) || 0;
  if (!every || !p.adjust_index || p.adjust_index === 'none') return p.next_adjust_on ?? null;
  let next = addMonthsDate(p.next_adjust_on || effectiveOn, every);
  while (next <= effectiveOn) next = addMonthsDate(next, every);
  return next;
}

/** Reglas del proyecto (las mismas que la base). Recibe la fila con centavos y minutos. Devuelve '' o el texto del error.
 *  `feeOptional`: al editar no se exige fee ni precio si el proyecto ya no lo tenía o si el fee no se toca (el de un mensual cambia con
 *  Ajustes de fee). La base acepta 0 y el MCP (create_project) crea proyectos sin fee: sin esto, esos proyectos no se podían editar. */
export function validateProject(r, { skipContract = false, internal = false, feeOptional = false } = {}) {
  const name = String(r.name ?? '').trim();
  if (!r.client_id) return 'Elegí el cliente.';
  if (name.length < NAME_MIN) return `El nombre necesita al menos ${NAME_MIN} caracteres.`;
  if (name.length > NAME_MAX) return `El nombre puede tener hasta ${NAME_MAX} caracteres.`;
  if (!KINDS.includes(r.kind)) return 'Elegí si es un proyecto mensual o puntual.';
  if (!STATUSES.includes(r.status)) return 'El estado no es válido.';
  if (!/^[A-Z]{3}$/.test(r.currency || '')) return 'Elegí la moneda.';
  if (!r.start_on) return 'Elegí la fecha de inicio.';
  if (r.end_on && r.end_on < r.start_on) return 'La fecha de fin no puede ser anterior al inicio.';
  if (['done', 'cancelled'].includes(r.status) && !r.end_on) return 'Para terminar o cancelar el proyecto indicá la fecha de fin.';
  const hours = r.hours_budget_minutes, fee = Number(r.fee_cents) || 0, rate = Number(r.hourly_rate_cents) || 0;
  if (hours != null && (!Number.isInteger(hours) || hours < 0)) return 'Las horas tienen que ser un número positivo.';
  if (fee < 0 || rate < 0) return 'Los montos no pueden ser negativos.';
  if (r.kind === 'retainer') {
    if (r.pricing !== 'fixed') return 'Un proyecto mensual siempre tiene fee fijo.';
    if (fee <= 0 && !feeOptional) return 'Escribí el fee mensual.';
    if (skipContract) return '';   // cambiar el estado (pausar, terminar, archivar) no revalida rollover ni ajuste: docs/DATA-MODEL.md → «Pausar un proyecto»
    if (!ROLLOVERS.includes(r.rollover)) return 'Elegí qué pasa con las horas que no se usan.';
    if (r.rollover !== 'none' && !hours) return 'Para pasar horas al mes siguiente, indicá las horas incluidas por mes.';
    if (r.rollover === 'capped' && !(Number(r.rollover_cap_minutes) > 0)) return 'Indicá el tope de horas que pasan al mes siguiente.';
    if (!ADJUSTS.includes(r.adjust_index)) return 'Elegí cómo se ajusta el fee.';
    if (r.adjust_index !== 'none') {
      if (!(Number.isInteger(Number(r.adjust_every_months)) && Number(r.adjust_every_months) >= 1 && Number(r.adjust_every_months) <= 24)) return 'Indicá cada cuántos meses se ajusta el fee (de 1 a 24).';
      if (!r.next_adjust_on) return 'Indicá la fecha del próximo ajuste.';
      if (r.adjust_index === 'fixed_pct' && !(Number(r.adjust_pct) > 0 && Number(r.adjust_pct) <= 1000)) return 'Indicá el porcentaje de ajuste (mayor que 0).';
    }
  } else {
    if (!PRICINGS.includes(r.pricing)) return 'Elegí cómo se cobra el proyecto.';
    if (internal) return '';   // horas internas: no se cobra, no lleva precio ni tarifa
    if (r.pricing === 'fixed' && fee <= 0 && !feeOptional) return 'Escribí el precio total del proyecto.';
    if (r.pricing !== 'fixed' && rate <= 0) return 'Escribí la tarifa por hora.';
    if (r.pricing === 'capped' && !hours) return 'Indicá el tope de horas.';
  }
  return '';
}

/** Entregable pactado ({ name, quantity }): '' o el texto del error (las mismas reglas que la base). */
export function validateDeliverable(r) {
  const name = String(r?.name ?? '').trim();
  if (!name) return 'Escribí qué se entrega (por ejemplo «Posteos»).';
  if (name.length > 120) return 'El nombre puede tener hasta 120 caracteres.';
  if (!(Number.isInteger(r.quantity) && r.quantity >= 1 && r.quantity <= 9999)) return 'La cantidad tiene que ser un número entre 1 y 9.999.';
  return '';
}

/** Al editar, ¿se puede guardar sin fee? Sí si el patch no toca el fee o si el proyecto ya estaba sin fee (lo dejó así el MCP); no si se lo sacan. */
export const editFeeOptional = (cur, patch) => !('fee_cents' in (patch || {})) || !(Number(cur?.fee_cents) > 0);

/** Limpia los campos que no aplican al tipo y a la modalidad (así la base no guarda datos contradictorios). */
export function normalizeProject(r) {
  const x = { ...r, name: String(r.name ?? '').trim() };
  if (x.kind === 'retainer') {
    Object.assign(x, { pricing: 'fixed', hourly_rate_cents: null });
    if (x.rollover !== 'capped') x.rollover_cap_minutes = null;
    if (x.adjust_index === 'none') Object.assign(x, { adjust_every_months: null, adjust_pct: null, next_adjust_on: null });
    else if (x.adjust_index !== 'fixed_pct') x.adjust_pct = null;
  } else {
    Object.assign(x, { rollover: 'none', rollover_cap_minutes: null, adjust_index: 'none', adjust_every_months: null, adjust_pct: null, next_adjust_on: null });
    if (x.pricing === 'fixed') x.hourly_rate_cents = null;
    else x.fee_cents = 0;
  }
  return x;
}

export const monthName = per => new Intl.DateTimeFormat('es-AR', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(A.dayNum(per) * 864e5);
