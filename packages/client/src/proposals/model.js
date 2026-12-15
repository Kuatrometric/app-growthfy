// proposals: reglas, textos y datos que comparten la pantalla (apps/app/features/proposals/) y la demo. Sin red.
import * as A from '../../../core/src/agency.js';
import { taxBreakdown } from '../../../core/src/proposals.js';
import { createFormat } from '../../../core/src/format.js';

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
/** @param {any} f @param {{ sending?: boolean, today?: string }} [opts] @returns {{ field: string, message: string, index?: number }[]} */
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

// ---------------------------------------------------------------- pantalla (Alpine y React)
// Lo que formatea recibe `fmt` (packages/core/src/format.js → createFormat), el de la agencia; sin él, el formato de base (es-AR).
const BASE = createFormat();

export const SEGMENTS = [{ key: 'active', label: 'Activas' }, { key: 'accepted', label: 'Aceptadas' }, { key: 'closed', label: 'Rechazadas y vencidas' }, { key: 'all', label: 'Todas' }];
export const STATUS_CLS = { draft: 'muted', sent: 'info', viewed: 'info', accepted: 'ok', rejected: 'bad', expired: 'warn' };
export const ROLLOVER_SHORT = { none: 'Se pierden', next_month: 'Pasan al mes siguiente', capped: 'Pasan, con tope' };
export const ROLLOVERS = ['none', 'next_month', 'capped'], ADJUSTS = ['none', 'ipc', 'usd', 'fixed_pct'];

/** Ítem listo para guardar: limpia los campos que no aplican al tipo y calcula el importe. */
export function normalizeItem(it, position) {
  const retainer = it.kind === 'retainer';
  const adjust = retainer ? (it.adjust_index || 'none') : 'none';
  return { position, kind: it.kind, title: String(it.title || '').trim(), description: String(it.description || '').trim() || null,
    quantity: Number(it.quantity), unit_cents: Number(it.unit_cents), amount_cents: A.lineAmount(it.quantity, it.unit_cents),
    hours_minutes: it.hours_minutes ?? null, rollover: retainer ? (it.rollover || 'none') : 'none', adjust_index: adjust,
    adjust_every_months: adjust !== 'none' ? (it.adjust_every_months ?? null) : null, duration_months: retainer ? (it.duration_months ?? null) : null };
}

/**
 * Versiones de una propuesta, derivadas de `duplicated_from` (solo la demo lo guarda): { n: «Versión N», from: la que reemplaza, by: la versión más nueva que la reemplaza }.
 * Una propuesta sin vínculo es la versión 1 y no reemplaza ni es reemplazada.
 */
export function versionInfo(p, list) {
  const byId = new Map((list || []).map(x => [x.id, x]));
  let n = 1, cur = p; const seen = new Set();
  while (cur?.duplicated_from && byId.has(cur.duplicated_from) && !seen.has(cur.id)) { seen.add(cur.id); cur = byId.get(cur.duplicated_from); n++; }
  const by = (list || []).filter(x => x.duplicated_from === p?.id).sort((a, b) => (b.number || 0) - (a.number || 0))[0] || null;
  return { n, from: p?.duplicated_from ? byId.get(p.duplicated_from) || null : null, by, superseded: !!p?.superseded_at };
}

export const numText = p => (p?.number != null ? '#' + p.number : 'Nueva');

/** Texto corto del vínculo entre versiones: «Versión 2 · reemplaza a #2» o «Reemplazada por #4». */
export function versionText(p, list) {
  if (!p) return '';
  const v = versionInfo(p, list), t = [];
  if (v.from) t.push('Versión ' + v.n + ' · reemplaza a ' + numText(v.from));
  if (v.by) t.push((v.superseded || ['sent', 'viewed', 'draft'].includes(p.status) ? 'Reemplazada por ' : 'Nueva versión: ') + numText(v.by));
  return t.join(' · ');
}

