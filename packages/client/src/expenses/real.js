// expenses: implementación real (Supabase: tablas, RPC y Edge Functions). Misma interfaz que ./demo.js (lo vigila tests/client-contract.test.mjs).
import { COLS } from './model.js';
import { app, check, db, pickCols, tid } from '../../../ui/src/core.js';

export const realApi = {
  async load() {
    const t = tid(), q = (name, cols = '*') => db.from(name).select(cols).eq('tenant_id', t);
    const [expenses, clients, projects, rates, invoices] = await Promise.all([
      q('expense').order('date', { ascending: false }),
      q('client', 'id, name, is_internal, archived_at').order('name'),
      q('project', 'id, client_id, name, kind, status, archived_at').order('name'),
      q('fx_rate', 'currency, on_date, rate').order('on_date'),
      app().has('facturacion:view') ? q('invoice', 'id, number, status') : Promise.resolve({ data: [], error: null }),
    ]).then(r => r.map(check));
    return { expenses, clients, projects, rates, invoices };
  },
  async save(x) {
    const t = tid(), v = pickCols(x, COLS);
    if (x.id) return check(await db.from('expense').update(v).eq('tenant_id', t).eq('id', x.id).is('invoice_id', null).select().single());
    return check(await db.from('expense').insert({ ...v, tenant_id: t }).select().single());
  },
  async remove(id) { check(await db.from('expense').delete().eq('tenant_id', tid()).eq('id', id).is('invoice_id', null).select('id').single()); },
};
