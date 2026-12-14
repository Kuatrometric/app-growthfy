// notifications: implementación de la demo (?demo) sobre la base en memoria. Devuelve y falla igual que ./real.js.
import * as N from '../../../core/src/notify.js';
import { clone, delay, demoDb, demoMeId, fail, minutesAgo, requirePerm, uid } from '../demo/db.js';

const NO_CHANNEL = 'No tenés ningún canal activo: la agencia tiene que activar el email o WhatsApp, y para WhatsApp hace falta tu número con el consentimiento.';

const TOO_MANY = 'Ya mandaste 5 pruebas en la última hora: esperá un rato y probá de nuevo.';

// ---------------------------------------------------------------- demo (en memoria; nunca sale un mensaje)
let dm = null;

const demoState = () => dm ||= {
  settings: { ...N.settingsWithDefaults(null), whatsapp_enabled: true },   // la demo muestra WhatsApp activado
  prefs: { m2: { email_kinds: ['weekly_digest', 'client_reply', 'mention', 'timesheet'], whatsapp_kinds: ['client_reply'], whatsapp_number: '+5491155556666', whatsapp_opt_in: true, whatsapp_opt_in_at: minutesAgo(60 * 24 * 9) } },
  outbox: [
    { id: 'no1', member_id: 'm1', kind: 'weekly_digest', channel: 'email', status: 'sent', attempts: 1, last_error: null, sent_at: minutesAgo(60 * 24 * 3 + 30), created_at: minutesAgo(60 * 24 * 3 + 31) },
    { id: 'no2', member_id: 'm1', kind: 'client_reply', channel: 'email', status: 'sent', attempts: 1, last_error: null, sent_at: minutesAgo(60 * 26), created_at: minutesAgo(60 * 26) },
    { id: 'no3', member_id: 'm2', kind: 'client_reply', channel: 'whatsapp', status: 'sent', attempts: 1, last_error: null, sent_at: minutesAgo(60 * 5), created_at: minutesAgo(60 * 5) },
    { id: 'no4', member_id: 'm3', kind: 'timesheet_reminder', channel: 'email', status: 'sent', attempts: 1, last_error: null, sent_at: minutesAgo(60 * 24 * 6), created_at: minutesAgo(60 * 24 * 6) },
  ],
};

export const demoApi = {
  async load(meId) {
    await delay(); const s = demoState();
    return { pref: s.prefs[meId] ? clone({ member_id: meId, ...s.prefs[meId] }) : null, settings: clone(s.settings),
      outbox: clone(s.outbox.filter(o => o.member_id === meId).sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 6)) };
  },
  async savePref(meId, row) {
    await delay(); const p = N.prefErrors(row); const first = Object.values(p)[0]; if (first) fail(first, '22023');
    const prev = demoState().prefs[meId];
    const number = N.normalizeWhatsapp(row.whatsapp_number) || null;
    const optAt = !row.whatsapp_opt_in ? null : (prev?.whatsapp_opt_in && prev.whatsapp_number === number ? prev.whatsapp_opt_in_at : new Date().toISOString());
    demoState().prefs[meId] = { email_kinds: [...new Set(row.email_kinds)].sort(), whatsapp_kinds: [...new Set(row.whatsapp_kinds)].sort(), whatsapp_number: number, whatsapp_opt_in: !!row.whatsapp_opt_in, whatsapp_opt_in_at: optAt };
    return clone({ member_id: meId, ...demoState().prefs[meId] });
  },
  async sendTest() {
    await delay(); const s = demoState(), me = demoMeId();
    const recent = s.outbox.filter(o => o.member_id === me && o.kind === 'test' && Date.now() - Date.parse(o.created_at) < 3600_000);
    if (new Set(recent.map(o => o.created_at)).size >= N.TEST_PER_HOUR) fail(TOO_MANY);
    const member = demoDb.members.find(m => m.id === me);
    const chans = N.channelsFor('test', s.settings, s.prefs[me], member?.email);
    if (!chans.length) fail(NO_CHANNEL);
    const now = new Date().toISOString();
    for (const channel of chans) s.outbox.push({ id: uid('no'), member_id: me, kind: 'test', channel, status: 'skipped', attempts: 1, last_error: 'En la demo no se envían mensajes.', sent_at: null, created_at: now });
    return { demo: true, sent: 0, skipped: chans.length, failed: 0, results: [] };
  },
  async loadSettings() { await delay(); return clone(demoState().settings); },
  async saveSettings(_, row) {
    await delay(); requirePerm('agencia:manage', 'No tenés permiso para cambiar la configuración de la agencia.');
    const p = Object.values(N.settingsErrors(row))[0]; if (p) fail(p, '22023');
    demoState().settings = clone(row); return clone(row);
  },
};
