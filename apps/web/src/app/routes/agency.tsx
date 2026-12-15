// Configuración en React: la misma ruta que en la app de Alpine (#/agencia). ?tab=<pestaña> abre esa pestaña (money, alerts, modules, notify…):
// así Inicio y la paleta llevan a «Tipos de cambio» o «Alertas». Se lee una vez al entrar.
import { createRoute } from '@tanstack/react-router';
import { AgencyPage } from '../../features/agency/index.ts';
import { rootRoute } from './root.tsx';

function Agency() {
  const s = agencyRoute.useSearch();
  return <AgencyPage initialTab={s.tab ?? ''} />;
}

export const agencyRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/agencia',
  validateSearch: (s: Record<string, unknown>): { tab?: string } => (typeof s.tab === 'string' && s.tab ? { tab: s.tab } : {}),
  component: Agency,
});
