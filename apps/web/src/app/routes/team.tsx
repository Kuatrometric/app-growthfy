// Equipo en React: la misma ruta que en la app de Alpine (#/equipo). ?person=<id> abre la ficha de esa persona o IA (lo usan las alertas,
// también desde Alpine: go('team', { person })) y ?invite=1 abre «Invitar» (los primeros pasos de Inicio); al abrirlos se sacan de la dirección,
// así recargar no los repite.
import { createRoute, useNavigate } from '@tanstack/react-router';
import { TeamPage } from '../../features/team/index.ts';
import { rootRoute } from './root.tsx';

function Team() {
  const { person, invite } = teamRoute.useSearch();
  const navigate = useNavigate();
  return <TeamPage focusPerson={person ?? ''} invite={invite === '1'} onFocused={() => void navigate({ to: '/equipo', search: {}, replace: true })} />;
}

export const teamRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/equipo',
  validateSearch: (s: Record<string, unknown>): { person?: string; invite?: string } => ({
    ...(typeof s.person === 'string' ? { person: s.person } : {}),
    ...(s.invite === '1' || s.invite === 1 ? { invite: '1' } : {}),
  }),
  component: Team,
});
