// Pantalla Clientes: lista (sin el cliente interno) con estado, salud, responsable, fee mensual y saldo, y la ficha de cada cliente.
// La misma pantalla que apps/app/features/clients/; reglas y cálculos en packages/client/src/clients/model.js.
// Permisos: clientes:view ve, clientes:manage crea y edita; archivar y eliminar piden además agencia:manage (dueño o dirección).
import { useEffect, useRef, useState } from 'react';
import { shortcutBlocked, useShortcuts } from '@growthfy/react';
import { HEALTH_PACE, STATUS_CLASS, matchClient, statusGroup } from '@growthfy/client/clients/model.js';
import * as A from '@growthfy/core/agency.js';
import { ChipSelect } from '../../../components/chip-select.tsx';
import { Icon } from '../../../components/icon.tsx';
import { ModulePage } from '../../../components/module-page.tsx';
import { useCurrentSession } from '../../../lib/session-context.ts';
import { toast } from '../../../lib/toast.ts';
import { useClients, useSample } from '../api/get-clients.ts';
import { explain, useClientActions } from '../api/client-actions.ts';
import type { Row } from '../types.ts';
import { ClientDrawer, type Opened } from './client-drawer.tsx';
import { hueStyle, initials, lbl, useClientsView, type ClientsView } from './view.ts';

type Show = 'active' | 'paused' | 'churned' | 'all';

interface Props {
  /** Abrir este cliente (#/clientes?open=<id>: las alertas y los links, también desde Alpine) y, si viene, en esta pestaña. */
  focus?: string;
  focusTab?: string;
  /** ?do=openCreate: abrir el formulario de un cliente nuevo. */
  create?: boolean;
  /** Avisa que ya se abrió, para sacarlo de la dirección. */
  onHandled?: () => void;
}

