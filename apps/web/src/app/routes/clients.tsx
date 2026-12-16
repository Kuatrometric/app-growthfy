// Clientes en React: la misma ruta que en la app de Alpine (#/clientes). ?open=<id> abre la ficha de ese cliente (las alertas, los links y
// «#/clientes/<uuid>» desde Alpine), con ?tab=<pestaña> si viene (Estrategia → «volver» abre la pestaña Estrategia); ?do=openCreate abre un
// cliente nuevo (Inicio → «Cargá tu primer cliente»). Al hacerlo se saca de la dirección, así recargar no lo repite.
import { createRoute, useNavigate } from '@tanstack/react-router';
import { ClientsPage } from '../../features/clients/index.ts';
import { rootRoute } from './root.tsx';

interface Search { open?: string; tab?: string; do?: string }
const str = (v: unknown) => (typeof v === 'string' && v ? v : undefined);

function Clients() {
  const s = clientsRoute.useSearch();
  const navigate = useNavigate();
  return <ClientsPage focus={s.open ?? ''} focusTab={s.tab ?? ''} create={s.do === 'openCreate'} onHandled={() => void navigate({ to: '/clientes', search: {}, replace: true })} />;
}

export const clientsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/clientes',
  validateSearch: (s: Record<string, unknown>): Search => Object.fromEntries(
    (['open', 'tab', 'do'] as const).map(k => [k, str(s[k])]).filter(([, v]) => v)) as Search,
  component: Clients,
});
