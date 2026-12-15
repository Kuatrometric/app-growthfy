// crm: reglas, textos y datos que comparten la pantalla (apps/app/features/crm/) y la demo. Sin red.
import * as A from '../../../core/src/agency.js';
import { LABELS } from '../runtime.js';
import { textOrNull } from '../../../core/src/text.js';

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

// ---------------------------------------------------------------- pantalla (Alpine y React; tests en apps/app/features/crm/crm.test.mjs)
export const STALE_DAYS = 14;

/** Posición (double precision) para dejar una tarjeta entre `prev` y `next` (cualquiera puede faltar). */
export function positionBetween(prev, next) {
  const a = prev?.position, b = next?.position;
  if (a == null && b == null) return 0;
  if (a == null) return b - 1;
  if (b == null) return a + 1;
  return (a + b) / 2;
}
/** Motivo de pérdida tal como se guarda: «precio» o «precio: eligieron un freelancer». */
export function composeLostReason(code, detail) {
  const c = String(code || '').trim(), d = String(detail || '').trim();
  if (!c) return d || null;
  return d ? `${c}: ${d}` : c;
}
/** Al revés: { code, detail, label } para mostrar. */
export function parseLostReason(v) {
  const s = String(v || '').trim(); if (!s) return { code: '', detail: '', label: '' };
  const i = s.indexOf(':'), head = (i >= 0 ? s.slice(0, i) : s).trim(), rest = i >= 0 ? s.slice(i + 1).trim() : '';
  if (REASONS.includes(head)) return { code: head, detail: rest, label: LABELS.lostReason[head] + (rest ? ' · ' + rest : '') };
  return { code: 'otro', detail: s, label: s };
}
/** Fila de `deal` lista para guardar a partir del formulario (sin etapa: la etapa se cambia con move_deal). */
export function normalizeDeal(d) {
  const value = typeof d.value_cents === 'number' ? d.value_cents : A.toCents(d.value);
  const prob = d.probability === '' || d.probability == null ? null : Number(d.probability);
  return {
    title: textOrNull(d.title), client_id: d.client_id || null, company_name: textOrNull(d.company_name), contact_name: textOrNull(d.contact_name),
    contact_email: textOrNull(d.contact_email)?.toLowerCase() || null, contact_phone: textOrNull(d.contact_phone), source: d.source || 'other',
    value_cents: value == null ? 0 : value, currency: (textOrNull(d.currency) || 'USD').toUpperCase(), value_kind: d.value_kind || 'monthly',
    probability: prob, expected_close_on: d.expected_close_on || null, owner_id: d.owner_id || null, notes: textOrNull(d.notes),
  };
}
/** Días sin actividad (last_activity_at o, si no hay, created_at). */
export function idleDays(deal, today) {
  const last = String(deal.last_activity_at || deal.created_at || today).slice(0, 10);
  return Math.max(0, A.dayNum(today) - A.dayNum(last));
}
/** ¿Abierta y sin actividad hace más de 14 días? (regla deal_stale) */
export const isStale = (deal, today) => A.isOpenDeal(deal) && idleDays(deal, today) > STALE_DAYS;
/** ¿Abierta con la fecha de cierre pasada? (regla deal_close_overdue) */
export const isCloseOverdue = (deal, today) => A.isOpenDeal(deal) && !!deal.expected_close_on && deal.expected_close_on < today;
const fold = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
/** ¿Coincide con la búsqueda? (título, empresa, cliente, contacto o su email) */
export function matchDeal(d, q, clientName = '') {
  q = fold(q).trim(); if (!q) return true;
  return [d.title, d.company_name, clientName, d.contact_name, d.contact_email].some(v => fold(v).includes(q));
}
/**
 * Monedas de las oportunidades que no se pueden convertir a `currency` en `date`.
 * @param {any[]} deals @param {string} currency @param {{ rates?: any[], base?: string, date: string }} fx
 */
export function missingCurrencies(deals, currency, { rates = [], base = 'ARS', date }) {
  return [...new Set(deals.map(d => d.currency))].filter(c => c && A.convert(100, c, currency, { rates, date, base }) == null).sort();
}
/**
 * KPIs de la franja superior, en `currency`. Lo mensual y lo puntual van siempre separados (nunca se suman: US$ 1.800/mes no es lo mismo que US$ 1.800 una vez).
 * Ganadas y perdidas cuentan aunque estén archivadas (la misma regla que Reportes); la ventana es explícita: `window_days` días hasta hoy.
 */
export const WIN_WINDOW_DAYS = 90;
/** @param {any[]} deals @param {string} currency @param {{ rates?: any[], base?: string, today: string }} fx */
export function pipelineKpis(deals, currency, { rates = [], base = 'ARS', today }) {
  const ctx = { rates, base, today };
  const foreign = d => d.currency && d.currency !== currency;
  const open = A.pipelineStats(deals, currency, ctx);
  const month = A.pipelineStats(deals, currency, { ...ctx, from: A.periodOf(today), to: today });
  const win = A.pipelineStats(deals, currency, { ...ctx, from: A.addDays(today, -WIN_WINDOW_DAYS), to: today });
  return {
    open_count: open.open_count, open_monthly_cents: open.open_monthly_cents, open_one_off_cents: open.open_one_off_cents,
    weighted_monthly_cents: open.weighted_monthly_cents, weighted_one_off_cents: open.weighted_one_off_cents,
    won_month_monthly_cents: month.won_monthly_cents, won_month_one_off_cents: month.won_one_off_cents, won_month_count: month.won_count,
    win_rate_pct: win.win_rate_pct, won_90: win.won_count, closed_90: win.won_count + win.lost_count, avg_days_to_close: win.avg_days_to_close,
    window_days: WIN_WINDOW_DAYS, window_from: A.addDays(today, -WIN_WINDOW_DAYS),
    missing_fx: open.missing_fx || month.missing_fx || win.missing_fx,
    // «≈» delante de las cifras que suman montos convertidos de otra moneda (igual que el total de cada columna)
    open_approx: deals.some(d => A.isOpenDeal(d) && foreign(d)),
    won_month_approx: deals.some(d => d.stage === 'won' && foreign(d) && String(d.won_at || '').slice(0, 10) >= A.periodOf(today) && String(d.won_at || '').slice(0, 10) <= today),
  };
}
/**
 * Total de una columna: cantidad, valor mensual y puntual por separado y ponderado (los cerrados: solo valor). `approx`: hay montos convertidos de otra moneda.
 * @param {any[]} list @param {string} stage @param {string} currency @param {{ rates?: any[], base?: string, today: string }} fx
 */
