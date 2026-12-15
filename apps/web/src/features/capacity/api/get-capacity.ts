// Lecturas de Capacidad (packages/client/src/capacity: real o demo): personas, clientes y proyectos, y la planificación de unas semanas
// con lo cargado en Horas para las pasadas.
import { keepPreviousData, queryOptions, useQuery } from '@tanstack/react-query';
import { createQueryKeys } from '@growthfy/react';
import { api } from '@growthfy/client/capacity/index.js';
import { P, planRange, realByMemberWeek } from '@growthfy/client/capacity/model.js';
import { withClientArchive } from '@growthfy/core/agency.js';
import type { Session } from '../../../lib/client.ts';
import type { Allocation, Plan, Refs } from '../types.ts';

export const capacityKeys = createQueryKeys('capacity');

export const capacityRefsOptions = (tenantId: string) => queryOptions({
  queryKey: capacityKeys.detail('refs:' + tenantId),
  queryFn: async (): Promise<Refs> => {
    const d = (await api().refs(tenantId)) as Refs;
    return { ...d, projects: withClientArchive(d.projects, d.clients) as Refs['projects'] };   // un proyecto de un cliente archivado cuenta como archivado
  },
});
export const useCapacityRefs = (tenantId: string) => useQuery(capacityRefsOptions(tenantId));

interface Range { from: string; to: string; realFrom: string; realTo: string; hasPast: boolean }

/** La planificación de unas semanas (meses completos) y lo real. Sin el módulo Horas no hay «real» que superponer. */
export function capacityPlanOptions(session: Session, weeks: string[]) {
  const tid = (session.tenant as { id: string }).id, r = planRange(weeks, session.today) as Range, hoursOn = session.hoursOn;
  return queryOptions({
    queryKey: capacityKeys.list({ tid, ...r, hoursOn }),
    queryFn: async (): Promise<Plan> => {
      const [allocs, real] = await Promise.all([
        api().allocations(tid, r.from, r.to) as Promise<Allocation[]>,
        !hoursOn ? null : r.hasPast ? (api().entries(tid, r.realFrom, r.realTo) as Promise<unknown[] | null>).catch(() => null) : [],
      ]);
      return { allocs, real: real ? (realByMemberWeek(real) as Record<string, number>) : null, realAll: session.has(P.H_ALL) };
    },
  });
}
/** Al cambiar de semanas se sigue viendo lo anterior (atenuado) hasta que llega lo nuevo. */
export const useCapacityPlan = (session: Session, weeks: string[]) => useQuery({ ...capacityPlanOptions(session, weeks), placeholderData: keepPreviousData });
