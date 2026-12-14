// agency: implementación real (Supabase: tablas, RPC y Edge Functions). Misma interfaz que ./demo.js (lo vigila tests/client-contract.test.mjs).
import { check, db } from '../../../ui/src/core.js';

// ---------------------------------------------------------------- datos
export const realApi = {
  async load(tid) {
    const [tenant, settings, fx, clients, projects] = await Promise.all([
      db.from('tenant').select('*').eq('id', tid).single().then(check),
      db.from('tenant_settings').select('*').eq('tenant_id', tid).maybeSingle().then(check),
      db.from('fx_rate').select('*').eq('tenant_id', tid).order('on_date', { ascending: false }).then(check),
      db.from('client').select('currency').eq('tenant_id', tid).is('archived_at', null).eq('is_internal', false).neq('status', 'churned').then(check),
      db.from('project').select('currency').eq('tenant_id', tid).is('archived_at', null).in('status', ['active', 'paused']).then(check),
    ]);
    return { tenant, settings: settings || {}, fx, used: [...new Set([...clients, ...projects].map(x => x.currency))] };
  },
  async save(tid, t, s) {
    const tenant = check(await db.from('tenant').update(t).eq('id', tid).select().single());
    const settings = check(await db.from('tenant_settings').update(s).eq('tenant_id', tid).select().single());
    return { tenant, settings };
  },
  async saveFx(tid, r) {
    const v = { currency: r.currency, on_date: r.on_date, rate: r.rate, source: r.source };
    return check(await (r.id ? db.from('fx_rate').update(v).eq('tenant_id', tid).eq('id', r.id) : db.from('fx_rate').insert({ ...v, tenant_id: tid })).select().single());
  },
  async deleteFx(tid, id) { check(await db.from('fx_rate').delete().eq('tenant_id', tid).eq('id', id).select('id').single()); },
  async setFxAuto(tid, source) { return check(await db.from('tenant_settings').update({ fx_auto_source: source }).eq('tenant_id', tid).select().single()); },
};