export function columnStats(list, stage, currency, { rates = [], base = 'ARS', today }) {
  const approx = list.some(d => d.currency && d.currency !== currency);
  if (OPEN_STAGES.includes(stage)) {
    const s = A.pipelineStats(list, currency, { rates, base, today });
    return { count: list.length, monthly_cents: s.open_monthly_cents, one_off_cents: s.open_one_off_cents, weighted_monthly_cents: s.weighted_monthly_cents,
      weighted_one_off_cents: s.weighted_one_off_cents, approx, missing_fx: s.missing_fx };
  }
  let missing_fx = false;
  const sumKind = one => A.sum(list.filter(d => (d.value_kind === 'one_off') === one), d => { const v = A.convert(Number(d.value_cents) || 0, d.currency, currency, { rates, date: today, base }); if (v == null) { missing_fx = true; return 0; } return v; });
  return { count: list.length, monthly_cents: sumKind(false), one_off_cents: sumKind(true), weighted_monthly_cents: null, weighted_one_off_cents: null, approx, missing_fx };
}
/**
 * Lo que dice la propuesta vigente de la oportunidad frente a su valor estimado. Devuelve null si no hay propuesta vigente o coinciden.
 * La oportunidad guarda un solo valor (mensual o única vez): se propone el mensual y, si no hay, el de única vez. Ignora las rechazadas y las vencidas.
 */
export function proposalValueDiff(deal, proposals, today) {
  if (!deal || !A.isOpenDeal(deal) && deal.stage !== 'won') return null;
  const list = (proposals || []).filter(p => p.deal_id === deal.id && ['draft', 'sent', 'viewed', 'accepted'].includes(A.proposalDisplayStatus(p, today)))
    .sort((a, b) => (b.number || 0) - (a.number || 0));
  const p = list[0]; if (!p) return null;
  const monthly = Number(p.monthly_cents) || 0, oneOff = Number(p.one_off_cents) || 0;
  if (!monthly && !oneOff) return null;
  const kind = monthly ? 'monthly' : 'one_off', cents = monthly || oneOff;
  const same = p.currency === deal.currency && deal.value_kind === kind && Number(deal.value_cents) === cents;
  if (same) return null;
  return { proposal: p, value_cents: cents, value_kind: kind, currency: p.currency, monthly_cents: monthly, one_off_cents: oneOff, drops_one_off: !!(monthly && oneOff) };
}
/** Totales por moneda original de una lista de oportunidades: [{ currency, monthly_cents, one_off_cents }] (solo las que no están en `currency`). */
export function foreignTotals(list, currency) {
  const m = new Map();
  for (const d of list) {
    if (!d.currency || d.currency === currency) continue;
    const g = m.get(d.currency) || { currency: d.currency, monthly_cents: 0, one_off_cents: 0 };
    g[d.value_kind === 'one_off' ? 'one_off_cents' : 'monthly_cents'] += Number(d.value_cents) || 0; m.set(d.currency, g);
  }
  return [...m.values()];
}


/** Fecha y hora local para un `<input type="datetime-local">`. */
export const localInput = (d = new Date()) => { const p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`; };
/** Centavos como texto editable en el idioma de la agencia («1.800» o «1.800,5»). */
export function centsToInput(c, locale = 'es-AR') {
  if (c == null) return '';
  try { return new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format((Number(c) || 0) / 100); } catch { return String((Number(c) || 0) / 100); }
}
/**
 * Formulario vacío de una oportunidad nueva.
 * @param {{ currency?: string, ownerId?: string }} [defaults]
 * @param {Record<string, any>} [extra]
 */
export const blankDraft = ({ currency = 'USD', ownerId = '' } = {}, extra = {}) => ({ title: '', client_id: '', company_name: '', contact_name: '', contact_email: '', contact_phone: '',
  source: 'referral', stage: 'lead', value: '', currency, value_kind: 'monthly', probability: A.STAGE_PROBABILITY.lead, expected_close_on: '', owner_id: ownerId, notes: '', ...extra });
/** Formulario de una oportunidad que ya existe. */
export const draftOf = (d, locale = 'es-AR') => ({ title: d.title || '', client_id: d.client_id || '', company_name: d.company_name || '', contact_name: d.contact_name || '',
  contact_email: d.contact_email || '', contact_phone: d.contact_phone || '', source: d.source || 'other', stage: d.stage, value: centsToInput(d.value_cents, locale),
  currency: d.currency || 'USD', value_kind: d.value_kind || 'monthly', probability: d.probability ?? A.STAGE_PROBABILITY[d.stage], expected_close_on: d.expected_close_on || '',
  owner_id: d.owner_id || '', notes: d.notes || '' });
export const EMPTY_FILTERS = () => ({ q: '', owner: '', source: '', kind: '', archived: false });
