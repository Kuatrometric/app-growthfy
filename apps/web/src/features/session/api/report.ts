// «Reportar un error»: el mensaje de la persona con el contexto del navegador y los últimos errores registrados (submit_bug_report).
// Lo ven solo las cuentas de desarrollo, en la consola. Igual que sendReport en apps/app/js/shell.js.
import { api as sessionApi } from '@growthfy/client/session/index.js';
import { clientContext, recentEvents } from '@growthfy/ui/devlog.js';
import { cfg } from '../../../lib/env.ts';
import { errorText, missingFeature } from '../../../lib/errors.ts';

export const REPORT_MAX = 4000;

/** El error de validación del texto, o '' si se puede enviar. */
export function reportProblem(text: string): string {
  const t = text.trim();
  if (t.length < 5) return 'Contanos un poco más: qué hacías y qué pasó.';
  if (t.length > REPORT_MAX) return `El mensaje es demasiado largo (máximo ${REPORT_MAX} caracteres).`;
  return '';
}

export async function submitReport(text: string, where: { page: string; module: string; role: string }): Promise<void> {
  const context = { ...clientContext(), module: where.module, role: where.role, app: cfg.APP_NAME || '', errors: recentEvents().slice(-10) };
  await sessionApi().submitReport(text.trim(), where.page, context);
  window.dispatchEvent(new CustomEvent('gf:bug-reported'));
}

export const explainReport = (e: unknown) => missingFeature(e, 'dev_console') || errorText(e);