export function ClientsPage({ focus = '', focusTab = '', create = false, onHandled }: Props) {
  const query = useClients(useCurrentSession());
  const data = query.data;
  const view = useClientsView(data);
  const { fmt, session } = view;
  const tid = (session.tenant as { id: string }).id;
  const actions = useClientActions(tid);
  const sample = useSample().data;
  const canView = session.has('clientes:view') as boolean;

  const [q, setQ] = useState('');
  const [show, setShow] = useState<Show>('active');
  const [owner, setOwner] = useState('');
  const [archived, setArchived] = useState(false);
  const [opened, setOpened] = useState<Opened | null>(null);
  const search = useRef<HTMLInputElement>(null);
  const handled = useRef('');

  const clients = data?.clients ?? [];
  const rows = clients.map(view.decorate);
  const live = clients.filter(c => !c.archived_at);
  const n = (g: string) => live.filter(c => statusGroup(c.status) === g).length;
  const od = view.canBilling ? (data?.invoices ?? []).filter(i => i.status === 'issued' && A.balanceOf(i) > 0 && A.invoiceDisplayStatus(i, view.today, view.grace) === 'overdue') : [];
  const counts = {
    active: n('active'), paused: n('paused'), churned: n('churned'), all: live.length, archived: clients.length - live.length,
    onboarding: live.filter(c => c.status === 'onboarding').length, risk: live.filter(c => statusGroup(c.status) === 'active' && c.health === 'risk').length,
    overdue: new Set(od.map(i => i.client_id)).size, overdueInv: od.length,
  };
  const meId = view.me?.id;
  const ownerIds = new Set(clients.map(c => c.owner_id).filter(Boolean));
  const owners = (data?.members ?? []).filter(m => ownerIds.has(m.id));
  const shown = rows.filter(c => (archived ? !!c.archived_at : !c.archived_at && (show === 'all' || statusGroup(c.status) === show))
    && (!owner || (owner === 'none' ? !c.owner_id : owner === 'me' ? c.owner_id === meId : c.owner_id === owner)) && matchClient(c, q))
    .sort((a, b) => a.name.localeCompare(b.name, 'es'));
  const filtered = !!(q || owner || archived || show !== 'active');
  const clearFilters = () => { setQ(''); setOwner(''); setArchived(false); setShow('active'); };
  const ownerLabel = !owner ? 'Responsable' : owner === 'me' ? 'Mis clientes' : owner === 'none' ? 'Sin asignar' : view.memberName(owner) || 'Responsable';
  const visible = live;
  const ownerOptions = [{ id: '', label: 'Todos los responsables', count: visible.length },
    ...(owners.some(m => m.id === meId) ? [{ id: 'me', label: 'Mis clientes', count: visible.filter(c => c.owner_id === meId).length }] : []),
    ...owners.map(m => ({ id: m.id, label: m.name, count: visible.filter(c => c.owner_id === m.id).length })),
    { id: 'none', label: 'Sin asignar', count: visible.filter(c => !c.owner_id).length }];

  const openClient = (id: string, tab = '') => setOpened({ id, tab, n: Date.now() });
  const openCreate = () => {
    if (!view.canManage) { toast('error', 'No tenés permiso para crear clientes', 'Pedile a quien administra la agencia que te dé «Crear y editar clientes».'); return; }
    setOpened({ id: null, tab: 'datos', n: Date.now() });
  };

  // Desde una alerta, un link u otra pantalla: abre o crea una vez, cuando están los datos.
  useEffect(() => {
    const key = focus ? 'open:' + focus + ':' + focusTab : create ? 'new' : '';
    if (!key || !data || handled.current === key) return;
    handled.current = key;
    if (focus) {
      if (clients.some(c => c.id === focus)) openClient(focus, focusTab);
      else toast('error', 'No se encontró el cliente', 'Puede que no exista o que no tengas acceso.');
    } else openCreate();
    onHandled?.();
  }, [focus, focusTab, create, data]);

  // «/» busca y C crea: los mismos atajos que en Alpine.
  useShortcuts(e => {
    if (opened || shortcutBlocked(e)) return;
    if (e.key === '/') { e.preventDefault(); search.current?.focus(); }
    else if (e.key.toLowerCase() === 'c' && view.canManage) { e.preventDefault(); openCreate(); }
  }, canView);

  const ready = !!data;
  const loading = query.isPending;
  const loadError = query.error ? explain(query.error) : '';
  const dots = loading && !clients.length;

  return (
    <ModulePage id="clients" className="cl-page">
      <div className="page-head">
        <div>
          <h1>Clientes</h1>
          <p className="muted small">{view.canFees || view.canBilling ? 'Datos fiscales, contactos, accesos, onboarding, historial, fee y saldo.' : 'Datos fiscales, contactos, accesos, onboarding, historial y estrategia.'}</p>
        </div>
        <div className="row">
          {view.canManage && <a className="btn" data-variant="outline" data-size="sm" href={view.link('import', { params: { kind: 'clients' } })}><Icon name="import" />Importar</a>}
          {view.canManage && <button type="button" className="btn" data-size="sm" onClick={openCreate}><Icon name="plus" />Nuevo cliente <kbd className="kbd ml-xs">C</kbd></button>}
        </div>
      </div>

      {!canView ? (
        <div className="empty-state" data-kind="denied"><span className="ic"><Icon name="lock" /></span><strong>No tenés acceso a Clientes</strong>
          <span className="small">Pedile a quien administra la agencia el permiso «Ver clientes».</span></div>
      ) : (<>
        {!loadError && (
          <div className="stats cl-stats">
            <div className="stat static"><span className="stat-label"><Icon name="building" className="i sm" />Activos</span>
              <span className="stat-value">{dots ? '…' : fmt.num(counts.active, 0)}</span>
              <span className="stat-foot">{counts.onboarding ? fmt.plural(counts.onboarding, 'en onboarding', 'en onboarding') : 'Ninguno en onboarding'}</span></div>
            <div className="stat static"><span className="stat-label"><span className="pace-dot pace-over" aria-hidden="true" />En riesgo</span>
              <span className={'stat-value' + (counts.risk ? ' danger' : '')}>{dots ? '…' : fmt.num(counts.risk, 0)}</span>
              <span className="stat-foot">Según la salud de cada cliente</span></div>
            <div className="stat static"><span className="stat-label"><Icon name="pause" className="i sm" />En pausa</span>
              <span className="stat-value">{dots ? '…' : fmt.num(counts.paused, 0)}</span>
              <span className="stat-foot">{counts.paused ? 'Servicio detenido por ahora' : 'Ningún servicio detenido'}</span></div>
            {view.canBilling ? (
              <div className="stat static"><span className="stat-label"><Icon name="alert" className="i sm" /><span className="hide-sm">Con deuda vencida</span><span className="cl-sm-inline">Deuda vencida</span></span>
                <span className={'stat-value' + (counts.overdue ? ' danger' : '')}>{dots ? '…' : fmt.num(counts.overdue, 0)}</span>
                <span className="stat-foot">{counts.overdueInv ? fmt.plural(counts.overdue, 'cliente', 'clientes') + ' · ' + fmt.plural(counts.overdueInv, 'factura vencida', 'facturas vencidas') : 'Ninguna factura vencida'}</span></div>
            ) : (
              <div className="stat static"><span className="stat-label"><Icon name="inbox" className="i sm" />Archivados</span>
                <span className="stat-value">{fmt.num(counts.archived, 0)}</span><span className="stat-foot">Fuera de la lista</span></div>
            )}
          </div>
        )}

        {loadError && (
          <div className="alert" data-variant="destructive" role="alert"><Icon name="alert" />
            <section><p><strong>No se pudo cargar la lista de clientes.</strong> <span>{loadError}</span></p>
              <div className="mt-xs"><button type="button" className="btn" data-variant="outline" data-size="sm" onClick={() => void query.refetch()}><Icon name="refresh" />Reintentar</button></div></section></div>
        )}

        <div className="toolbar">
          <label className="search-field"><span className="sr-only">Buscar cliente</span><Icon name="search" />
            <input ref={search} className="input" type="search" placeholder="Cliente o CUIT…" value={q} onChange={e => setQ(e.target.value)}
              onKeyDown={e => { if (e.key === 'Escape') { setQ(''); e.currentTarget.blur(); } }} />{!q && <kbd className="kbd">/</kbd>}</label>
          <div className={'segmented seg-scroll' + (archived ? ' is-off' : '')} role="group" aria-label="Estado">
            {([['active', 'Activos'], ['paused', 'En pausa'], ['churned', 'Perdidos'], ['all', 'Todos']] as [Show, string][]).map(([k, label]) => (
              <button key={k} type="button" aria-pressed={!archived && show === k} onClick={() => { setShow(k); setArchived(false); }}>{label} <span className="muted tnum">{counts[k]}</span></button>
            ))}
          </div>
          <ChipSelect icon="user" label={ownerLabel} ariaLabel="Responsable" value={owner} options={ownerOptions} onChange={setOwner} />
          {(counts.archived > 0 || archived) && (
            <button type="button" className={'chip-btn' + (archived ? ' on' : '')} aria-pressed={archived} onClick={() => setArchived(!archived)}>
              <Icon name="inbox" className="i sm" />Archivados <span className="n">{counts.archived}</span></button>
          )}
          {filtered && <button type="button" className="link-btn link-u xs" onClick={clearFilters}>Limpiar filtros</button>}
          <span className="grow" />
          {clients.length > 0 && <span className="muted xs">{fmt.num(shown.length, 0) + ' de ' + fmt.plural(clients.length, 'cliente', 'clientes')}</span>}
        </div>

        {dots && (
          <div className="list-wrap" aria-busy="true" aria-label="Cargando clientes">
            <div className="stack-xs cl-skel">{[1, 2, 3, 4, 5].map(k => <div key={k} className="skeleton row" />)}</div>
          </div>
        )}

        {shown.length > 0 && (
          <div className="list-wrap">
            <table className="tbl cl-tbl">
              <thead><tr><th>Cliente</th><th>Estado</th><th className="hide-sm cl-w-health">Salud</th><th className="hide-sm cl-w-owner">Responsable</th>
                {view.canFees && <th className="num">Fee mensual</th>}{view.canBilling && <th className="num">Saldo</th>}</tr></thead>
              <tbody>
                {shown.map(c => <ClientRow key={c.id} c={c} view={view} sample={!!sample?.has('client', c.id)} onOpen={() => openClient(c.id)} />)}
              </tbody>
            </table>
          </div>
        )}

        {ready && !loadError && !shown.length && (
          <div className="empty-state"><span className="ic"><Icon name="building" /></span>
            <strong>{!clients.length ? 'Todavía no hay clientes' : archived && !counts.archived ? 'No hay clientes archivados' : 'Ningún cliente coincide'}</strong>
            <span className="small">{!clients.length ? (view.canManage ? 'Creá el primero: se arma solo su checklist de onboarding.' : 'Cuando la agencia cargue clientes, los vas a ver acá.')
              : archived && !counts.archived ? 'Cuando archives uno, lo vas a encontrar acá.' : 'Probá con otra búsqueda o sacá algún filtro.'}</span>
            {!clients.length && view.canManage && <button type="button" className="btn" data-size="sm" onClick={openCreate}><Icon name="plus" />Nuevo cliente</button>}
            {clients.length > 0 && filtered && <button type="button" className="btn" data-variant="outline" data-size="sm" onClick={clearFilters}>Limpiar filtros</button>}
          </div>
        )}
      </>)}

      {opened && data && (
        <ClientDrawer key={opened.n} opened={opened} data={data} view={view} actions={actions} reload={() => query.refetch()}
          onOpen={setOpened} onClose={() => setOpened(null)} />
      )}
    </ModulePage>
  );
}

