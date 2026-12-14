// crm: reglas, textos y datos que comparten la pantalla (apps/app/features/crm/) y la demo. Sin red.
import * as A from '../../../core/src/agency.js';
import { LABELS } from '../../../ui/src/core.js';

export const VIEW = 'crm:view', MANAGE = 'crm:manage';

export const NO_EDIT = 'No tenés permiso para editar oportunidades.';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const OPEN_STAGES = ['lead', 'qualified', 'proposal', 'negotiation'];

export const CLOSED_STAGES = ['won', 'lost'];

export const STAGES = [...OPEN_STAGES, ...CLOSED_STAGES];

export const SOURCES = Object.keys(LABELS.dealSource), KINDS = Object.keys(LABELS.valueKind), REASONS = Object.keys(LABELS.lostReason);

export const ACT_KINDS = Object.keys(LABELS.activityKind);

/** Probabilidad al cambiar de etapa: ganado 100, perdido 0; si nunca se tocó (igual a la de su etapa), la de la etapa nueva. */
export function probabilityFor(deal, stage) {
  if (stage === 'won' || stage === 'lost') return A.STAGE_PROBABILITY[stage];
  const p = Number(deal?.probability);
  const untouched = !Number.isFinite(p) || p === A.STAGE_PROBABILITY[deal?.stage];
  return untouched ? A.STAGE_PROBABILITY[stage] : p;
}

/** Cambios que aplica move_deal: etapa, orden, probabilidad y fechas de cierre. */
export function movePatch(deal, stage, position, lostReason, now = new Date().toISOString()) {
  const p = { stage, position, probability: probabilityFor(deal, stage) };
  if (stage === 'won') Object.assign(p, { won_at: deal.stage === 'won' && deal.won_at ? deal.won_at : now, lost_at: null, lost_reason: null });
  else if (stage === 'lost') Object.assign(p, { lost_at: deal.stage === 'lost' && deal.lost_at ? deal.lost_at : now, won_at: null, lost_reason: String(lostReason).trim() });
  else Object.assign(p, { won_at: null, lost_at: null, lost_reason: null });
  return p;
}

/** Todos los problemas de una fila normalizada, en el orden de la pantalla: [{ field, message }]. */
export function dealIssues(r) {
  const out = [], add = (field, message) => out.push({ field, message });
  if (!r.title || r.title.length < 2) add('title', 'Escribí el título de la oportunidad (al menos 2 caracteres).');
  else if (r.title.length > 200) add('title', 'El título puede tener hasta 200 caracteres.');
  if (!r.client_id && !r.company_name) add('company_name', 'Elegí un cliente existente o escribí el nombre de la empresa.');
  else if (r.company_name && r.company_name.length > 160) add('company_name', 'El nombre de la empresa puede tener hasta 160 caracteres.');
  if (r.contact_name && r.contact_name.length > 120) add('contact_name', 'El nombre del contacto puede tener hasta 120 caracteres.');
  if (r.contact_email && !EMAIL.test(r.contact_email)) add('contact_email', 'Revisá el email: tiene que ser como nombre@empresa.com.');
  if (r.contact_phone && r.contact_phone.replace(/\D/g, '').length < 6) add('contact_phone', 'Revisá el teléfono: tiene muy pocos dígitos.');
  if (!SOURCES.includes(r.source)) add('source', 'Elegí de dónde vino la oportunidad.');
  if (!Number.isInteger(r.value_cents) || r.value_cents < 0) add('value', 'El valor tiene que ser un número mayor o igual a 0.');
  if (!/^[A-Z]{3}$/.test(r.currency || '')) add('currency', 'Elegí la moneda.');
  if (!KINDS.includes(r.value_kind)) add('value_kind', 'Elegí si el valor es mensual o puntual.');
  if (r.probability == null || !Number.isInteger(r.probability) || r.probability < 0 || r.probability > 100) add('probability', 'La probabilidad va de 0 a 100 (número entero).');
  if (r.notes && r.notes.length > 4000) add('notes', 'Las notas pueden tener hasta 4000 caracteres.');
  return out;
}

/** Valida una fila normalizada. Devuelve el primer problema { field, message } o null. */
export const validateDeal = r => dealIssues(r)[0] || null;

export function validateDealActivity(a, now = Date.now()) {
  const body = String(a.body ?? '').trim();
  if (!ACT_KINDS.includes(a.kind)) return 'Elegí el tipo de registro.';
  if (!body) return 'Escribí qué pasó (un resumen alcanza).';
  if (body.length > 4000) return 'El registro puede tener hasta 4000 caracteres.';
  const t = Date.parse(a.happened_at);
  if (!Number.isFinite(t)) return 'Revisá la fecha y la hora.';
  if (t > now + 5 * 60e3) return 'La fecha no puede ser futura.';
  return '';
}
