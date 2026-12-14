// agency: implementación de la demo (?demo) sobre la base en memoria. Devuelve y falla igual que ./real.js.
import { MANAGE, fxProblem, settingsErrors } from './model.js';
import { app } from '../../../ui/src/core.js';
import { clone, delay, demoDb, fail, requirePerm, table } from '../demo/db.js';

/** El primer error de los datos de la agencia, o '' (el mismo control que hace la base al guardar). */
export function settingsProblem(t, s, opts = {}) { return Object.values(settingsErrors(t, s, opts))[0] || ''; }

export const demoApi = {
  async load() {
    await delay();
    const used = [...table('client').list(c => !c.archived_at && !c.is_internal && c.status !== 'churned'), ...table('project').list(p => !p.archived_at && ['active', 'paused'].includes(p.status))].map(x => x.currency);
    return { tenant: clone(demoDb.tenant), settings: clone(demoDb.settings), fx: table('fx_rate').list().sort((a, b) => b.on_date.localeCompare(a.on_date)), used: [...new Set(used)] };
  },
  async save(_, t, s) {
    await delay(350); requirePerm(MANAGE, 'No tenés permiso para cambiar la configuración de la agencia.');
    const p = settingsProblem(t, s, { prevCuit: demoDb.settings.cuit, today: app().today }); if (p) fail(p, '22023');
    Object.assign(demoDb.tenant, clone(t)); Object.assign(demoDb.settings, clone(s));
    return { tenant: clone(demoDb.tenant), settings: clone(demoDb.settings) };
  },
  async saveFx(_, r) {
    await delay(); requirePerm(MANAGE, 'No tenés permiso para cargar tipos de cambio.');
    const p = fxProblem(r, demoDb.settings.currency, app().today); if (p) fail(p, '22023');
    if (demoDb.fx_rate.some(x => x.id !== r.id && x.currency === r.currency && x.on_date === r.on_date)) fail(`Ya hay una cotización de ${r.currency} para ese día: editala.`, '23505');
    const v = { currency: r.currency, on_date: r.on_date, rate: r.rate, source: r.source };
    return r.id ? table('fx_rate').update(r.id, v) : table('fx_rate').insert(v);
  },
  async deleteFx(_, id) { await delay(); requirePerm(MANAGE, 'No tenés permiso para borrar tipos de cambio.'); table('fx_rate').remove(id); },
  async setFxAuto(_, source) { await delay(); requirePerm(MANAGE, 'No tenés permiso para cambiar la configuración de la agencia.'); demoDb.settings.fx_auto_source = source; return clone(demoDb.settings); },
};
