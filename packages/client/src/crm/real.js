// crm: implementación real (Supabase: tablas, RPC y Edge Functions). Misma interfaz que ./demo.js (lo vigila tests/client-contract.test.mjs).
import { app, check, db } from '../../../ui/src/core.js';

// ---------------------------------------------------------------- API real (Supabase)
const PROPOSAL_COLS = 'id, deal_id, client_id, number, title, status, currency, valid_until, monthly_cents, one_off_cents, created_at';

export const realApi = {
  async board(tid) {
    const [deals, members, clients, proposals, rates] = await Promise.all([
      db.from('deal').select('*').eq('tenant_id', tid).order('position'),
      db.from(app().memberTable).select('id, name, title, active').eq('tenant_id', tid).eq('kind', 'human').order('name'),   // sin los agentes de IA
      app().has('clientes:view') ? db.from('client').select('id, name, currency, archived_at').eq('tenant_id', tid).eq('is_internal', false).order('name') : null,
      db.from('proposal').select(PROPOSAL_COLS).eq('tenant_id', tid).not('deal_id', 'is', null),
      db.from('fx_rate').select('currency, on_date, rate').eq('tenant_id', tid),
    ]);
    return { deals: check(deals), members: members.error ? [] : members.data, clients: clients && !clients.error ? clients.data : [],
      proposals: proposals.error ? [] : proposals.data, rates: rates.error ? [] : rates.data };
  },
  async create(tid, row) { return check(await db.from('deal').insert({ ...row, tenant_id: tid }).select().single()); },
  async update(tid, id, row) { return check(await db.from('deal').update(row).eq('tenant_id', tid).eq('id', id).select().single()); },
  async move(tid, id, stage, position, lostReason) {
    check(await db.rpc('move_deal', { p_deal_id: id, p_stage: stage, p_position: position, p_lost_reason: lostReason || null }));
    return check(await db.from('deal').select('*').eq('tenant_id', tid).eq('id', id).single());
  },
  /** Ganar: move_deal y, si se pide, crear el cliente (con su contacto) y colgarle la oportunidad. */
  /** Ganar en una sola transacción (RPC win_deal): mueve el deal y, si se pide, crea el cliente con su contacto principal. */
  async win(tid, id, position, { createClient } = {}) {
    const r = check(await db.rpc('win_deal', { p_deal_id: id, p_position: position, p_create_client: !!createClient }));
    return { deal: r.deal, client: r.client || null };
  },
  async setArchived(tid, id, archived) { return check(await db.from('deal').update({ archived_at: archived ? new Date().toISOString() : null }).eq('tenant_id', tid).eq('id', id).select().single()); },
  async activity(tid, id) { return check(await db.from('activity').select('*').eq('tenant_id', tid).eq('deal_id', id).order('happened_at', { ascending: false }).limit(200)); },
  async addActivity(tid, row, meId) {
    // last_activity_at lo actualiza un trigger de la base
    return check(await db.from('activity').insert({ ...row, client_id: null, tenant_id: tid, author_id: meId }).select().single());
  },
  async reload(tid, id) { return check(await db.from('deal').select('*').eq('tenant_id', tid).eq('id', id).single()); },
  async deletePreview(tid, id) { return check(await db.rpc('deal_delete_preview', { p_id: id })); },
  async remove(tid, id, confirm) { return check(await db.rpc('delete_deal', { p_id: id, p_confirm: confirm || null })); },
};
