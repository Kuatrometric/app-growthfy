// clients: implementación real (Supabase: tablas, RPC y Edge Functions). Misma interfaz que ./demo.js (lo vigila tests/client-contract.test.mjs).
import * as A from '../../../core/src/agency.js';
import { FEES } from './model.js';
import { agencyProfitability, projectUsage } from '../queries.js';
import { app, check, db } from '../../../ui/src/core.js';

// ---------------------------------------------------------------- API real (Supabase)
// Sin las columnas de montos (no se pueden leer: 20261218000100_no_money); con proyectos:fees llegan por project_money (A.withMoney).
const PROJECT_COLS = 'id, client_id, name, kind, status, currency, pricing, hours_budget_minutes, rollover, rollover_cap_minutes, start_on, end_on, owner_id, archived_at';

export const realApi = {
  async list(tid) { return check(await db.from('client').select('*').eq('tenant_id', tid).eq('is_internal', false).order('name')); },
  async members(tid) { return check(await db.from(app().memberTable).select('id, name, email, title, active').eq('tenant_id', tid).eq('kind', 'human').order('name')); },   // sin los agentes de IA
  async projects(tid) {
    const money = app().has(FEES);
    const [rows, amounts] = await Promise.all([db.from('project').select(PROJECT_COLS).eq('tenant_id', tid).then(check), money ? db.rpc('project_money').then(check) : null]);
    return A.withMoney(rows, amounts);
  },
  async fees(tid) { return app().has(FEES) ? check(await db.from('project_fee').select('project_id, effective_on, fee_cents').eq('tenant_id', tid)) : []; },
  async invoices(tid) { return check(await db.from('invoice').select('id, client_id, number, status, issue_date, due_date, currency, total_cents, paid_cents, fiscal_type, created_at').eq('tenant_id', tid)); },
  // El trigger de la base copia el checklist de onboarding de la plantilla: acá no se insertan ítems.
  async create(tid, row) { return check(await db.from('client').insert({ ...row, tenant_id: tid }).select().single()); },
  async update(tid, id, row) { return check(await db.from('client').update(row).eq('tenant_id', tid).eq('id', id).select().single()); },
  async setArchived(tid, id, archived) { return check(await db.from('client').update({ archived_at: archived ? new Date().toISOString() : null }).eq('tenant_id', tid).eq('id', id).select().single()); },
  // Borrar va solo por RPC: valida dueño o dirección, el nombre escrito y que no tenga facturas, horas ni gastos (un DELETE directo falla).
  async deletePreview(tid, id) { return check(await db.rpc('client_delete_preview', { p_id: id })); },
  async remove(tid, id, confirmName) { return check(await db.rpc('delete_client', { p_id: id, p_confirm_name: confirmName })); },
  async detail(tid, cid) {
    const q = t => db.from(t).select('*').eq('tenant_id', tid).eq('client_id', cid);
    const [contacts, access, items, activity] = await Promise.all([q('contact').order('name'), q('client_access').order('created_at'),
      q('onboarding_item').order('position'), q('activity').order('happened_at', { ascending: false }).limit(200)]);
    return { contacts: check(contacts), access: check(access), items: check(items), activity: check(activity) };
  },
  async saveContact(tid, row) {
    const { id, ...data } = row;
    if (data.is_primary) {   // uno solo por cliente: primero se desmarca el anterior
      let q = db.from('contact').update({ is_primary: false }).eq('tenant_id', tid).eq('client_id', data.client_id).eq('is_primary', true);
      if (id) q = q.neq('id', id);
      check(await q);
    }
    return id ? check(await db.from('contact').update(data).eq('tenant_id', tid).eq('id', id).select().single())
      : check(await db.from('contact').insert({ ...data, tenant_id: tid }).select().single());
  },
  async removeContact(tid, id) { check(await db.from('contact').delete().eq('tenant_id', tid).eq('id', id)); },
  async saveAccess(tid, row) {
    const { id, ...data } = row;
    return id ? check(await db.from('client_access').update(data).eq('tenant_id', tid).eq('id', id).select().single())
      : check(await db.from('client_access').insert({ ...data, tenant_id: tid }).select().single());
  },
  async grantAccess(tid, id, today) { return check(await db.from('client_access').update({ status: 'granted', granted_on: today }).eq('tenant_id', tid).eq('id', id).select().single()); },
  async removeAccess(tid, id) { check(await db.from('client_access').delete().eq('tenant_id', tid).eq('id', id)); },
  async addItem(tid, cid, title, position) { return check(await db.from('onboarding_item').insert({ tenant_id: tid, client_id: cid, title, position }).select().single()); },
  async setItemDone(tid, id, done, meId) {
    return check(await db.from('onboarding_item').update(done ? { done_at: new Date().toISOString(), done_by: meId } : { done_at: null, done_by: null }).eq('tenant_id', tid).eq('id', id).select().single());
  },
  async renameItem(tid, id, title) { return check(await db.from('onboarding_item').update({ title }).eq('tenant_id', tid).eq('id', id).select().single()); },
  async removeItem(tid, id) { check(await db.from('onboarding_item').delete().eq('tenant_id', tid).eq('id', id)); },
  async swapItems(tid, a, b) {
    check(await db.from('onboarding_item').update({ position: b.position }).eq('tenant_id', tid).eq('id', a.id));
    check(await db.from('onboarding_item').update({ position: a.position }).eq('tenant_id', tid).eq('id', b.id));
  },
  async addActivity(tid, row, meId) { return check(await db.from('activity').insert({ ...row, tenant_id: tid, author_id: meId }).select().single()); },
  /** Entregables de los proyectos y lo entregado. Sin la migración o sin permiso: listas vacías (la ficha dice «Sin entregables definidos»). */
  async deliverables(tid, projectIds) {
    if (!projectIds.length) return { deliverables: [], logs: [] };
    try {
      const deliverables = check(await db.from('project_deliverable').select('id, project_id, name, quantity, position').eq('tenant_id', tid).in('project_id', projectIds)) || [];
      const logs = deliverables.length ? check(await db.from('deliverable_log').select('id, deliverable_id, period, done').eq('tenant_id', tid).in('deliverable_id', deliverables.map(d => d.id))) || [] : [];
      return { deliverables, logs };
    } catch (_) { return { deliverables: [], logs: [] }; }
  },
  async work(_, cid, { from, ranges, finance, hours, today }) {
    const [entries, result] = await Promise.all([
      hours ? Promise.all(ranges.map(projectUsage)) : [],
      finance ? agencyProfitability(from, today, { clientId: cid }).catch(error => ({ error })) : null,
    ]);
    return { entries: entries.flat(), profit: result?.error ? null : result, financeError: result?.error };
  },
  // Portal del cliente (share_link kind 'portal'): el token lo genera la base
  async portalLink(tid, cid) {
    const rows = check(await db.from('share_link').select('id, kind, client_id, token, label, expires_at, revoked_at, last_viewed_at, view_count, created_at')
      .eq('tenant_id', tid).eq('client_id', cid).eq('kind', 'portal').is('revoked_at', null).order('created_at', { ascending: false }).limit(1));
    return rows[0] || null;
  },
  async createPortalLink(tid, cid, label) { return check(await db.rpc('create_share_link', { p_kind: 'portal', p_client_id: cid, p_proposal_id: null, p_label: label, p_expires_at: null })); },
  async revokeLink(tid, id) { check(await db.rpc('revoke_share_link', { p_id: id })); },
  // Resumen de la estrategia del cliente (la edita el módulo Estrategia)
  async strategy(tid, cid) { return check(await db.from('client_strategy').select('*').eq('tenant_id', tid).eq('client_id', cid).maybeSingle()); },
};
