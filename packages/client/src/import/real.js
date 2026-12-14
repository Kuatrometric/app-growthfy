// import: implementación real (Supabase: tablas, RPC y Edge Functions). Misma interfaz que ./demo.js (lo vigila tests/client-contract.test.mjs).
import { app, check, db, tid } from '../../../ui/src/core.js';

// ================================================================ API real (Supabase)
const parse = r => (typeof r === 'string' ? JSON.parse(r) : r);

/** PostgREST devuelve hasta 1000 filas por pedido: pide de a páginas. */
async function fetchAll(build) {
  const out = []; for (let i = 0; ; i += 1000) { const rows = check(await build().range(i, i + 999)); out.push(...rows); if (rows.length < 1000) return out; }
}

export const realApi = {
  async context(kind) {
    const t = tid();
    const opt = (cond, build) => (cond ? fetchAll(build) : Promise.resolve([]));
    const [clients, projects, members, invoices, rates] = await Promise.all([
      fetchAll(() => db.from('client').select('id, name, legal_name, currency, archived_at, is_internal').eq('tenant_id', t).order('id')),
      opt(kind !== 'clients', () => db.from('project').select('id, name, client_id, currency, archived_at').eq('tenant_id', t).order('id')),
      db.from(app().memberTable).select('id, name, email, active').eq('tenant_id', t).eq('kind', 'human').then(check),   // sin los agentes de IA
      opt(kind === 'invoices', () => db.from('invoice').select('external_number').eq('tenant_id', t).not('external_number', 'is', null).order('id')),
      opt(kind === 'invoices', () => db.from('fx_rate').select('currency, on_date, rate').eq('tenant_id', t).order('on_date')),
    ]);
    return { clients, projects, members, invoices, rates };
  },
  async begin(kind, file) { return check(await db.rpc('import_begin', { p_kind: kind, p_file_name: file || null })); },
  async rows(batch, entity, rows) { return parse(check(await db.rpc('import_rows', { p_batch: batch, p_entity: entity, p_rows: rows }))).ids; },
  async undo(batch) { return parse(check(await db.rpc('undo_import', { p_batch: batch }))).deleted; },
  async batches() {
    return check(await db.from('import_batch').select('id, kind, file_name, created_by, counts, undone_at, created_at').eq('tenant_id', tid())
      .order('created_at', { ascending: false }).limit(20));
  },
};
