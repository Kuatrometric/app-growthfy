// proposals: implementación de la demo (?demo) sobre la base en memoria. Devuelve y falla igual que ./real.js.
import * as A from '../../../core/src/agency.js';
import { ITEM_COLS, MANAGE, NO_PERM, VIEW, activeLink, headOf, linkExpiry, proposalIssues } from './model.js';
import { LABELS, pickCols } from '../../../ui/src/core.js';
import { MSG, acceptError, buildConversion, buildRejection, rejectInputError } from '../../../core/src/proposals.js';
import { NO_PROPOSAL_ADMIN, confirmsName, proposalBlockedText, proposalConfirmText, proposalDeleteImpact } from '../../../core/src/delete.js';
import { applyConversion } from '../demo/convert.js';
import { delay, demoMeId, demoToday, fail, nowIso, requirePerm, table } from '../demo/db.js';
import { newToken } from '../../../core/src/share.js';

/** Validación del borrador: el primer mensaje, o ''. */
export const proposalError = (f, opts) => proposalIssues(f, opts)[0]?.message || '';

/** Copia de una propuesta como borrador nuevo (duplicate_proposal). */
export function duplicateOf(p, items, number) {
  const head = { deal_id: p.deal_id, client_id: p.client_id, number, title: p.title, status: 'draft', currency: p.currency, valid_until: null, intro: p.intro,
    terms: p.terms, tax_pct: p.tax_pct, monthly_cents: p.monthly_cents, one_off_cents: p.one_off_cents, sent_at: null, viewed_at: null, accepted_at: null,
    rejected_at: null, accepted_by_name: null, accepted_by_email: null, reject_reason: null, converted_at: null,
    duplicated_from: p.id, superseded_at: null };   // en la base los fija duplicate_proposal (la demo los replica)
  const copy = items.filter(i => i.proposal_id === p.id).sort((a, b) => a.position - b.position)
    .map(({ id, proposal_id, tenant_id, created_at, ...rest }, position) => ({ ...rest, position,
      adjust_every_months: rest.adjust_index && rest.adjust_index !== 'none' ? rest.adjust_every_months || 3 : rest.adjust_every_months }));   // sin frecuencia, el ajuste usa cada 3 meses (igual que al aceptar)
  return { head, items: copy };
}

export const nextNumber = list => Math.max(0, ...(list || []).map(p => Number(p.number) || 0)) + 1;

// La demo aplica las mismas reglas que las RPC, entera o nada: primero valida y arma todo, recién después escribe.
const NOT_FOUND = () => fail('No existe o no tenés acceso.', 'P0002');

