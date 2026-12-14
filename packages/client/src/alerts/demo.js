// alerts: la campana en la demo (?demo): las mismas reglas (packages/core/src/alerts.js) sobre la base en memoria. Devuelve igual que ./real.js.
import { computeAlerts } from '../../../core/src/alerts.js';
import { demoDb, demoMeId, demoPerms, demoToday } from '../demo/db.js';

const state = new Map();   // event_key → { read_at, snoozed_until }

export const demoApi = {
  async list() {
    const list = computeAlerts(demoDb, { id: demoMeId(), permissions: demoPerms() }, { today: demoToday(), config: demoDb.settings.alert_config });
    return list.map(a => ({ ...a, id: a.event_key, ...(state.get(a.event_key) || {}) }));
  },
  async setState(a) { state.set(a.event_key, { read_at: a.read_at ?? null, snoozed_until: a.snoozed_until ?? null }); },
  async refs(need) {
    const src = { project: demoDb.projects, invoice: demoDb.invoice, task: demoDb.task, deal: demoDb.deal, proposal: demoDb.proposal, content: demoDb.content_item, client: demoDb.clients };
    return Object.fromEntries(Object.entries(need).map(([k, ids]) => [k, (src[k] || []).filter(r => ids.has(r.id))]));
  },
};
