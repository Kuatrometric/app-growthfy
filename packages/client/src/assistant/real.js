// assistant: implementación real (Supabase: tablas, RPC y Edge Functions). Misma interfaz que ./demo.js (lo vigila tests/client-contract.test.mjs).
import { AUDIT_LIMIT } from './model.js';
import { check, db } from '../../../ui/src/core.js';

const TOKEN_COLS = 'id, member_id, kind, label, token_prefix, scopes, expires_at, revoked_at, last_used_at, use_count, created_at';

const AUDIT_COLS = 'id, member_id, token_id, tool, ok, error_code, duration_ms, rows, created_at';

// ---------------------------------------------------------------- datos reales
export const realApi = {
  async tokens(meId, all) {
    let q = db.from('assistant_token_public').select(TOKEN_COLS).order('created_at', { ascending: false });
    if (!all) q = q.eq('member_id', meId);
    return check(await q);
  },
  async audit(meId, all) {
    let q = db.from('ai_audit').select(AUDIT_COLS).order('created_at', { ascending: false }).limit(AUDIT_LIMIT);
    if (!all) q = q.eq('member_id', meId);
    return check(await q);
  },
  async people(tid) { return check(await db.from('member_public').select('id, name').eq('tenant_id', tid)); },
  async create(label, days, write = false) { return check(await db.rpc('create_assistant_token', { p_label: label, p_expires_in_days: days, p_write: !!write })); },
  async revoke(id) { check(await db.rpc('revoke_assistant_token', { p_id: id })); },
};
