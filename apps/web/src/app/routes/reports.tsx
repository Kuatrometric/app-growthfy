// Reportes en React: la misma ruta que en la app de Alpine (#/reportes). ?tab=<pestaña> abre esa pestaña (Oportunidades: «Ver en Reportes» → sales)
// y ?client=<id> elige el cliente de los KPIs (la ficha del cliente: «KPIs de performance» → tab=kpis&client=<id>).
import { createRoute } from '@tanstack/react-router';
import { ReportsPage } from '../../features/reports/index.ts';
import { rootRoute } from './root.tsx';

function Reports() {
  const { tab, client } = reportsRoute.useSearch();
  return <ReportsPage key={(tab ?? '') + (client ?? '')} tab={tab} kpiClient={client} />;
}

export const reportsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/reportes',
  validateSearch: (s: Record<string, unknown>): { tab?: string; client?: string } => ({
    ...(typeof s.tab === 'string' ? { tab: s.tab } : {}),
    ...(typeof s.client === 'string' ? { client: s.client } : {}),
  }),
  component: Reports,
});
