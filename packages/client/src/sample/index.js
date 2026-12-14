// Datos de ejemplo en la cuenta (docs/DATA-MODEL.md → «Datos de ejemplo»): cargar, borrar y saber qué filas son de ejemplo.
// Lo usan Inicio (aviso y primeros pasos), Clientes (marca «Ejemplo») y Configuración. En producción, las RPC load_sample_data /
// remove_sample_data y la tabla sample_record; en la demo, lo mismo en memoria con las mismas reglas y mensajes (packages/core/src/sample.js).
// La demo está en ./demo.js y la base en ./real.js; acá va lo que comparten (caché e invalidación).
import { app, demo, emitChange } from '../runtime.js';
import { realApi } from './real.js';
import { demoApi } from './demo.js';

export const api = () => (demo ? demoApi : realApi);
export { realApi, demoApi };

// Sin sesión todavía (pantalla de login) no hay agencia: la caché queda sin dueño.
const tid = () => { try { return app()?.tenant?.id; } catch { return undefined; } };

// ---------------------------------------------------------------- interfaz común
let cache = null;   // { tenant, promise }
/** Qué filas son de ejemplo: { count, has(table, id), ids(table) }. null si la base todavía no tiene la migración (no se muestra nada). */
export function sampleInfo({ fresh = false } = {}) {
  const t = demo ? 'demo' : tid();
  if (!fresh && cache && cache.tenant === t) return cache.promise;
  const promise = (async () => {
    let rows;
    try { rows = await api().records(t); }
    catch (_) { return null; }   // la base todavía no tiene la migración: no se muestra nada
    const set = new Set(rows.map(r => r.table_name + ':' + r.row_id));
    return { count: rows.length, has: (table, id) => set.has(table + ':' + id), ids: table => rows.filter(r => r.table_name === table).map(r => r.row_id) };
  })();
  cache = { tenant: t, promise };
  return promise;
}
const changed = () => {
  cache = null;
  for (const table of ['sample_record', 'client', 'project', 'task', 'time_entry', 'invoice']) emitChange(table);
};
/** Carga el set de ejemplo (agencia:manage). Devuelve los conteos. */
export async function loadSampleData() {
  const out = await api().load();
  changed(); return out;
}
/** Borra los datos de ejemplo. Si hay cosas reales colgando, falla con hint = 'keep_used' salvo que keepUsed sea true. */
export async function removeSampleData(keepUsed = false) {
  const out = await api().remove(keepUsed);
  changed(); return out;
}
