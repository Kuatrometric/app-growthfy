// dev: implementación real (Supabase: tablas, RPC y Edge Functions). Misma interfaz que ./demo.js (lo vigila tests/client-contract.test.mjs).
import { check, db } from '../../../ui/src/core.js';

const LIMIT = 300;

export const realApi = {
  async reports() { return check(await db.from('bug_report').select('*').order('created_at', { ascending: false }).limit(LIMIT)); },
  async logs() { return check(await db.from('app_log').select('*').order('created_at', { ascending: false }).limit(LIMIT)); },
  async update(id, status, note) { return check(await db.rpc('dev_update_bug_report', { p_id: id, p_status: status, p_note: note || null })); },
  async clearLogs(before) { return check(await db.rpc('dev_clear_logs', { p_before: before })); },
};