export const demoApi = {
  async load() {
    await delay(); requirePerm(VIEW, 'No tenés permiso para ver propuestas.');
    return { proposals: table('proposal').list(), items: table('proposal_item').list(), deals: table('deal').list(), clients: table('client').list(c => !c.is_internal),
      members: table('member').list(m => m.kind !== 'ai').map(({ id, name, active }) => ({ id, name, active })), links: table('share_link').list(l => l.kind === 'proposal') };
  },
  _refs(f) {
    if (f.deal_id) { const d = table('deal').get(f.deal_id); if (!d) fail('La oportunidad no existe o no tenés acceso.', 'P0002'); if (d.client_id && f.client_id && d.client_id !== f.client_id) fail('El cliente no coincide con el de la oportunidad.'); }
    if (f.client_id && !table('client').get(f.client_id)) fail('El cliente no existe o no tenés acceso.', 'P0002');
  },
  async save(f) {
    await delay(); requirePerm(MANAGE, NO_PERM);
    const err = proposalError(f); if (err) fail(err);
    this._refs(f);
    if (f.id && table('proposal').get(f.id)?.status !== 'draft') fail('Solo se pueden editar borradores. Duplicala como nueva versión para cambiarla.');
    const head = headOf(f);
    const p = f.id ? table('proposal').update(f.id, head) : table('proposal').insert({ ...head, number: nextNumber(table('proposal').rows()), status: 'draft',
      sent_at: null, viewed_at: null, accepted_at: null, rejected_at: null, accepted_by_name: null, accepted_by_email: null, reject_reason: null, reject_reason_code: null, converted_at: null });
    const rows = table('proposal_item').rows();
    for (let i = rows.length - 1; i >= 0; i--) if (rows[i].proposal_id === p.id) rows.splice(i, 1);
    for (const it of f.items) table('proposal_item').insert({ ...pickCols(it, ITEM_COLS), proposal_id: p.id });
    return p.id;
  },
  _deletable(id) {
    requirePerm(MANAGE, 'No tenés permiso para eliminar propuestas.');
    const p = table('proposal').get(id); if (!p) fail('La propuesta no existe o no tenés acceso.', 'P0002');
    if (p.status !== 'draft') requirePerm('agencia:manage', NO_PROPOSAL_ADMIN);
    return proposalDeleteImpact(p, { proposal: table('proposal').list(), proposal_item: table('proposal_item').list(), share_link: table('share_link').list() });
  },
  async deletePreview(id) { await delay(120); return this._deletable(id); },
  async remove(id, confirm) {
    await delay(); const imp = this._deletable(id), p = table('proposal').get(id);
    if (!imp.can_delete) fail(proposalBlockedText(imp), '23503');
    if (imp.confirm_required && !confirmsName(confirm, p.title)) fail(proposalConfirmText(p.title), '22023');
    const drop = (t, pred) => table(t).list(pred).forEach(x => table(t).remove(x.id));
    drop('proposal_item', i => i.proposal_id === id); drop('share_link', l => l.proposal_id === id);
    table('proposal').list(x => x.duplicated_from === id).forEach(x => table('proposal').update(x.id, { duplicated_from: null }));
    table('proposal').remove(id);
    return { ...imp, deleted: true };
  },
  _newLink(p, label) {
    return table('share_link').insert({ kind: 'proposal', client_id: null, proposal_id: p.id, token: newToken(), label: label || `Propuesta #${p.number}`,
      expires_at: linkExpiry(p.valid_until), revoked_at: null, last_viewed_at: null, view_count: 0, created_by: demoMeId() });
  },
  async send(id) {
    await delay(); requirePerm(MANAGE, NO_PERM);
    const p = table('proposal').get(id); if (!p) NOT_FOUND();
    const today = demoToday();
    if (['sent', 'viewed'].includes(p.status) && A.proposalDisplayStatus(p, today) !== 'expired') return activeLink(table('share_link').rows(), id) || this._newLink(p);
    if (p.status !== 'draft') fail(acceptError(p, today) || 'Solo se pueden enviar borradores.');
    const items = table('proposal_item').list(i => i.proposal_id === id);
    const err = proposalError({ ...p, items }, { sending: true, today }); if (err) fail(err);
    const valid_until = p.valid_until || A.addDays(today, 15);
    const updated = table('proposal').update(id, { status: 'sent', sent_at: nowIso(), valid_until });
    if (p.deal_id) { const d = table('deal').get(p.deal_id); if (d && ['lead', 'qualified'].includes(d.stage)) table('deal').update(d.id, { stage: 'proposal', probability: A.STAGE_PROBABILITY.proposal }); }
    return activeLink(table('share_link').rows(), id) || this._newLink(updated);
  },
  async accept(id, name, email) {
    await delay(); requirePerm(MANAGE, NO_PERM);
    const p = table('proposal').get(id); if (!p) NOT_FOUND();
    if (String(name || '').trim().length < 2) fail('Escribí el nombre de quien aceptó.');
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) fail('Revisá el email de quien aceptó.');
    const deal = p.deal_id ? table('deal').get(p.deal_id) : null, now = nowIso();
    // 1) armar y validar todo
    const conv = buildConversion({ proposal: p, items: table('proposal_item').list(i => i.proposal_id === id), deal, today: demoToday(), now, name, email });
    if (conv.client && conv.client.name.length < 2) fail('Falta el nombre del cliente: completá la empresa en la oportunidad.');
    if (conv.client_id && !table('client').get(conv.client_id)) fail('El cliente de la propuesta ya no existe.', 'P0002');
    // 2) escribir (nada de lo que sigue puede fallar): lo mismo que el portal y la base
    return applyConversion(conv, { proposalId: id, deal, today: demoToday() });
  },
  async reject(id, { reason, code, action }) {
    await delay(); requirePerm(MANAGE, NO_PERM);
    const p = table('proposal').get(id); if (!p) NOT_FOUND();
    const today = demoToday(), err = rejectInputError(p, { code, detail: reason, action }, today); if (err) fail(err.message);
    const deal = p.deal_id ? table('deal').get(p.deal_id) : null, now = nowIso();
    const dest = action === 'lost' ? 'lost' : 'negotiation';
    const position = Math.max(-1, ...table('deal').rows().filter(d => d.stage === dest && d.id !== deal?.id).map(d => Number(d.position) || 0)) + 1;
    const r = buildRejection({ proposal: p, deal, proposals: table('proposal').rows(), code, detail: reason, action, labels: LABELS.lostReason, today, now, position });
    table('proposal').update(id, r.proposal_patch);
    if (r.deal_patch) table('deal').update(deal.id, r.deal_patch);
    for (const l of table('share_link').rows()) if (l.proposal_id === id && !l.revoked_at) l.revoked_at = now;
    return { effect: r.effect };
  },
  async duplicate(id) {
    await delay(); requirePerm(MANAGE, NO_PERM);
    const p = table('proposal').get(id); if (!p) NOT_FOUND();
    const { head, items } = duplicateOf(p, table('proposal_item').rows(), nextNumber(table('proposal').rows()));
    const np = table('proposal').insert(head);
    for (const it of items) table('proposal_item').insert({ ...it, proposal_id: np.id });
    return np.id;
  },
  /** Marca `id` como reemplazada por `byId` y desactiva su link (igual que send_proposal con p_supersede_original). */
  async supersede(id, byId) {
    await delay(); requirePerm(MANAGE, NO_PERM);
    const p = table('proposal').get(id); if (!p) NOT_FOUND();
    const now = nowIso();
    for (const l of table('share_link').rows()) if (l.proposal_id === id && !l.revoked_at) l.revoked_at = now;
    table('proposal').update(id, { superseded_at: now, superseded_by: byId });
  },
  async createLink(id, label) {
    await delay(); requirePerm(MANAGE, NO_PERM);
    const p = table('proposal').get(id); if (!p) NOT_FOUND();
    if (p.status === 'draft') fail('Primero enviá la propuesta.');
    if (A.proposalDisplayStatus(p, demoToday()) === 'expired') fail(MSG.expired);
    return this._newLink(p, label);
  },
  async revokeLink(id) {
    await delay(); requirePerm(MANAGE, NO_PERM);
    const l = table('share_link').get(id); if (!l || l.kind !== 'proposal') NOT_FOUND();
    if (!l.revoked_at) table('share_link').update(id, { revoked_at: nowIso() });
  },
};
