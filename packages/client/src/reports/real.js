// reports: implementación real (Supabase: tablas, RPC y Edge Functions). Misma interfaz que ./demo.js (lo vigila tests/client-contract.test.mjs).
import { check, db, tid } from '../../../ui/src/core.js';
import { dupMsg } from './model.js';

/** La base todavía no tiene una columna que se pidió (42703) o que se quiso escribir (PGRST204): falta aplicar una migración. */
export const isMissingColumn = e => ['42703', 'PGRST204'].includes(e?.code);

const KPI_COLS_BASE = 'id, client_id, period, channel, spend_cents, currency, impressions, clicks, leads, conversions, revenue_cents, notes, created_at';

const KPI_COLS = KPI_COLS_BASE + ', sessions, source, synced_at';

/** Columnas que se piden: las completas hasta que la base diga que le faltan (migraciones de Search Console / GA4 sin aplicar); desde ahí, las de antes. */
let kpiCols = KPI_COLS;

/** Corre una consulta de kpi_snapshot con las columnas vigentes; si la base no tiene las nuevas, reintenta con las de antes (Reportes sigue andando como hasta ahora). */
async function kpiQuery(run) {
  try { return check(await run(kpiCols)); }
  catch (e) { if (kpiCols === KPI_COLS_BASE || !isMissingColumn(e)) throw e; kpiCols = KPI_COLS_BASE; return check(await run(kpiCols)); }
}

const noSessionsMsg = 'Todavía no se pueden guardar sesiones: falta actualizar la base de datos (migración de Google Analytics). Borrá ese dato o avisale a quien administra Growthfy.';

export const realApi = {
  async reports(from, to) { return check(await db.rpc('agency_reports', { p_from: from, p_to: to })); },
  async deals() {
    return check(await db.from('deal').select('id, stage, source, value_cents, currency, value_kind, probability, lost_reason, won_at, lost_at, created_at, archived_at')
      .eq('tenant_id', tid()).limit(5000)) || [];
  },
  async rates() { return check(await db.from('fx_rate').select('currency, on_date, rate').eq('tenant_id', tid()).order('on_date')) || []; },
  async kpiClients() {
    return check(await db.from('client').select('id, name, currency, status, is_internal, archived_at').eq('tenant_id', tid()).eq('is_internal', false).is('archived_at', null).order('name')) || [];
  },
  async kpis(clientId) { return (await kpiQuery(cols => db.from('kpi_snapshot').select(cols).eq('tenant_id', tid()).eq('client_id', clientId).order('period', { ascending: false }))) || []; },
  // El origen no se manda: el trigger de la base deja `source = 'manual'` y `synced_at = null` en todo lo que escribe una persona.
  async saveKpi(row) {
    const { id, ...rest } = row;
    const write = async (cols) => {
      const body = { ...rest };
      if (cols === KPI_COLS_BASE) { if (body.sessions != null) { const x = new Error(noSessionsMsg); x.code = 'PGRST204'; throw x; } delete body.sessions; }   // base sin la columna
      if (id) return db.from('kpi_snapshot').update(body).eq('id', id).eq('tenant_id', tid()).select(cols).single();
      return db.from('kpi_snapshot').upsert({ ...body, tenant_id: tid() }, { onConflict: 'client_id,period,channel' }).select(cols).single();
    };
    try { return await kpiQuery(write); }
    catch (e) { if (e?.code === '23505') { const x = new Error(dupMsg); x.code = '23505'; throw x; } throw e; }
  },
  async deleteKpi(id) { check(await db.from('kpi_snapshot').delete().eq('id', id).eq('tenant_id', tid())); },
};
