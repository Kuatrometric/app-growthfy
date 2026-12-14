// invoices: implementación real (Supabase: tablas, RPC y Edge Functions). Misma interfaz que ./demo.js (lo vigila tests/client-contract.test.mjs).
import * as A from '../../../core/src/agency.js';
import { LINE_COLS, headOf, isMissingColumn } from './model.js';
import { app, check, db, functionError, pickCols, tid } from '../../../ui/src/core.js';
import { fetchAll } from '../queries.js';

// ---------------------------------------------------------------- acceso a datos
/** Llamada a la Edge Function arca; los errores vuelven con el texto de la función. */
async function arcaCall(action, body) {
  const { data, error } = await db.functions.invoke('arca', { body: { action, ...body } });
  if (error) {
    const f = await functionError(error, 'arca');
    const e = new Error(f.message || error.message); e.code = f.status === 403 ? '42501' : '23514'; throw e;
  }
  return data;
}

const CLIENT_COLS = 'id, name, legal_name, cuit, tax_condition, country, currency, is_internal, archived_at, status';

export const realApi = {
  async load() {
    const t = tid(), q = (name, cols = '*') => db.from(name).select(cols).eq('tenant_id', t);
    // Domicilio e identificación tributaria (Factura E): si la migración 20261206000100_factura_e.sql no está aplicada, se lee sin esas columnas.
    const clientsQ = async () => { const r = await q('client', CLIENT_COLS + ', address, foreign_tax_id').order('name'); return isMissingColumn(r.error) ? q('client', CLIENT_COLS).order('name') : r; };
    const money = app().has('proyectos:fees');   // los fees de los proyectos (para lo que falta facturar): project_money, 20261218000100_no_money
    const history = (name, sort, ascending = true) => fetchAll(() => db.from(name).select('*', { count: 'exact' })
      .eq('tenant_id', t).order(sort, { ascending }).order('id'));
    const [invoices, lines, payments, clients, rawProjects, fees, rates, expenses, amounts] = await Promise.all([
      history('invoice', 'created_at', false),
      history('invoice_line', 'created_at'),
      history('payment', 'date'),
      clientsQ().then(check),
      q('project', 'id, client_id, name, kind, status, currency, start_on, end_on, archived_at').order('name').then(check),
      money ? q('project_fee', 'project_id, effective_on, fee_cents').then(check) : [],
      q('fx_rate', 'currency, on_date, rate').order('on_date').then(check),
      app().has('gastos:view') ? q('expense').eq('rebillable', true).then(check) : [],
      money ? db.rpc('project_money').then(check) : null,
    ]);
    const projects = A.withMoney(rawProjects, amounts);
    // Si la migración de entidades todavía no se aplicó, se factura como siempre (sin entidades).
    const ents = await q('billing_entity').order('name');
    // Igual con ARCA: sin la migración, la carga manual del CAE sigue funcionando.
    const [cfgs, docs] = await Promise.all([q('arca_config').order('created_at'), q('arca_document').order('created_at')]);
    return { invoices, lines, payments, clients, projects, fees, rates, expenses, entities: ents.error ? [] : ents.data,
      arcaConfigs: cfgs.error ? [] : cfgs.data, arcaDocs: docs.error ? [] : docs.data };
  },
  async saveArcaConfig(id, row) {
    return id ? check(await db.from('arca_config').update(row).eq('tenant_id', tid()).eq('id', id).select().single())
      : check(await db.from('arca_config').insert(row).select().single());
  },
  async removeArcaConfig(id) { check(await db.from('arca_config').delete().eq('tenant_id', tid()).eq('id', id)); },
  arca: arcaCall,
  async saveEntity(id, row) {
    const t = tid();
    return id ? check(await db.from('billing_entity').update(row).eq('tenant_id', t).eq('id', id).select().single())
      : check(await db.from('billing_entity').insert({ ...row, tenant_id: t }).select().single());
  },
  async removeEntity(id) { check(await db.from('billing_entity').delete().eq('tenant_id', tid()).eq('id', id)); },
  /** Los triggers de las líneas mantienen los gastos y los totales dentro de la transacción. */
  async saveDraft(f, originalLines = []) {
    return check(await db.rpc('save_invoice_draft', {
      p_invoice_id: f.id || null, p_header: headOf(f), p_lines: f.lines.map(l => pickCols(l, LINE_COLS)),
      p_expected_line_ids: originalLines.map(l => l.id),
    }));
  },
  async saveFiscal(id, v) { check(await db.from('invoice').update(v).eq('tenant_id', tid()).eq('id', id).select('id').single()); },
  async fromPeriod(projectId, period) { return check(await db.rpc('invoice_from_period', { p_project_id: projectId, p_period: period })); },
  async issue(id) { return check(await db.rpc('issue_invoice', { p_invoice_id: id })); },
  async void(id, reason) { return check(await db.rpc('void_invoice', { p_invoice_id: id, p_reason: reason })); },
  async removeDraft(id) {
    check(await db.from('invoice').delete().eq('tenant_id', tid()).eq('id', id).eq('status', 'draft').select('id').single());
  },
  async recordPayment(p) {
    return check(await db.rpc('record_payment', { p_invoice_id: p.invoice_id, p_date: p.date, p_amount_cents: p.amount_cents, p_fx_rate: p.fx_rate,
      p_method: p.method, p_reference: p.reference, p_note: p.note, p_idempotency_key: p.idempotency_key }));
  },
  async deletePayment(id) { check(await db.rpc('delete_payment', { p_payment_id: id })); },
};