/** Markdown simple (párrafos y listas con «- »). Devuelve bloques para pintar como texto: nunca HTML. */
export function mdBlocks(text) {
  const out = []; let para = [], list = null;
  const flush = () => { if (para.length) out.push({ type: 'p', text: para.join(' ') }); para = []; };
  for (const raw of String(text || '').replace(/\r/g, '').split('\n')) {
    const line = raw.trim(), m = line.match(/^[-*•]\s+(.*)$/);
    if (m) { flush(); if (!list) out.push(list = { type: 'ul', items: [] }); list.items.push(m[1]); continue; }
    list = null;
    if (!line) { flush(); continue; }
    para.push(line);
  }
  flush();
  return out;
}

/** Importe compacto: sin decimales si es redondo («US$ 1.500»), con decimales si no. */
export const moneyText = (cents, cur, fmt = BASE) => (Number(cents) % 100 === 0 ? fmt.fmtCentsShort(cents, cur) : fmt.fmtCents(cents, cur));
/** «US$ 1.500/mes + US$ 900 por única vez». */
export function totalsText({ monthly_cents = 0, one_off_cents = 0 } = {}, cur, fmt = BASE) {
  const parts = [];
  if (monthly_cents) parts.push(moneyText(monthly_cents, cur, fmt) + '/mes');
  if (one_off_cents) parts.push(moneyText(one_off_cents, cur, fmt) + ' por única vez');
  return parts.join(' + ') || moneyText(0, cur, fmt);
}
/** Par de cifras para un KPI o la columna Total: ['US$ 1.500/mes', '+ US$ 900 única vez'], ['US$ 900 única vez'] o ['US$ 0']. */
export function moneyLines(monthly, oneOff, cur, fmt = BASE) {
  const out = [];
  if (monthly) out.push(moneyText(monthly, cur, fmt) + '/mes');
  if (oneOff) out.push((monthly ? '+ ' : '') + moneyText(oneOff, cur, fmt) + ' única vez');
  return out.length ? out : [moneyText(0, cur, fmt)];
}
/**
 * Filas de totales con IVA (vista previa del editor y hoja impresa, con las mismas palabras que el portal). `tax_pct` se SUMA al precio:
 * con IVA, «Subtotal / IVA / Total con IVA» de cada parte; sin IVA, «Total mensual / Total por única vez».
 */
export function totalRows(t, pct, cur, fmt = BASE) {
  const b = taxBreakdown(t || {}, pct), rows = [], m = c => moneyText(c, cur, fmt);
  for (const [k, name, suf] of [['monthly', 'mensual', '/mes'], ['one_off', 'por única vez', '']]) {
    const x = b[k]; if (!x.net) continue;
    if (b.mode === 'added') rows.push({ l: 'Subtotal ' + name, v: m(x.net) + suf, first: true }, { l: 'IVA ' + fmt.pctText(b.pct, 2), v: '+ ' + m(x.tax) + suf }, { l: 'Total ' + name + ' con IVA', v: m(x.total) + suf, strong: true });
    else rows.push({ l: 'Total ' + name, v: m(x.net) + suf, strong: true });
  }
  if (!rows.length) rows.push({ l: 'Total', v: m(0), strong: true });
  return rows;
}
export const withTax = (cents, pct) => Math.round((Number(cents) || 0) * (1 + (Number(pct) || 0) / 100));
/** Nota de IVA cuando los precios no lo incluyen (la misma del portal). */
export const taxNote = pct => (Number(pct) > 0 ? '' : taxBreakdown({}, 0).note);

/** Monto final que acepta el cliente, con el IVA ya sumado (diálogo «Marcar aceptada»). */
export function acceptAmount(p, fmt = BASE) {
  const b = taxBreakdown({ monthly_cents: p.monthly_cents, one_off_cents: p.one_off_cents }, p.tax_pct);
  return b.mode === 'added'
    ? `${totalsText({ monthly_cents: b.monthly.total, one_off_cents: b.one_off.total }, p.currency, fmt)}, con el IVA ${fmt.pctText(b.pct, 2)} incluido en estos totales (sin IVA: ${totalsText(p, p.currency, fmt)})`
    : `${totalsText(p, p.currency, fmt)}. Los precios no incluyen IVA: se suma al facturar si corresponde`;
}

