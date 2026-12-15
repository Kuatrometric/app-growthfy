// Propuestas en React: la misma ruta que en la app de Alpine (#/propuestas). ?proposal=<id> abre esa propuesta (las alertas y Oportunidades);
// ?new=1&deal=<id>&client=<id> arma una nueva para esa oportunidad o ese cliente. Al hacerlo se saca de la dirección, así recargar no lo repite.
import { useMemo } from 'react';
import { createRoute, useNavigate } from '@tanstack/react-router';
import { ProposalsPage } from '../../features/proposals/index.ts';
import { rootRoute } from './root.tsx';

interface Search { proposal?: string; new?: string; deal?: string; client?: string }
const str = (v: unknown) => (typeof v === 'string' && v ? v : undefined);

function Proposals() {
  const s = proposalsRoute.useSearch();
  const navigate = useNavigate();
  const createFor = useMemo(() => (s.new || s.deal || s.client ? { deal_id: s.deal ?? '', client_id: s.client ?? '' } : null), [s.new, s.deal, s.client]);
  return <ProposalsPage focusProposal={s.proposal ?? ''} createFor={createFor} onHandled={() => void navigate({ to: '/propuestas', search: {}, replace: true })} />;
}

export const proposalsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/propuestas',
  validateSearch: (s: Record<string, unknown>): Search => Object.fromEntries(
    (['proposal', 'new', 'deal', 'client'] as const).map(k => [k, str(s[k])]).filter(([, v]) => v)) as Search,
  component: Proposals,
});
