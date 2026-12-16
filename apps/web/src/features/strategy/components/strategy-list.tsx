// Lista de Estrategia: un renglón por cliente activo con el estado de su estrategia, la completitud, la paleta y la última versión.
// Los KPIs también filtran. La misma lista que apps/app/features/strategy/strategy.html (sección «Lista»).
import { useRef, useState } from 'react';
import { shortcutBlocked, useShortcuts } from '@growthfy/react';
import { EMPTY_FILTERS, STATUSES, STATUS_CLASS, STATUS_ICON, STATUS_LABEL } from '@growthfy/client/strategy/model.js';
import { ChipSelect } from '../../../components/chip-select.tsx';
import { Icon } from '../../../components/icon.tsx';
import { isMac } from '../../../lib/env.ts';
import { hueStyle, initials, lbl, type Row, type StrategyView } from './view.ts';

type Filters = ReturnType<typeof EMPTY_FILTERS>;

interface Props {
  view: StrategyView;
  loading: boolean;
  error: string;
  onRetry: () => void;
  onOpen: (id: string) => void;
  /** Filtros con los que arranca (?status=none desde el buscador: «Clientes sin estrategia»). */
  initial?: Partial<Filters>;
}

export function StrategyList({ view, loading, error, onRetry, onOpen, initial }: Props) {
  const { fmt, rows } = view;
  const [f, setF] = useState<Filters>(() => ({ ...EMPTY_FILTERS(), ...initial }));
  const search = useRef<HTMLInputElement>(null);
  const set = (patch: Partial<Filters>) => setF(x => ({ ...x, ...patch }));

  const base = rows.filter(r => r.status !== 'churned');
  const n = (st: string) => base.filter(r => r.st === st).length;
  const withS = base.filter(r => r.s);
  const kpis = { total: base.length, approved: n('approved'), in_review: n('in_review'), none: n('none'), draft: n('draft'),
    avg: withS.length ? Math.round(withS.reduce((a, r) => a + r.pct, 0) / withS.length) : 0, withCount: withS.length };
  const pool = rows.filter(r => f.churned || r.status !== 'churned');
  const statusCount = (st: string) => pool.filter(r => r.st === st).length;
  const ownerIds = new Set(rows.map(c => c.owner_id).filter(Boolean));
  const owners = view.members.filter(m => ownerIds.has(m.id));
  const meId = view.me?.id;
  const q = f.q.trim().toLowerCase();
  const shown = pool.filter(r => (!f.status || r.st === f.status)
    && (!f.owner || (f.owner === 'me' ? r.owner_id === meId : r.owner_id === f.owner))
    && (!f.content || r.contentRetainer)
    && (!q || [r.name, r.industry, r.s?.summary, r.s?.tone_of_voice, ...r.colors.map(c => c.name + ' ' + c.hex)].join(' ').toLowerCase().includes(q)))
    .sort((a, b) => STATUSES.indexOf(a.st) - STATUSES.indexOf(b.st) || a.name.localeCompare(b.name, 'es'));
  const filtered = !!(f.q || f.status || f.owner || f.content || f.churned);
  const clear = () => setF(EMPTY_FILTERS());
  const toggleStatus = (st: string) => set({ status: f.status === st ? '' : st });
  const ownerLabel = !f.owner ? 'Responsable' : f.owner === 'me' ? 'Mis clientes' : view.memberName(f.owner) || 'Responsable';
  const ownerOptions = [{ id: '', label: 'Todos los responsables', count: pool.length },
    ...(owners.some(m => m.id === meId) ? [{ id: 'me', label: 'Mis clientes', count: pool.filter(r => r.owner_id === meId).length }] : []),
    ...owners.map(m => ({ id: m.id, label: m.name, count: pool.filter(r => r.owner_id === m.id).length }))];
  const anyContent = rows.some(r => r.contentRetainer);
  const dots = loading && !rows.length;
  const v = (x: number) => (dots ? '…' : fmt.num(x, 0));

  useShortcuts(e => { if (e.key === '/' && !shortcutBlocked(e)) { e.preventDefault(); search.current?.focus(); } });

  return (
    <div className="stack-lg st-list">
      <div className="page-head">
        <div>
          <h1>Estrategia</h1>
          <p className="muted small">El brief vivo de cada cliente: negocio, tono, identidad, pilares y canales.</p>
        </div>
      </div>

      {error && (
        <div className="alert" data-variant="destructive" role="alert"><Icon name="alert" />
          <section><p><strong>No se pudieron cargar las estrategias.</strong> <span>{error}</span>{' '}
            <button type="button" className="link-btn link-u" onClick={onRetry}>Reintentar</button></p></section></div>
      )}

      {!error && (
        <div className="stats st-stats">
          <button type="button" className="stat" aria-pressed={f.status === 'approved'} onClick={() => toggleStatus('approved')}>
            <span className="stat-label"><span className="st-dot st-approved" aria-hidden="true" /><span className="st-long">Con estrategia aprobada</span><span className="st-short">Aprobadas</span></span>
            <span className="stat-value">{v(kpis.approved)}</span>
            <span className="stat-foot">{'de ' + fmt.plural(kpis.total, 'cliente activo', 'clientes activos')}</span>
          </button>
          <button type="button" className="stat" aria-pressed={f.status === 'in_review'} onClick={() => toggleStatus('in_review')}>
            <span className="stat-label"><span className="st-dot st-in_review" aria-hidden="true" /><span className="st-long">Enviadas al cliente</span><span className="st-short">Enviadas</span></span>
            <span className="stat-value">{v(kpis.in_review)}</span>
            <span className="stat-foot"><span className="st-long">{kpis.in_review ? 'Las aprueba desde el portal' : 'Nada esperando al cliente'}</span><span className="st-short">{kpis.in_review ? 'Las aprueba en el portal' : 'Nada pendiente'}</span></span>
          </button>
          <button type="button" className="stat" aria-pressed={f.status === 'none'} onClick={() => toggleStatus('none')}>
            <span className="stat-label"><span className="st-dot st-none" aria-hidden="true" />Sin estrategia</span>
            <span className="stat-value">{v(kpis.none)}</span>
            <span className="stat-foot"><span className="st-long">{kpis.none ? 'Armala antes de producir' : 'Todos tienen la suya'}</span><span className="st-short">{kpis.none ? 'Armala primero' : 'Todos la tienen'}</span></span>
          </button>
          <div className="stat static">
            <span className="stat-label"><span className="st-dot st-avg" aria-hidden="true" /><span className="st-long">Completitud promedio</span><span className="st-short">Completitud</span></span>
            <span className="stat-value"><span>{dots ? '…' : kpis.withCount ? kpis.avg : '—'}</span>{kpis.withCount > 0 && !dots && <span className="unit"> %</span>}</span>
            <span className="stat-foot">{kpis.draft ? fmt.plural(kpis.draft, 'en borrador', 'en borrador') : 'De las estrategias cargadas'}</span>
          </div>
        </div>
      )}

      <div className="toolbar">
        <label className="search-field"><span className="sr-only">Buscar estrategia</span><Icon name="search" />
          <input ref={search} className="input" type="search" placeholder="Cliente o color…" value={f.q} onChange={e => set({ q: e.target.value })}
            onKeyDown={e => { if (e.key === 'Escape') { set({ q: '' }); e.currentTarget.blur(); } }} />{!f.q && <kbd className="kbd">/</kbd>}</label>
        <div className="segmented seg-scroll" role="group" aria-label="Estado de la estrategia">
          <button type="button" aria-pressed={!f.status} onClick={() => set({ status: '' })}>Todas <span className="muted tnum">{pool.length}</span></button>
          {['approved', 'in_review', 'draft', 'none'].map(st => (
            <button key={st} type="button" aria-pressed={f.status === st} onClick={() => set({ status: st })}>{st === 'in_review' ? 'Enviada' : STATUS_LABEL[st]} <span className="muted tnum">{statusCount(st)}</span></button>
          ))}
        </div>
        <ChipSelect icon="user" label={ownerLabel} ariaLabel="Filtrar por responsable" value={f.owner} options={ownerOptions} onChange={owner => set({ owner })} />
        {anyContent && (
          <button type="button" className={'chip-btn' + (f.content ? ' on' : '')} aria-pressed={f.content} onClick={() => set({ content: !f.content })}
            title="Solo clientes con un proyecto mensual activo y piezas en el calendario de contenidos"><Icon name="calendar" className="i sm" />Con contenidos mensuales</button>
        )}
        <button type="button" className={'chip-btn' + (f.churned ? ' on' : '')} aria-pressed={f.churned} onClick={() => set({ churned: !f.churned })}>
          <Icon name="inbox" className="i sm" />Incluir perdidos</button>
        {filtered && <button type="button" className="link-btn link-u xs" onClick={clear}>Limpiar filtros</button>}
        <span className="grow" />
        {pool.length > 0 && <span className="muted xs">{shown.length === pool.length ? fmt.plural(pool.length, 'cliente', 'clientes') : fmt.num(shown.length, 0) + ' de ' + fmt.plural(pool.length, 'cliente', 'clientes')}</span>}
      </div>

      {dots && (
        <div className="list-wrap" aria-busy="true" aria-label="Cargando estrategias">
          <div className="stack-xs st-skel">{[1, 2, 3, 4, 5].map(k => <div key={k} className="skeleton row" />)}</div>
        </div>
      )}

      {shown.length > 0 && (
        <div className="list-wrap">
          <table className="tbl st-tbl">
            <thead><tr><th>Cliente</th><th>Estado</th><th>Completitud</th><th className="hide-sm">Colores</th><th className="hide-sm">Actualizada</th><th className="num hide-sm">Versión</th></tr></thead>
            <tbody>{shown.map(r => <StrategyRow key={r.id} r={r} view={view} onOpen={() => onOpen(r.id)} />)}</tbody>
          </table>
        </div>
      )}

      {!loading && !error && !shown.length && (
        <div className="empty-state"><span className="ic"><Icon name="target" /></span>
          <strong>{!rows.length ? 'Todavía no hay clientes' : 'Ninguna estrategia coincide'}</strong>
          <span className="small">{!rows.length ? 'Cuando la agencia cargue clientes, acá armás la estrategia de cada uno.' : 'Probá con otra búsqueda o sacá algún filtro.'}</span>
          {rows.length > 0 && filtered && <button type="button" className="btn" data-variant="outline" data-size="sm" onClick={clear}>Limpiar filtros</button>}
        </div>
      )}

      <p className="muted xs hide-md kbd-hint"><kbd className="kbd">/</kbd> buscar · <kbd className="kbd">↵</kbd> abrir · en la estrategia: <kbd className="kbd">{isMac ? '⌘↵' : 'Ctrl↵'}</kbd> guardar · <kbd className="kbd">H</kbd> historial · <kbd className="kbd">P</kbd> imprimir · <kbd className="kbd">Esc</kbd> volver</p>
    </div>
  );
}

