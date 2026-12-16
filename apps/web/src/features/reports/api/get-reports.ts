// Lecturas de Reportes (packages/client/src/reports: real o demo): el reporte del rango, las oportunidades, los clientes de KPIs y sus KPIs.
import { useQuery } from '@tanstack/react-query';
import { createQueryKeys } from '@growthfy/react';
import { api } from '@growthfy/client/reports/index.js';
import type { Deal, Kpi, KpiClient, Rate, Reports } from '../types.ts';

export const reportKeys = createQueryKeys('reports');

export const useReports = (from: string, to: string, enabled: boolean) => useQuery({
  queryKey: [...reportKeys.all, 'range', from, to], enabled, placeholderData: prev => prev,
  queryFn: () => api().reports(from, to) as Promise<Reports>,
});

/** Cotizaciones: las usan Comercial y KPIs para pasar todo a una moneda. */
export const useRates = (enabled: boolean) => useQuery({ queryKey: [...reportKeys.all, 'rates'], enabled, queryFn: () => api().rates() as Promise<Rate[]> });

/** Todas las oportunidades: el rango se aplica en dealBreakdowns. */
export const useDeals = (enabled: boolean) => useQuery({ queryKey: [...reportKeys.all, 'deals'], enabled, queryFn: () => api().deals() as Promise<Deal[]> });

export const useKpiClients = (enabled: boolean) => useQuery({ queryKey: [...reportKeys.all, 'kpi-clients'], enabled, queryFn: () => api().kpiClients() as Promise<KpiClient[]> });

export const useKpis = (clientId: string) => useQuery({
  queryKey: [...reportKeys.all, 'kpis', clientId], enabled: !!clientId,
  queryFn: () => api().kpis(clientId) as Promise<Kpi[]>,
});