export const daysAgo = (ts, today, dayIn = BASE.dayIn) => (ts ? A.dayNum(today) - A.dayNum(dayIn(ts) || String(ts).slice(0, 10)) : null);
export function agoText(n) { return n == null ? '' : n <= 0 ? 'hoy' : n === 1 ? 'ayer' : `hace ${n} días`; }
/** «Vista por el cliente hace 3 días». */
export const viewedText = (p, today, dayIn = BASE.dayIn) => (p?.viewed_at ? 'Vista por el cliente ' + agoText(daysAgo(p.viewed_at, today, dayIn)) : '');
export function validText(validUntil, today) {
  if (!validUntil) return '';
  const d = A.dayNum(validUntil) - A.dayNum(today);
  if (d < 0) return d === -1 ? 'Venció ayer' : `Venció hace ${-d} días`;
  if (d === 0) return 'Vence hoy';
  return d === 1 ? 'Vence mañana' : `Vence en ${d} días`;
}
/** La validez que se muestra en la lista y el detalle: solo si espera respuesta o ya venció. */
export const rowValidText = (p, today) => (!p.superseded_at && ['sent', 'viewed', 'expired'].includes(A.proposalDisplayStatus(p, today)) ? validText(p.valid_until, today) : '');

/**
 * KPIs: enviadas abiertas (fee mensual por moneda), tasa de aceptación (aceptadas ÷ decididas en los últimos 90 días; decididas =
 * aceptadas + rechazadas + vencidas) y días promedio desde el envío hasta la respuesta.
 */
export function proposalKpis(list, today) {
  const from = A.addDays(today, -90), day = ts => (ts ? String(ts).slice(0, 10) : '');
  const open = list.filter(p => !p.superseded_at && ['sent', 'viewed'].includes(A.proposalDisplayStatus(p, today)));
  const byCur = new Map();
  for (const p of open) { const g = byCur.get(p.currency) || { currency: p.currency, monthly: 0, one_off: 0 }; g.monthly += Number(p.monthly_cents) || 0; g.one_off += Number(p.one_off_cents) || 0; byCur.set(p.currency, g); }
  const accepted = list.filter(p => p.status === 'accepted' && day(p.accepted_at) >= from);
  const rejected = list.filter(p => p.status === 'rejected' && day(p.rejected_at) >= from);
  const expired = list.filter(p => A.proposalDisplayStatus(p, today) === 'expired' && p.valid_until >= from);
  const decided = accepted.length + rejected.length + expired.length;
  const resp = [...accepted, ...rejected].filter(p => p.sent_at).map(p => A.dayNum(day(p.accepted_at || p.rejected_at)) - A.dayNum(day(p.sent_at)));
  return { open: open.length, openByCurrency: [...byCur.values()], accepted: accepted.length, decided,
    acceptance_pct: decided ? (accepted.length / decided) * 100 : null, avg_days: resp.length ? A.sum(resp) / resp.length : null, responses: resp.length };
}