function ClientRow({ c, view, sample, onOpen }: { c: Row; view: ClientsView; sample: boolean; onOpen: () => void }) {
  const { fmt } = view;
  const owner = view.memberName(c.owner_id);
  return (
    <tr tabIndex={0} onClick={onOpen} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); onOpen(); } }} aria-label={'Abrir ' + c.name} className={c.archived_at ? 'is-archived' : undefined}>
      <td className="c-main"><div className="row">
        <span className="client-mark" style={hueStyle(c.id)} aria-hidden="true">{initials(c.name)}</span>
        <div className="cl-min0"><div className="t-title cl-name">{c.name}</div>
          <div className="t-sub"><span>{c.industry || lbl('taxCondition', c.tax_condition)}</span>{c.owner_id && <span className="cl-sm-inline"> · <span className="nowrap">{owner}</span></span>}</div></div></div></td>
      <td className="c-status"><div className="cl-status">
        <span className={'badge ' + (STATUS_CLASS[c.status] ?? '')} data-variant="outline">{lbl('clientStatus', c.status)}</span>
        {c.archived_at && <span className="badge" data-variant="outline">Archivado</span>}
        {sample && <span className="badge" data-variant="secondary" title="Dato de ejemplo: se borra desde Inicio">Ejemplo</span>}
        {c.status !== 'churned' && c.health && c.health !== 'good' && <span className="cl-sm-health xs"><span className={'pace-dot ' + (HEALTH_PACE[c.health] ?? '')} aria-hidden="true" /><span>{lbl('health', c.health)}</span></span>}
      </div></td>
      <td className="hide-sm c-health">{c.status !== 'churned'
        ? <span className="row gap-xs small"><span className={'pace-dot ' + (HEALTH_PACE[c.health] ?? '')} aria-hidden="true" /><span>{lbl('health', c.health)}</span></span>
        : <span className="muted">—</span>}</td>
      <td className="hide-sm c-owner">{c.owner_id
        ? <div className="row gap-sm"><span className="av" style={hueStyle(c.owner_id)} aria-hidden="true">{initials(owner)}</span><span className="small">{owner}</span></div>
        : <span className="muted">Sin asignar</span>}</td>
      {view.canFees && (
        <td className="num c-fee ctx" data-label="Fee mensual">
          {c.fees.map(m => <div key={m.currency} className="money">{fmt.fmtCentsShort(m.cents, m.currency)}</div>)}
          {!c.fees.length && <span className="muted">—</span>}</td>
      )}
      {view.canBilling && (
        <td className="num c-bal key" data-label="Saldo">
          {c.bal.open.map(m => <div key={m.currency} className="money">{fmt.fmtCentsShort(m.cents, m.currency)}</div>)}
          {!c.bal.open.length && <span className="cl-ok"><Icon name="check" className="i sm" />Al día</span>}
          {c.bal.overdueCount > 0 && <div className="cl-overdue" title={'Vencido: ' + view.moneyText(c.bal.overdue, false)}>
            <Icon name="alert" className="i sm" /><span>{c.bal.overdueCount === 1 ? '1 vencida' : c.bal.overdueCount + ' vencidas'}</span></div>}</td>
      )}
    </tr>
  );
}
