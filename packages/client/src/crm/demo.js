// crm: implementación de la demo (?demo) sobre la base en memoria. Devuelve y falla igual que ./real.js.
import { CRM_ADMIN, NO_DEAL_DELETE, confirmsName, dealBlockedText, dealConfirmText, dealDeleteImpact, proposalAccepted } from '../../../core/src/delete.js';
import { MANAGE, NO_EDIT, OPEN_STAGES, STAGES, VIEW, movePatch, validateDeal, validateDealActivity } from './model.js';
import { delay, demoHas, demoMeId, demoToday, fail, nowIso, requirePerm, table, vfail } from '../demo/db.js';
import { insertClientFromDeal, linkDealActivities } from '../demo/convert.js';
import { newClientFromDeal } from '../../../core/src/proposals.js';

const NO_VIEW = 'No tenés permiso para ver oportunidades.';

/** Valida un movimiento (lo mismo que move_deal). Devuelve el mensaje o ''. */
export function validateMove(deal, stage, lostReason) {
  if (!STAGES.includes(stage)) return 'Elegí una etapa válida.';
  if (deal?.archived_at) return 'La oportunidad está archivada: restaurala para moverla.';
  if (stage === 'lost' && !String(lostReason || '').trim()) return 'Para marcarla como perdida indicá el motivo.';
  return '';
}

/** Cliente a crear al ganar una oportunidad sin cliente (como accept_proposal). */
// Cliente nuevo desde una oportunidad: la misma regla que la base (win_deal / accept_proposal) y que Propuestas.
export const clientFromDeal = d => newClientFromDeal(d, { currency: d.currency });

// ---------------------------------------------------------------- API de la demo (mismas reglas y mensajes)
const own = id => { const r = table('deal').get(id); if (!r) fail('No existe o no tenés acceso.', 'P0002'); return r; };

export const demoApi = {
  async board() {
    await delay(); requirePerm(VIEW, NO_VIEW);
    return {
      deals: table('deal').list(),
      members: table('member').list(m => m.kind !== 'ai').map(({ id, name, title, active }) => ({ id, name, title, active })).sort((a, b) => a.name.localeCompare(b.name, 'es')),
      clients: demoHas('clientes:view') ? table('client').list(c => !c.is_internal).map(({ id, name, currency, archived_at }) => ({ id, name, currency, archived_at })) : [],
      proposals: table('proposal').list(p => p.deal_id).map(({ id, deal_id, client_id, number, title, status, currency, valid_until, monthly_cents, one_off_cents, created_at }) =>
        ({ id, deal_id, client_id, number, title, status, currency, valid_until, monthly_cents, one_off_cents, created_at })),
      rates: table('fx_rate').list(),
    };
  },
  async create(_, row) {
    await delay(); requirePerm(MANAGE, NO_EDIT); vfail(validateDeal(row));
    if (!OPEN_STAGES.includes(row.stage)) fail('Una oportunidad nueva arranca en una etapa abierta.');
    if (row.client_id && !table('client').get(row.client_id)) fail('El cliente elegido no existe.', 'P0002');
    return table('deal').insert({ lost_reason: null, won_at: null, lost_at: null, last_activity_at: null, archived_at: null, ...row });
  },
  async update(_, id, row) {
    await delay(); requirePerm(MANAGE, NO_EDIT); const d = own(id);
    if (d.archived_at) fail('La oportunidad está archivada: restaurala para editarla.');
    vfail(validateDeal(row)); return table('deal').update(id, row);
  },
  async move(_, id, stage, position, lostReason) {
    await delay(160); requirePerm(MANAGE, NO_EDIT); const d = own(id);
    vfail(validateMove(d, stage, lostReason));
    if (!Number.isFinite(position)) fail('Posición inválida.');
    return table('deal').update(id, movePatch(d, stage, position, lostReason));
  },
  async win(_, id, position, { createClient } = {}) {
    await delay(220); requirePerm(MANAGE, NO_EDIT); const d = own(id);
    vfail(validateMove(d, 'won'));
    const makeClient = createClient && !d.client_id;
    if (makeClient) {
      requirePerm('clientes:manage', 'No tenés permiso para crear clientes: pedile a quien administra la agencia «Crear y editar clientes».');
      if (!clientFromDeal(d).name) fail('Falta el nombre de la empresa para crear el cliente.');
    }
    // todo junto o nada: las validaciones van antes de escribir
    let client = null;
    if (makeClient) {
      client = insertClientFromDeal(d, { currency: d.currency, today: demoToday() });   // misma regla que win_deal y accept_proposal
    }
    const deal = table('deal').update(id, { ...movePatch(d, 'won', position), ...(client ? { client_id: client.id } : {}) });
    if (deal.client_id) linkDealActivities(id, deal.client_id);
    return { deal, client };
  },
  async setArchived(_, id, archived) { await delay(150); requirePerm(MANAGE, NO_EDIT); own(id); return table('deal').update(id, { archived_at: archived ? nowIso() : null }); },
  async activity(_, id) {
    await delay(140); requirePerm(VIEW, NO_VIEW);
    return table('activity').list(a => a.deal_id === id).sort((a, b) => String(b.happened_at).localeCompare(String(a.happened_at)));
  },
  async addActivity(_, row) {
    await delay(); requirePerm(MANAGE, NO_EDIT); own(row.deal_id); vfail(validateDealActivity(row));
    const a = table('activity').insert({ ...row, client_id: null, author_id: demoMeId() });
    // lo mismo que el trigger de la base: la actividad más reciente manda
    const d = own(row.deal_id);
    if (!d.last_activity_at || a.happened_at > d.last_activity_at) table('deal').update(d.id, { last_activity_at: a.happened_at });
    return a;
  },
  async reload(_, id) { await delay(40); return own(id); },
  async deletePreview(_, id) { await delay(120); CRM_ADMIN.forEach(p => requirePerm(p, NO_DEAL_DELETE)); return demoDealImpact(id); },
  async remove(_, id, confirm) {
    await delay(150); CRM_ADMIN.forEach(p => requirePerm(p, NO_DEAL_DELETE));
    const imp = demoDealImpact(id), d = own(id);
    if (!imp.can_delete) fail(dealBlockedText(imp), '23503');
    if (imp.confirm_required && !confirmsName(confirm, d.title)) fail(dealConfirmText(d.title), '22023');
    // Lo mismo que delete_deal: las propuestas no aceptadas con ítems y links; las aceptadas y la actividad del cliente quedan sin oportunidad.
    const drop = (t, pred) => table(t).list(pred).forEach(x => table(t).remove(x.id));
    const props = new Set(table('proposal').list(p => p.deal_id === id && !proposalAccepted(p)).map(p => p.id));
    drop('proposal_item', i => props.has(i.proposal_id)); drop('share_link', l => props.has(l.proposal_id)); drop('proposal', p => props.has(p.id));
    table('proposal').list(p => p.duplicated_from && !table('proposal').get(p.duplicated_from)).forEach(p => table('proposal').update(p.id, { duplicated_from: null }));
    table('proposal').list(p => p.deal_id === id).forEach(p => table('proposal').update(p.id, { deal_id: null }));
    drop('activity', a => a.deal_id === id && !a.client_id);
    table('activity').list(a => a.deal_id === id).forEach(a => table('activity').update(a.id, { deal_id: null }));
    table('deal').remove(id);
    return { ...imp, deleted: true };
  },
};

function demoDealImpact(id) {
  return dealDeleteImpact(own(id), Object.fromEntries(['activity', 'proposal', 'proposal_item', 'share_link'].map(t => [t, table(t).list()])));
}
