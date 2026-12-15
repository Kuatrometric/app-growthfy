// Escrituras de la consola: cambiar el estado y la nota de un reporte y borrar logs (RPC que verifican is_app_developer()).
import { api } from '@growthfy/client/dev/index.js';
import { emitChange } from '@growthfy/client/runtime.js';
import { MIGRATION } from '@growthfy/client/dev/model.js';
import { errorText, missingFeature } from '../../../lib/errors.ts';
import type { Report } from '../types.ts';

export const explain = (e: unknown) => missingFeature(e, MIGRATION) || errorText(e);

export async function updateReport(id: string, status: string, note: string) {
  const row = await api().update(id, status, note) as Report;
  emitChange('bug_report', 'dev');
  return row;
}
/** Borra los logs de antes de `days` días (0 = todos). Devuelve cuántos se borraron. */
export async function clearLogs(days: number) {
  const n = await api().clearLogs(days ? new Date(Date.now() - days * 864e5).toISOString() : null) as number;
  emitChange('app_log', 'dev');
  return n;
}
