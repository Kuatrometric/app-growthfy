// alerts: implementación real de la campana (apps/app/js/alerts.js). Las calcula la base (current_alerts) y el estado por persona
// (leída / pospuesta) va a alert_state. Misma interfaz que ./demo.js (lo vigila tests/client-contract.test.mjs).
import { db, check } from '../../../ui/src/core.js';
import { REF_TABLES } from '../../../core/src/alert-groups.js';

export const realApi = {
  async list() { return (check(await db.rpc('current_alerts')) || []).map(a => ({ ...a, id: a.event_key })); },
  async setState(a) { check(await db.rpc('set_alert_state', { p_event_key: a.event_key, p_read: !!a.read_at, p_snoozed_until: a.snoozed_until || null })); },
  /** Mismas filas en la demo y en la base: { tabla: [{ id, client_id, … }] } solo para los ids que faltan. */
  async refs(need, tid) {
    const out = {};
    await Promise.all(Object.entries(need).filter(([, ids]) => ids.size).map(async ([k, ids]) => {
      const [table, cols] = REF_TABLES[k];
      try { out[k] = check(await db.from(table).select(cols).eq('tenant_id', tid).in('id', [...ids])) || []; } catch (_) { out[k] = []; }
    }));
    return out;
  },
};
