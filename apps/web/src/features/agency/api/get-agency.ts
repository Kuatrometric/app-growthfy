// Lectura de Configuración: la agencia, su configuración, los tipos de cambio y las monedas en uso; aparte, las notificaciones de la agencia.
import { queryOptions, useQuery } from '@tanstack/react-query';
import { createQueryKeys } from '@growthfy/react';
import { api } from '@growthfy/client/agency/index.js';
import { api as notifyApi } from '@growthfy/client/notifications/index.js';
import type { AgencyData, NotifySettings } from '../types.ts';

export const agencyKeys = createQueryKeys('agency');

export const agencyOptions = (tenantId: string) => queryOptions({
  queryKey: agencyKeys.detail(tenantId),
  queryFn: () => api().load(tenantId) as Promise<AgencyData>,
});
export const useAgency = (tenantId: string) => useQuery(agencyOptions(tenantId));

/** La fila de notify_settings (null si la agencia nunca la guardó). Se pide al abrir la pestaña. */
export const useNotifySettings = (tenantId: string, enabled: boolean) => useQuery({
  queryKey: [...agencyKeys.detail(tenantId), 'notify'],
  queryFn: () => notifyApi().loadSettings(tenantId) as Promise<Partial<NotifySettings> | null>,
  enabled,
});