function StrategyRow({ r, view, onOpen }: { r: Row; view: StrategyView; onOpen: () => void }) {
  const missing = r.s ? (r.missing.length ? 'Falta: ' + r.missing.join(', ') : 'Todas las secciones completas') : 'Todavía no tiene estrategia';
  return (
    <tr tabIndex={0} data-cid={r.id} className={r.s ? undefined : 'st-nostrat'} onClick={onOpen} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); onOpen(); } }} aria-label={'Abrir la estrategia de ' + r.name}>
      <td className="c-main"><div className="row st-cl">
        <span className="client-mark" style={hueStyle(r.id)} aria-hidden="true">{initials(r.name)}</span>
        <div className="st-min0"><div className="t-title st-name">{r.name}</div>
          <div className="t-sub"><span>{r.industry || lbl('clientStatus', r.status)}</span>{r.status === 'churned' && <span> · Perdido</span>}
            {r.contentRetainer && <span title="Proyecto mensual activo con contenidos"> · Contenidos</span>}</div></div></div></td>
      <td className="c-status"><span className={'badge ' + (STATUS_CLASS[r.st] ?? '')} data-variant="outline">
        <Icon name={STATUS_ICON[r.st] ?? 'minus'} className="i sm" /><span>{STATUS_LABEL[r.st]}</span></span></td>
      <td className="c-pct" colSpan={r.s ? undefined : 4} title={missing}>
        <div className="st-pct">
          {r.s ? (<>
            <div className="progress st-bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={r.pct} aria-label={'Completitud de la estrategia de ' + r.name}>
              <span style={{ width: r.pct + '%' }} className={r.pct === 100 ? 'full' : undefined} /></div>
            <span className="tnum xs st-pct-n">{r.pct + ' %'}</span>
          </>) : <span className="muted xs">Todavía no tiene estrategia</span>}
        </div>
        <span className="sr-only">{missing}</span></td>
      {r.s && (<>
        <td className="hide-sm c-sw">{r.colors.length > 0
          ? <div className="st-swatches" role="img" aria-label={'Colores: ' + r.colors.map(c => c.name).join(', ')}>{r.colors.map(c => <span key={c.hex + c.name} style={{ background: c.hex }} title={c.name + ' · ' + c.hex} />)}</div>
          : <span className="nil xs">—</span>}</td>
        <td className="hide-sm ctx"><span className="small" title={r.s.updated_at ?? undefined}>{view.updatedText(r.s)}</span></td>
        <td className="num hide-sm ctx"><span className="tnum small">{'v' + r.s.version}</span></td>
      </>)}
    </tr>
  );
}
