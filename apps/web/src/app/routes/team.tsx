// Equipo en React: la misma ruta que en la app de Alpine (#/equipo). ?person=<id> abre la ficha de esa persona o IA (lo usan las alertas,
// también desde Alpine: go('team', { person })); al abrirla se saca de la dirección, así recargar no la repite.
import { createRoute, useNavigate } from '@tanstack/react-router';
import { TeamPage } from '../../features/team/index.ts';
import { rootRoute } from './root.tsx';

function Team() {
  const { person } = teamRoute.useSearch();
  const navigate = useNavigate();
  return <TeamPage focusPerson={person ?? ''} onFocused={() => void navigate({ to: '/equipo', search: {}, replace: true })} />;
}

export const teamRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/equipo',
  validateSearch: (s: Record<string, unknown>): { person?: string } => (typeof s.person === 'string' ? { person: s.person } : {}),
  component: Team,
});
