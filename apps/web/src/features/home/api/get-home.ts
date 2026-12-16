// Lecturas de Inicio: métricas del mes (agency_metrics), proyectos mensuales, entregables, mi día, cobranzas vencidas y primeros pasos.
// Las mismas llamadas que apps/app/features/home/home.js (packages/client/src/home). Cada bloque es su propia consulta: uno que falla no tapa a los demás.
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { createQueryKeys } from '@growthfy/react';
import { api } from '@growthfy/client/home/index.js';
import { GUIDE_PREF, overdueRows } from '@growthfy/client/home/model.js';
import { sampleInfo } from '@growthfy/client/sample/index.js';
import * as A from '@growthfy/core/agency.js';
import type { Session } from '../../../lib/client.ts';
import type { Metrics, MyDay, OverdueInvoice, Retainer, Sample, Setup } from '../types.ts';

export const homeKeys = createQueryKeys('home');
const guideKey = (tid: string) => 'gf.setup.hidden.' + tid;

/** Finanzas del mes (finanzas:view). Mientras llega otro mes, se sigue viendo el anterior (atenuado). */
export const useMetrics = (month: string, enabled: boolean) => useQuery({
  queryKey: [...homeKeys.all, 'metrics', month], queryFn: async () => (await api().metrics(month)) as Metrics, enabled, placeholderData: keepPreviousData,
});

/** Proyectos mensuales sin finanzas:view (con finanzas vienen en las métricas). `all`: todos o solo los propios. */
export const useRetainers = (session: Session, month: string, all: boolean, enabled: boolean) => useQuery({
  queryKey: [...homeKeys.all, 'retainers', month, session.me.id, all], placeholderData: keepPreviousData, enabled,
  queryFn: async () => {
    const rows = (await api().retainers(month, { meId: session.me.id, all })) as Retainer[];
    return all ? rows : rows.filter(r => A.isProjectOwner(r, session.me.id));
  },
});

/** Entregables del mes (solo sin Horas). No es crítico: si falla, los proyectos salen «Sin entregables definidos». */
export const useDeliverables = (month: string, enabled: boolean) => useQuery({
  queryKey: [...homeKeys.all, 'deliverables', month], enabled,
  queryFn: async () => { try { return (await api().deliverables(month)) as { deliverables: unknown[]; logs: unknown[] }; } catch { return { deliverables: [], logs: [] }; } },
});

export const useMyDay = (meId: string, today: string) => useQuery({
  queryKey: [...homeKeys.all, 'day', meId, today], queryFn: async () => (await api().myDay(meId, today)) as MyDay,
});

export const useCollections = (today: string, grace: number, enabled: boolean) => useQuery({
  queryKey: [...homeKeys.all, 'collections', today, grace], enabled,
  queryFn: async () => overdueRows(await api().overdueInvoices(today), today, grace) as { count: number; rows: OverdueInvoice[] },
});

/** Primeros pasos: si la persona ocultó la guía (en la base o, si no está la migración, en el navegador), los datos de ejemplo y los conteos. */
export const useSetup = (session: Session) => useQuery({
  queryKey: [...homeKeys.all, 'setup', session.tenant.id, session.me.id],
  queryFn: async (): Promise<Setup> => {
    let local = false;
    try { local = localStorage.getItem(guideKey(session.tenant.id)) === '1'; } catch { /* sin almacenamiento */ }
    const [prefs, sample] = await Promise.all([
      (api().prefs(session.me.id) as Promise<Record<string, unknown>>).catch(() => null),
      (sampleInfo({ fresh: true }) as Promise<Sample>).catch(() => null),
    ]);
    // lo que quedó en el navegador pasa a la persona
    if (prefs && local && !prefs[GUIDE_PREF]) void (api().setPref(GUIDE_PREF, true) as Promise<unknown>).then(() => { try { localStorage.removeItem(guideKey(session.tenant.id)); } catch { /* nada */ } }, () => {});
    let counts: Record<string, number> | null = null;
    try { counts = (await api().setupCounts(session.me.id, sample)) as Record<string, number>; } catch { counts = null; }
    return { counts, sample, hidden: prefs ? !!prefs[GUIDE_PREF] || local : local };
  },
});

/** «Ocultar esta guía»: en la persona (todos sus dispositivos) o, si la base todavía no lo tiene, en el navegador. Devuelve dónde quedó. */
export async function hideGuide(tid: string): Promise<'everywhere' | 'browser'> {
  try { await api().setPref(GUIDE_PREF, true); return 'everywhere'; }
  catch { try { localStorage.setItem(guideKey(tid), '1'); } catch { /* nada */ } return 'browser'; }
}