// ---- lista
/** Filas de la lista: con su estado visible, para quién es, si es prospecto y quién es responsable; las más nuevas primero. */
export function proposalRows({ proposals, deals, clients, members }, today) {
  const deal = id => (id ? deals.find(d => d.id === id) : null), client = id => (id ? clients.find(c => c.id === id) : null);
  return proposals.map(p => {
    const d = deal(p.deal_id), c = client(p.client_id || d?.client_id);
    return { ...p, st: A.proposalDisplayStatus(p, today), party: c?.name || d?.company_name || '—', prospect: !(p.client_id || d?.client_id),
      owner: members.find(m => m.id === d?.owner_id)?.name || '' };
  }).sort((a, b) => (b.number || 0) - (a.number || 0));
}
export function inSeg(r, seg) {
  if (seg === 'active') return ['draft', 'sent', 'viewed'].includes(r.st);
  if (seg === 'accepted') return r.st === 'accepted';
  if (seg === 'closed') return ['rejected', 'expired'].includes(r.st);
  return true;
}
export function filterRows(rows, seg, q) {
  const s = String(q || '').trim().toLowerCase();
  return rows.filter(r => inSeg(r, seg) && (!s || [r.title, r.party, '#' + r.number, String(r.number), r.owner].join(' ').toLowerCase().includes(s)));
}

