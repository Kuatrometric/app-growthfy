// Datos de ejemplo (packages/client/src/sample): cargarlos y borrarlos desde Inicio. Después se relee todo (emitChange).
import { loadSampleData, removeSampleData } from '@growthfy/client/sample/index.js';
import { emitChange } from '@growthfy/client/runtime.js';

export async function loadSample() {
  const n = (await loadSampleData()) as { clients: number; projects: number; tasks: number; time_entries: number };
  emitChange('client', 'home');
  return n;
}
/** `keepUsed`: borrar el resto y quedarse con lo que ya se usó (datos reales colgando o una factura emitida). */
export async function removeSample(keepUsed: boolean) {
  const out = (await removeSampleData(keepUsed)) as { kept?: boolean };
  emitChange('client', 'home');
  return out;
}
