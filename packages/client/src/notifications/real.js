// notifications: implementación real (Supabase: tablas, RPC y Edge Functions). Misma interfaz que ./demo.js (lo vigila tests/client-contract.test.mjs).
import { check, db, functionError } from '../../../ui/src/core.js';

const OUTBOX_COLS = 'id, kind, channel, status, attempts, last_error, sent_at, created_at';

// ---------------------------------------------------------------- datos reales
export const realApi = {
  async load(meId, tid) {
    const [pref, settings, outbox] = await Promise.all([
      db.from('notify_pref').select('member_id, email_kinds, whatsapp_kinds, whatsapp_number, whatsapp_opt_in, whatsapp_opt_in_at').eq('member_id', meId).maybeSingle().then(check),
      db.from('notify_settings').select('*').eq('tenant_id', tid).maybeSingle().then(check),
      db.from('notify_outbox').select(OUTBOX_COLS).eq('member_id', meId).order('created_at', { ascending: false }).limit(6).then(check),
    ]);
    return { pref, settings, outbox };
  },
  async savePref(meId, row) {
    return check(await db.from('notify_pref').upsert({ member_id: meId, ...row }, { onConflict: 'member_id' }).select('member_id, email_kinds, whatsapp_kinds, whatsapp_number, whatsapp_opt_in, whatsapp_opt_in_at').single());
  },
  /** Encola la prueba y la manda en el momento (Edge Function notify con la sesión de la persona). */
  async sendTest() {
    const { data, error } = await db.functions.invoke('notify', { body: { test: true } });
    if (error) {
      throw new Error((await functionError(error, 'notify')).message || error.message);
    }
    return data || {};
  },
  async loadSettings(tid) { return check(await db.from('notify_settings').select('*').eq('tenant_id', tid).maybeSingle()); },
  async saveSettings(tid, row) { return check(await db.from('notify_settings').upsert({ tenant_id: tid, ...row }, { onConflict: 'tenant_id' }).select().single()); },
};
