// expenses: implementación de la demo (?demo) sobre la base en memoria. Devuelve y falla igual que ./real.js.
import { COLS, LOCKED, MANAGE, NO_PERM, expenseFieldErrors } from './model.js';
import { delay, demoSettings, fail, requirePerm, table } from '../demo/db.js';
import { pickCols } from '../../../ui/src/core.js';

/** Validación de un gasto. Devuelve el primer mensaje o ''. */
export const expenseError = (x, opts) => Object.values(expenseFieldErrors(x, opts))[0] || '';

export const demoApi = {
  async load() {
    await delay();
    return { expenses: table('expense').list(), clients: table('client').list(), projects: table('project').list(), rates: table('fx_rate').list(),
      invoices: table('invoice').list().map(i => ({ id: i.id, number: i.number, status: i.status })) };
  },
  async save(x) {
    await delay(); requirePerm(MANAGE, NO_PERM);
    const err = expenseError(x, { projects: table('project').rows(), baseCurrency: demoSettings().currency }); if (err) fail(err);
    const v = { ...pickCols(x, COLS), description: x.description.trim(), supplier: x.supplier?.trim() || null, fx_rate: x.currency === demoSettings().currency ? 1 : Number(x.fx_rate) };
    if (x.id) {
      const cur = table('expense').get(x.id); if (!cur) fail('No existe o no tenés acceso.', 'P0002');
      if (cur.invoice_id) fail(LOCKED);
      return table('expense').update(x.id, v);
    }
    return table('expense').insert({ ...v, invoice_id: null });
  },
  async remove(id) {
    await delay(); requirePerm(MANAGE, NO_PERM);
    const cur = table('expense').get(id); if (!cur) fail('No existe o no tenés acceso.', 'P0002');
    if (cur.invoice_id) fail(LOCKED);
    table('expense').remove(id);
  },
};
