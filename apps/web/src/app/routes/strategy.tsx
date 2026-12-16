// Estrategia en React: la misma pantalla que en la app de Alpine (#/estrategia). ?client=<id> abre el editor de ese cliente (las alertas, los
// links y «#/estrategia/<uuid>» desde Alpine) y queda en la dirección mientras está abierto, así recargar vuelve al mismo; ?from=clients hace
// que «volver» lleve a la ficha del cliente. Con cambios sin guardar, irse a otra pantalla pregunta antes.
import { useRef } from 'react';
import { createRoute, useBlocker, useNavigate } from '@tanstack/react-router';
import { ConfirmDialog } from '../../components/confirm-dialog.tsx';
import { StrategyPage } from '../../features/strategy/index.ts';
import { rootRoute } from './root.tsx';

interface Search { client?: string; from?: string; status?: string }
const str = (v: unknown) => (typeof v === 'string' && v ? v : undefined);

function Strategy() {
  const s = strategyRoute.useSearch();
  const navigate = useNavigate();
  const dirty = useRef(false);
  const blocker = useBlocker({ shouldBlockFn: () => dirty.current, enableBeforeUnload: () => dirty.current, withResolver: true });
  return (<>
    <StrategyPage client={s.client} from={s.from} status={s.status} onDirtyChange={d => { dirty.current = d; }}
      onOpen={id => void navigate({ to: '/estrategia', search: { client: id } })}
      onBack={(id, toClient) => void (toClient ? navigate({ to: '/clientes', search: { open: id, tab: 'estrategia' } }) : navigate({ to: '/estrategia', search: {} }))} />
    <ConfirmDialog id="st-leave" open={blocker.status === 'blocked'} title="¿Descartar los cambios?" confirm="Descartar cambios" cancel="Seguir editando" destructive
      onConfirm={() => { dirty.current = false; blocker.proceed?.(); }} onCancel={() => blocker.reset?.()}>Hay cambios sin guardar. Si salís ahora, se pierden.</ConfirmDialog>
  </>);
}

export const strategyRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/estrategia',
  validateSearch: (s: Record<string, unknown>): Search => Object.fromEntries(
    (['client', 'from', 'status'] as const).map(k => [k, str(s[k])]).filter(([, v]) => v)) as Search,
  component: Strategy,
});
