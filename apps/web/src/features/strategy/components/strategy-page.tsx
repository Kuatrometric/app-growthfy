// Pantalla Estrategia: la lista de clientes con su estrategia y, con ?client=<id>, el editor de la de ese cliente.
// La misma pantalla que apps/app/features/strategy/; lo puro es de packages/client/src/strategy/model.js.
// Permisos: clientes:view o contenidos:view ven; clientes:manage o contenidos:manage editan (la base valida de nuevo).
import { useEffect } from 'react';
import { Icon } from '../../../components/icon.tsx';
import { ModulePage } from '../../../components/module-page.tsx';
import { useCurrentSession } from '../../../lib/session-context.ts';
import { toast } from '../../../lib/toast.ts';
import { useStrategies } from '../api/get-strategy.ts';
import { explain, useStrategyActions } from '../api/strategy-actions.ts';
import { StrategyEditor } from './strategy-editor.tsx';
import { StrategyList } from './strategy-list.tsx';
import { useStrategyView } from './view.ts';

interface Props {
  /** El cliente cuya estrategia está abierta (?client=<id>); vacío, la lista. */
  client?: string;
  /** ?from=clients: se entró desde la ficha del cliente y «volver» lleva ahí. */
  from?: string;
  /** ?status=none: la lista arranca filtrada (el buscador: «Clientes sin estrategia»). */
  status?: string;
  onOpen: (id: string) => void;
  /** Volver del editor: a la lista, o a la ficha del cliente si se entró por ahí. */
  onBack: (id: string, toClient: boolean) => void;
  onDirtyChange?: (dirty: boolean) => void;
}

export function StrategyPage({ client = '', from = '', status = '', onOpen, onBack, onDirtyChange }: Props) {
  const query = useStrategies(useCurrentSession());
  const data = query.data;
  const view = useStrategyView(data);
  const actions = useStrategyActions(view.tid);
  const current = client ? data?.clients.find(c => c.id === client) ?? null : null;

  // Un link a un cliente que no existe (o al que no hay acceso): se avisa y se vuelve a la lista.
  useEffect(() => {
    if (client && data && !current) { toast('error', 'No se encontró el cliente', 'Puede que no exista o que no tengas acceso.'); onBack(client, false); }
  }, [client, data, current]);

  return (
    <ModulePage id="strategy" className="st-page">
      {!view.canView ? (
        <div className="empty-state" data-kind="denied"><span className="ic"><Icon name="lock" /></span><strong>No tenés acceso a Estrategia</strong>
          <span className="small">Pedile a quien administra la agencia el permiso «Ver clientes» o «Ver contenidos».</span></div>
      ) : current ? (
        <StrategyEditor key={current.id} client={current} view={view} actions={actions} fromClient={from === 'clients'} onDirtyChange={onDirtyChange}
          onBack={() => onBack(current.id, from === 'clients')} />
      ) : client ? (
        <div className="list-wrap" aria-busy="true" aria-label="Cargando la estrategia"><div className="stack-xs st-skel">{[1, 2, 3].map(k => <div key={k} className="skeleton row" />)}</div></div>
      ) : (
        <StrategyList view={view} loading={query.isPending} error={query.error ? explain(query.error) : ''} onRetry={() => void query.refetch()} onOpen={onOpen}
          initial={status ? { status } : undefined} />
      )}
    </ModulePage>
  );
}
