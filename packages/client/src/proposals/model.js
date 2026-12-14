// proposals: reglas, textos y datos que comparten la pantalla (apps/app/features/proposals/) y la demo. Sin red.
import * as A from '../../../core/src/agency.js';

export const VIEW = 'crm:view', MANAGE = 'crm:manage';

export const NO_PERM = 'No tenés permiso para gestionar propuestas.';

/** Problema de un ítem (ya parseado: quantity/unit_cents/hours_minutes son número, null = vacío, NaN = no se entiende): { field, message } o null. */
export function itemIssue(it, i) {
  const n = `Ítem ${i + 1}: `, title = String(it.title || '').trim(), bad = (field, message) => ({ field, message: n + message });
  if (!['retainer', 'one_off'].includes(it.kind)) return bad('kind', 'elegí si es mensual o puntual.');
  if (title.length < 2) return bad('title', 'escribí el título (al menos 2 caracteres).');
  if (title.length > 200) return bad('title', 'el título puede tener hasta 200 caracteres.');
  if (it.quantity == null || Number.isNaN(it.quantity) || !(it.quantity > 0)) return bad('qty', 'la cantidad tiene que ser mayor a cero.');
  if (it.unit_cents == null || Number.isNaN(it.unit_cents) || it.unit_cents < 0) return bad('unit', 'revisá el precio unitario.');
  if (Number.isNaN(it.hours_minutes) || (it.hours_minutes != null && it.hours_minutes < 0)) return bad('hours', 'revisá las horas (por ejemplo 40 o 40:30).');
  if (it.kind === 'retainer') {
    if (it.rollover !== 'none' && !it.hours_minutes) return bad('hours', 'para pasar horas al mes siguiente, indicá las horas incluidas por mes.');
    if (it.adjust_index !== 'none' && !(Number.isInteger(it.adjust_every_months) && it.adjust_every_months >= 1 && it.adjust_every_months <= 24))
      return bad('every', 'indicá cada cuántos meses se ajusta el fee (de 1 a 24).');
    if (it.duration_months != null && !(Number.isInteger(it.duration_months) && it.duration_months >= 1 && it.duration_months <= 60))
      return bad('duration', 'la permanencia mínima va de 1 a 60 meses.');
  }
  return null;
}

/** Todos los problemas del borrador, en el orden de la pantalla: [{ field, message, index? }]. `sending` agrega las reglas de envío. */
export function proposalIssues(f, { sending = false, today } = {}) {
  const out = [], add = (field, message, index) => out.push(index == null ? { field, message } : { field, message, index });
  const title = String(f.title || '').trim();
  if (title.length < 2) add('title', 'Escribí el título de la propuesta (al menos 2 caracteres).');
  else if (title.length > 200) add('title', 'El título puede tener hasta 200 caracteres.');
  if (!/^[A-Z]{3}$/.test(f.currency || '')) add('currency', 'Elegí la moneda.');
  const tax = Number(f.tax_pct);
  if (f.tax_pct === '' || f.tax_pct == null || !Number.isFinite(tax) || tax < 0 || tax > 100) add('tax', 'El IVA tiene que estar entre 0 y 100 %.');
  if (sending && f.valid_until && today && f.valid_until < today) add('valid_until', 'La fecha de validez ya pasó: elegí una nueva.');
  for (const [i, it] of (f.items || []).entries()) { const e = itemIssue(it, i); if (e) add(e.field, e.message, i); }
  if (sending) {
    if (!(f.items || []).length) add('items', 'Agregá al menos un ítem antes de enviar.');
    else if (!out.some(x => x.index != null)) {
      const t = A.proposalTotals(f.items);
      if (!(t.monthly_cents + t.one_off_cents > 0)) add('unit', 'El total de la propuesta tiene que ser mayor a cero para enviarla.', 0);
    }
  }
  return out;
}

/** Link vigente de una propuesta: el más nuevo sin revocar y sin vencer. */
export function activeLink(links, proposalId, nowTs = new Date().toISOString()) {
  return (links || []).filter(l => l.kind === 'proposal' && l.proposal_id === proposalId && !l.revoked_at && (!l.expires_at || l.expires_at > nowTs))
    .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))[0] || null;
}

export const linkExpiry = validUntil => (validUntil ? validUntil + 'T23:59:59.000Z' : null);

// ---------------------------------------------------------------- acceso a datos
export const ITEM_COLS = ['position', 'kind', 'title', 'description', 'quantity', 'unit_cents', 'amount_cents', 'hours_minutes', 'rollover', 'adjust_index', 'adjust_every_months', 'duration_months'];

export const headOf = f => ({ title: f.title.trim(), deal_id: f.deal_id || null, client_id: f.client_id || null, currency: f.currency, valid_until: f.valid_until || null,
  tax_pct: Number(f.tax_pct) || 0, intro: f.intro?.trim() || null, terms: f.terms?.trim() || null, ...A.proposalTotals(f.items) });
