// Oportunidades en React: la misma ruta que en la app de Alpine (#/comercial). ?deal=<id> abre esa oportunidad (las alertas y los links);
// ?new=1&client=<id>&stage=<etapa> abre el formulario de una nueva. Al hacerlo se saca de la dirección, así recargar no lo repite.
import { useMemo } from 'react';
import { createRoute, useNavigate } from '@tanstack/react-router';
import { CrmPage } from '../../features/crm/index.ts';
import { rootRoute } from './root.tsx';

interface Search { deal?: string; new?: string; client?: string; stage?: string }
const str = (v: unknown) => (typeof v === 'string' && v ? v : undefined);

function Crm() {
  const s = crmRoute.useSearch();
  const navigate = useNavigate();
  const createFor = useMemo(() => (s.new || s.client ? { client_id: s.client ?? '', stage: s.stage ?? 'lead' } : null), [s.new, s.client, s.stage]);
  return <CrmPage focusDeal={s.deal ?? ''} createFor={createFor} onHandled={() => void navigate({ to: '/comercial', search: {}, replace: true })} />;
}

export const crmRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/comercial',
  validateSearch: (s: Record<string, unknown>): Search => Object.fromEntries(
    (['deal', 'new', 'client', 'stage'] as const).map(k => [k, str(s[k])]).filter(([, v]) => v)) as Search,
  component: Crm,
});
