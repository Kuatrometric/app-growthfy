// agents: implementación real (Supabase: tablas, RPC y Edge Functions). Misma interfaz que ./demo.js (lo vigila tests/client-contract.test.mjs).
import { app, check, db, functionError } from '../../../ui/src/core.js';

// ---------------------------------------------------------------- datos
export const realApi = {
  async list() { return check(await db.rpc('list_ai_agents')) || []; },
  async roles(tid) { return check(await db.from('role').select('id, name, perms').eq('tenant_id', tid).order('name')); },
  async people(tid) { return check(await db.from(app().memberTable).select('id, name, active').eq('tenant_id', tid).eq('kind', 'human').eq('active', true).order('name')); },
  async create(a) { return check(await db.rpc('create_ai_agent', { p_name: a.name, p_owner: a.owner, p_role: a.role })); },
  async update(id, p) { return check(await db.rpc('update_ai_agent', { p_agent: id, p_name: p.name ?? null, p_role: p.role ?? null, p_owner: p.owner ?? null, p_active: p.active ?? null })); },
  async createToken(id) { return check(await db.rpc('create_ai_agent_token', { p_agent: id })); },
  async revokeTokens(id) { return check(await db.rpc('revoke_ai_agent_tokens', { p_agent: id })); },
  /** Probar avisos (20261217000100): encola un aviso de prueba a su rutina; testStatus dice si llegó. */
  async test(id) { return check(await db.rpc('test_ai_agent', { p_agent: id })); },
  async testStatus(eventId) { return check(await db.rpc('ai_agent_test_status', { p_event: eventId })); },
  async endpoint(id, body) {
    const { data, error } = await db.functions.invoke('connections', { body: { action: 'agent_endpoint', agent_id: id, ...body } });
    if (error) throw new Error((await functionError(error, 'connections')).message || error.message);
    return data;
  },
};
