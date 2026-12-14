// team: implementación real (Supabase: tablas, RPC y Edge Functions). Misma interfaz que ./demo.js (lo vigila tests/client-contract.test.mjs).
import { app, check, db, functionError } from '../../../ui/src/core.js';

// ---------------------------------------------------------------- datos
export const realApi = {
  async members(tid) { return check(await db.from(app().memberTable).select('*').eq('tenant_id', tid).order('name')); },
  async roles(tid) { return check(await db.from('role').select('*').eq('tenant_id', tid).order('name')); },
  async entries(tid, from, to) {
    return check(await db.from('time_entry').select('member_id, date, minutes, billable').eq('tenant_id', tid).gte('date', from).lte('date', to));
  },
  /** Invitación por email (Edge Function invite-member): crea la cuenta de auth y el member juntos, o nada. */
  async invite(a) {
    const { data, error } = await db.functions.invoke('invite-member', { body: { email: a.email, name: a.name, role_id: a.role_id, title: a.title || null, redirect_to: location.origin + '/' } });
    if (error) {
      let m = (await functionError(error, 'invite-member')).message || error.message;
      if (/duplicate|already|ya (existe|hay|está)/i.test(m || '')) m = 'Ya hay una persona con ese email.';
      throw new Error(m);
    }
    return data?.member || data;
  },
  /** Reenvía la invitación (link nuevo; el anterior deja de servir) a alguien que todavía no entró. */
  async resendInvite(memberId) {
    const { error } = await db.functions.invoke('invite-member', { body: { resend_member_id: memberId, redirect_to: location.origin + '/' } });
    if (error) {
      throw new Error((await functionError(error, 'invite-member')).message || error.message);
    }
  },
  /** Ids de quienes todavía no aceptaron la invitación (lo sabe auth.users, que solo lee la base). Sin la migración: nadie pendiente. */
  async pendingInvites() {
    const { data, error } = await db.rpc('team_pending_invites');
    if (error) return [];
    return (data || []).map(r => (typeof r === 'string' ? r : Object.values(r)[0]));
  },
  async updateMember(tid, id, patch) { return check(await db.from('member').update(patch).eq('tenant_id', tid).eq('id', id).select().single()); },
  async createRole(tid, r) { return check(await db.from('role').insert({ tenant_id: tid, name: r.name, perms: r.perms, preset: null }).select().single()); },
  async updateRole(tid, id, r) { return check(await db.from('role').update(r).eq('tenant_id', tid).eq('id', id).select().single()); },
  async deleteRole(tid, id) { check(await db.from('role').delete().eq('tenant_id', tid).eq('id', id).select('id').single()); },
};
