// proposals: implementación real (Supabase: tablas, RPC y Edge Functions). Misma interfaz que ./demo.js (lo vigila tests/client-contract.test.mjs).
import { ITEM_COLS, headOf } from './model.js';
import { check, db, pickCols, tid } from '../../../ui/src/core.js';

export const realApi = {
  async load() {
    const t = tid(), q = (name, cols = '*') => db.from(name).select(cols).eq('tenant_id', t);
    const [proposals, items, deals, clients, members, links] = await Promise.all([
      q('proposal').order('number', { ascending: false }),
      q('proposal_item').order('position'),
      q('deal', 'id, title, company_name, client_id, owner_id, stage, contact_name, contact_email, contact_phone, currency, value_cents, value_kind, archived_at'),
      q('client', 'id, name, currency, is_internal, archived_at').order('name'),
      q('member_public', 'id, name, active').order('name'),
      q('share_link', 'id, kind, proposal_id, token, label, expires_at, revoked_at, last_viewed_at, view_count, created_at').eq('kind', 'proposal'),
    ]).then(r => r.map(check));
    return { proposals, items, deals, clients, members, links };
  },
  async save(f) {
    const t = tid(), head = headOf(f);
    let id = f.id;
    if (id) check(await db.from('proposal').update(head).eq('tenant_id', t).eq('id', id).eq('status', 'draft').select('id').single());
    else id = check(await db.from('proposal').insert({ ...head, tenant_id: t, status: 'draft' }).select('id').single()).id;   // number: lo asigna la base
    check(await db.from('proposal_item').delete().eq('tenant_id', t).eq('proposal_id', id));
    if (f.items.length) check(await db.from('proposal_item').insert(f.items.map(it => ({ ...pickCols(it, ITEM_COLS), tenant_id: t, proposal_id: id }))));
    return id;
  },
  // Borrar va solo por la RPC (20261223000200_deal_proposal_delete): un borrador con crm:manage, lo demás dueño o dirección; una aceptada no.
  async deletePreview(id) { return check(await db.rpc('proposal_delete_preview', { p_id: id })); },
  async remove(id, confirm) { return check(await db.rpc('delete_proposal', { p_id: id, p_confirm: confirm || null })); },
  async send(id) { return check(await db.rpc('send_proposal', { p_proposal_id: id })); },
  async accept(id, name, email) { return check(await db.rpc('accept_proposal', { p_proposal_id: id, p_name: name, p_email: email || null })); },
  async reject(id, { reason, code, action }) { check(await db.rpc('reject_proposal', { p_proposal_id: id, p_reason: reason, p_reason_code: code, p_deal_action: action })); },
  async duplicate(id) { return check(await db.rpc('duplicate_proposal', { p_proposal_id: id })); },
  /** Marca `id` como reemplazada por `byId`: send_proposal(byId, p_supersede_original) fija superseded_at y revoca los links de la original. */
  async supersede(id, byId) { check(await db.rpc('send_proposal', { p_proposal_id: byId, p_supersede_original: true })); },
  async createLink(id, label, expires_at) {
    return check(await db.rpc('create_share_link', { p_kind: 'proposal', p_client_id: null, p_proposal_id: id, p_label: label, p_expires_at: expires_at }));
  },
  async revokeLink(id) { check(await db.rpc('revoke_share_link', { p_id: id })); },
};
