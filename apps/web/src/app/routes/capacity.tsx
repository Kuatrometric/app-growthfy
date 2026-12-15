// Capacidad en React: la misma ruta que en la app de Alpine (#/capacidad). ?member=<id> muestra a esa persona (lo usan las alertas de
// sobreasignación, también desde Alpine: go('capacity', { member })); al mostrarla se saca de la dirección, así recargar no la repite.
import { createRoute, useNavigate } from '@tanstack/react-router';
import { CapacityPage } from '../../features/capacity/index.ts';
import { useCurrentSession } from '../../lib/session-context.ts';
import { screenHref } from '../../lib/screens.ts';
import { rootRoute } from './root.tsx';

function Capacity() {
  const { member } = capacityRoute.useSearch();
  const session = useCurrentSession();
  const navigate = useNavigate();
  return <CapacityPage focusMember={member ?? ''} timeHref={screenHref('time', session.me?.id)}
    onFocused={() => void navigate({ to: '/capacidad', search: {}, replace: true })} />;
}

export const capacityRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/capacidad',
  validateSearch: (s: Record<string, unknown>): { member?: string } => (typeof s.member === 'string' ? { member: s.member } : {}),
  component: Capacity,
});
