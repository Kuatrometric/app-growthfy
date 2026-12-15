// Lectura de Propuestas (packages/client/src/proposals: real o demo): propuestas, ítems, oportunidades, clientes, personas y links.
import { queryOptions, useQuery } from '@tanstack/react-query';
import { createQueryKeys } from '@growthfy/react';
import { api } from '@growthfy/client/proposals/index.js';
import type { ProposalsData } from '../types.ts';

export const proposalsKeys = createQueryKeys('proposals');

export const proposalsOptions = (tenantId: string) => queryOptions({
  queryKey: proposalsKeys.detail(tenantId),
  queryFn: () => api().load() as Promise<ProposalsData>,
});
export const useProposals = (tenantId: string) => useQuery(proposalsOptions(tenantId));