// ---- formulario del borrador (los importes y horas se editan como texto)
let itemSeq = 0;
const itemKey = () => 'pi' + (++itemSeq);
const hoursInput = m => (m == null ? '' : Number(m) % 60 ? A.fmtDuration(m) : String(Number(m) / 60));
const parseQty = v => { const s = String(v ?? '').trim().replace(',', '.'); if (!s) return null; const n = Number(s); return Number.isFinite(n) ? n : NaN; };
const parseInt0 = v => { const s = String(v ?? '').trim(); if (!s) return null; const n = Number(s); return Number.isFinite(n) ? n : NaN; };
/** @param {string} [kind] @param {object} [extra] */
export const blankItem = (kind = 'retainer', extra = {}) => ({ key: itemKey(), kind, title: '', description: '', qty: '1', unit: '', hours: '', rollover: 'none', adjust_index: 'none', every: '', duration: '', ...extra });
/** Ítem del formulario → ítem con números (null = vacío, NaN = no se entiende). */
export function fromFormItem(it, i) {
  const unit = String(it.unit ?? '').trim() ? A.toCents(it.unit) : null;
  const hours = String(it.hours ?? '').trim() ? (A.parseDuration(it.hours) ?? NaN) : null;
  return { position: i, kind: it.kind, title: it.title, description: it.description, quantity: parseQty(it.qty), unit_cents: unit === null && String(it.unit ?? '').trim() ? NaN : unit,
    hours_minutes: hours, rollover: it.rollover, adjust_index: it.adjust_index, adjust_every_months: parseInt0(it.every), duration_months: parseInt0(it.duration) };
}
export function toFormItem(it) {
  return blankItem(it.kind, { title: it.title || '', description: it.description || '', qty: String(it.quantity ?? 1).replace('.', ','), unit: A.centsToInput(it.unit_cents),
    hours: hoursInput(it.hours_minutes), rollover: it.rollover || 'none', adjust_index: it.adjust_index || 'none', every: it.adjust_every_months ?? (it.adjust_index && it.adjust_index !== 'none' ? 3 : ''), duration: it.duration_months ?? '' });
}
export const amountOf = it => (it.quantity > 0 && it.unit_cents >= 0 ? A.lineAmount(it.quantity, it.unit_cents) : 0);
/** @param {any} f @returns {any[]} */
export const formItems = f => (f ? f.items.map((it, i) => fromFormItem(it, i)) : []);
export const formTotals = f => A.proposalTotals(formItems(f).map(it => ({ ...it, amount_cents: amountOf(it) })));
/** @param {string} [currency] */
export const blankForm = (currency = 'ARS') => ({ id: null, title: '', deal_id: '', client_id: '', currency, valid_until: '', tax_pct: 0, intro: '', terms: '', items: [] });
export function toForm(p, items) {
  return { id: p.id, title: p.title || '', deal_id: p.deal_id || '', client_id: p.client_id || '', currency: p.currency, valid_until: p.valid_until || '', tax_pct: Number(p.tax_pct) || 0,
    intro: p.intro || '', terms: p.terms || '', items: items.filter(i => i.proposal_id === p.id).sort((a, b) => a.position - b.position).map(toFormItem) };
}
/** Borrador nuevo, si viene de una oportunidad o un cliente: título, moneda y un primer ítem; las condiciones, las de la última propuesta. */
export function createForm({ proposals, deals, clients }, { deal_id = '', client_id = '', currency = 'ARS' } = {}) {
  const f = blankForm(currency), d = deal_id ? deals.find(x => x.id === deal_id) : null, cid = client_id || d?.client_id, c = cid ? clients.find(x => x.id === cid) : null;
  const last = [...proposals].sort((a, b) => String(b.created_at).localeCompare(String(a.created_at))).find(p => p.terms);
  f.terms = last?.terms || '';
  if (d) {
    f.deal_id = d.id; f.title = d.title + (d.company_name || c ? ' para ' + (c?.name || d.company_name) : ''); f.currency = d.currency || f.currency;
    f.items.push(blankItem(d.value_kind === 'one_off' ? 'one_off' : 'retainer', { title: d.title, unit: d.value_cents ? A.centsToInput(d.value_cents) : '' }));
  } else f.items.push(blankItem());
  if (c) { f.client_id = c.id; if (!d) f.currency = c.currency || f.currency; }
  return f;
}
/** Al elegir una oportunidad: toma su cliente y, si el borrador está vacío, su moneda. */
export function withDeal(f, deal) {
  const n = { ...f, deal_id: deal?.id || '' };
  if (deal?.client_id) n.client_id = deal.client_id;
  if (deal && !f.id && !f.items.some(it => it.title || it.unit)) n.currency = deal.currency || f.currency;
  return n;
}
/** Errores por campo (id del control → mensaje), con los ids de la pantalla. */
/** @param {any} f @param {{ sending?: boolean, today?: string }} [opts] @returns {Record<string, string>} */
export function formErrors(f, { sending = false, today } = {}) {
  const out = {}, top = { title: 'pp-title', currency: 'pp-cur', tax: 'pp-tax', valid_until: 'pp-valid', items: 'pp-items' };
  const pre = { title: 'pt-', qty: 'pq-', unit: 'pu-', hours: 'ph-', every: 'pe-', duration: 'pd-', kind: 'pq-' };
  for (const x of proposalIssues({ ...f, items: formItems(f) }, { sending, today })) {
    const id = x.index != null ? pre[x.field] + f.items[x.index]?.key : top[x.field];
    if (id && !out[id]) out[id] = x.message;
  }
  return out;
}
export const dealOptions = (deals, dealId) => deals.filter(d => !d.archived_at && (!['won', 'lost'].includes(d.stage) || d.id === dealId));
export const clientOptions = (clients, clientId) => clients.filter(c => !c.is_internal && (!c.archived_at || c.id === clientId));

/** El mensaje para mandar el link por WhatsApp o email. */
export function shareMessage(p, deal, agencyName, url) {
  const hi = deal?.contact_name ? 'Hola ' + deal.contact_name.split(/\s+/)[0] + '! ' : 'Hola! ';
  return `${hi}Te comparto la propuesta «${p.title}» de ${agencyName || 'la agencia'}: ${url}`;
}
export const waHref = msg => 'https://wa.me/?text=' + encodeURIComponent(msg);
export const mailHref = (p, deal, msg) => 'mailto:' + encodeURIComponent(deal?.contact_email || '') + '?subject=' + encodeURIComponent('Propuesta: ' + p.title) + '&body=' + encodeURIComponent(msg);

/** Quién aceptó (diálogo «Marcar aceptada»): el error, o ''. */
export const ACCEPT_NAME = 'Escribí el nombre de quien aceptó.', ACCEPT_EMAIL = 'Revisá el email de quien aceptó.';
export function acceptInputError(name, email) {
  if (String(name || '').trim().length < 2) return ACCEPT_NAME;
  if (String(email || '').trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email).trim())) return ACCEPT_EMAIL;
  return '';
}
