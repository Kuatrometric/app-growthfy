// admin: implementación real del backoffice (RPC bo_*, dev_* y las tablas bug_report y app_log). Misma interfaz que ./demo.js
// (lo vigila tests/client-contract.test.mjs). La base lo vuelve a validar: todo pide is_app_developer().
import { db, check } from '../../../ui/src/core.js';

const LIMIT = 300;
const rpc = async (fn, args) => check(await db.rpc(fn, args));

export const realApi = {
  isDeveloper: async () => !!(await rpc('is_app_developer')),
  overview: days => rpc('bo_overview', { p_days: days }),
  agencies: () => rpc('bo_agencies'),
  agency: id => rpc('bo_agency', { p_id: id }),
  setNote: (id, note) => rpc('bo_set_note', { p_tenant: id, p_note: note }),
  users: () => rpc('bo_users'),
  traffic: days => rpc('bo_traffic', { p_days: days }),
  admins: () => rpc('bo_admins'),
  addAdmin: email => rpc('bo_add_admin', { p_email: email }),
  removeAdmin: email => rpc('bo_remove_admin', { p_email: email }),
  async reports() { return check(await db.from('bug_report').select('*').order('created_at', { ascending: false }).limit(LIMIT)); },
  async logs() { return check(await db.from('app_log').select('*').order('created_at', { ascending: false }).limit(LIMIT)); },
  updateReport: (id, status, note) => rpc('dev_update_bug_report', { p_id: id, p_status: status, p_note: note || null }),
  clearLogs: before => rpc('dev_clear_logs', { p_before: before }),
};
