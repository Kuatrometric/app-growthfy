// Lectura de Oportunidades (packages/client/src/crm: real o demo): oportunidades, personas, clientes, propuestas y tipos de cambio.
import { queryOptions, useQuery } from '@tanstack/react-query';
import { createQueryKeys } from '@growthfy/react';
import { api } from '@growthfy/client/crm/index.js';
import type { Activity, CrmData } from '../types.ts';

export const crmKeys = createQueryKeys('crm');

export const crmOptions = (tenantId: string) => queryOptions({
  queryKey: crmKeys.detail(tenantId),
  queryFn: () => api().board(tenantId) as Promise<CrmData>,
});
export const useCrm = (tenantId: string) => useQuery(crmOptions(tenantId));

/** Actividad de una oportunidad (se pide al abrir su panel). */
export const useActivity = (tenantId: string, dealId: string | null) => useQuery({
  queryKey: [...crmKeys.detail(tenantId), 'activity', dealId],
  queryFn: () => api().activity(tenantId, dealId) as Promise<Activity[]>,
  enabled: !!dealId,
});
