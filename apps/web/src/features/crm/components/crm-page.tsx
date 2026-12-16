// Pantalla Oportunidades: el pipeline comercial en tablero (arrastrar entre etapas y dentro de cada columna, o Alt + flechas) o en lista ordenable,
// con KPIs en moneda de reporte, panel de la oportunidad, ganar (crea el cliente) y perder (con motivo). La misma pantalla que apps/app/features/crm/;
// reglas y cálculos en packages/client/src/crm/model.js. Permisos: crm:view ve, crm:manage crea, edita, mueve y archiva; eliminar pide además agencia:manage.
import { useEffect, useMemo, useRef, useState } from 'react';
import { shortcutBlocked, useShortcuts, useStoredState } from '@growthfy/react';
import { CLOSED_STAGES, EMPTY_FILTERS, MANAGE, NO_EDIT, OPEN_STAGES, SOURCES, STAGES, VIEW, columnStats, foreignTotals, matchDeal, missingCurrencies, pipelineKpis,
  positionBetween, proposalValueDiff } from '@growthfy/client/crm/model.js';
import { isOpenDeal } from '@growthfy/core/agency.js';
import { avatarHue, personInitials } from '@growthfy/core/brand.js';
import { dragCard } from '@growthfy/ui/drag.js';
import '@growthfy/ui/crm.css';
import type { CSSProperties, KeyboardEvent as ReactKeyboardEvent, PointerEvent as ReactPointerEvent } from 'react';
import { ModulePage } from '../../../components/module-page.tsx';
import { Icon } from '../../../components/icon.tsx';
import { Money } from '../../../components/money.tsx';
import { demo } from '../../../lib/env.ts';
import { screenHref } from '../../../lib/screens.ts';
import { toast } from '../../../lib/toast.ts';
import { useCurrentSession } from '../../../lib/session-context.ts';
import { useCrm } from '../api/get-crm.ts';
import { explain, useDealActions } from '../api/crm-actions.ts';
import type { ColStats, Deal, Filters, Kpis, Stage, ValueDiff } from '../types.ts';
import { DealDrawer, type Opened } from './deal-drawer.tsx';
import { LoseDialog, WinDialog, type WinState } from './close-dialogs.tsx';
import { STAGE_LABEL, SOURCE_LABEL, useCrmView, type CrmView } from './view.ts';
import { ChipSelect } from '../../../components/chip-select.tsx';

type Sort = { key: 'value' | 'close' | 'title' | 'stage' | 'prob'; dir: 1 | -1 };

interface Props {
  /** Abrir esta oportunidad (#/comercial?deal=<id>: las alertas y los links, también desde Alpine). */
  focusDeal?: string;
  /** Crear una oportunidad (#/comercial?new=1&client=<id>&stage=<etapa>). */
  createFor?: { client_id: string; stage: string } | null;
  /** Avisa que ya se abrió, para sacarlo de la dirección. */
  onHandled?: () => void;
}

export function CrmPage({ focusDeal = '', createFor = null, onHandled }: Props) {
  const session = useCurrentSession();
  const tid = (session.tenant as { id: string }).id, today = session.today as string;
  const me = session.me as { id?: string } | null;
  const canView = session.has(VIEW), canManage = session.has(MANAGE);
  const query = useCrm(tid);
  const data = query.data;
  const view = useCrmView(data, today);
  const { fmt, currency } = view;
  const actions = useDealActions(tid);

  const [mode, setMode] = useStoredState<'board' | 'list'>('gf:crmView', 'board', r => (r === 'list' ? 'list' : 'board'));
  const [closedOpen, setClosedOpen] = useStoredState<boolean>('gf:crmClosed', false, r => r === '1', v => (v ? '1' : '0'));
  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS() as Filters);
  const [sort, setSort] = useState<Sort>({ key: 'value', dir: -1 });
  const [mstage, setMstage] = useState<Stage>('lead');
  const [drag, setDrag] = useState<{ id: string | null; col: string | null; before: string | null }>({ id: null, col: null, before: null });
  const dragJustEnded = useRef(false);
  const [open, setOpen] = useState<Opened | null>(null);
  const [lose, setLose] = useState<{ deal: Deal; position: number } | null>(null);
  const [win, setWin] = useState<WinState | null>(null);
  const search = useRef<HTMLInputElement>(null);
  const handled = useRef('');

  const deals = data?.deals ?? [];
  const f = filters, meId = me?.id;
  const base = deals.filter(d => (!f.owner || (f.owner === 'me' ? d.owner_id === meId : f.owner === 'none' ? !d.owner_id : d.owner_id === f.owner))
    && (!f.source || d.source === f.source) && (!f.kind || d.value_kind === f.kind) && matchDeal(d, f.q, view.clientName(d.client_id)));
  const filtered = base.filter(d => f.archived || !d.archived_at);
  const activeFilters = !!(f.q || f.owner || f.source || f.kind || f.archived);
  const visible = deals.filter(d => f.archived || !d.archived_at);
  const archivedCount = deals.filter(d => d.archived_at).length;
  const setFilter = (patch: Partial<Filters>) => setFilters(x => ({ ...x, ...patch }));
  const clearFilters = () => setFilters(EMPTY_FILTERS() as Filters);

  const byStage = (stage: string, list = filtered) => {
    const l = list.filter(d => d.stage === stage);
    if (CLOSED_STAGES.includes(stage)) return l.sort((a, b) => String(b.won_at || b.lost_at || '').localeCompare(String(a.won_at || a.lost_at || '')));
    return l.sort((a, b) => (a.position - b.position) || String(a.created_at).localeCompare(String(b.created_at)));
  };
  const endPosition = (stage: string, exceptId: string) => Math.max(-1, ...deals.filter(d => d.stage === stage && d.id !== exceptId).map(d => d.position)) + 1;
  const kpis = pipelineKpis(base, currency, view.fx) as Kpis;
  const missing = missingCurrencies(base, currency, { rates: data?.rates ?? [], base: view.base, date: today }) as string[];
  const convNote = (stages: string[]) => {
    const list = base.filter(d => stages.includes(d.stage) && (stages.some(s => CLOSED_STAGES.includes(s)) || isOpenDeal(d)));
    const parts = (foreignTotals(list, currency) as { currency: string; monthly_cents: number; one_off_cents: number }[])
      .flatMap(g => view.parts(g.monthly_cents, g.one_off_cents, g.currency).filter(t => !/ 0$/.test(t)));
    return parts.length ? 'Incluye ' + parts.join(' + ') + ' (convertido)' : '';
  };
  const valueDiff = (d: Deal) => proposalValueDiff(d, data?.proposals ?? [], today) as ValueDiff | null;

  // ---- abrir y crear
  const openDeal = (id: string) => setOpen({ id, n: Date.now() });
  const openCreate = (from: { client_id?: string; stage?: string } = {}) => {
    if (!canManage) { toast('error', 'No tenés permiso para crear oportunidades', 'Pedile a quien administra la agencia «Gestionar oportunidades».'); return; }
    setOpen({ id: null, from: { client_id: from.client_id ?? '', stage: from.stage ?? 'lead' }, n: Date.now() });
  };

  // Desde una alerta, un link u otra pantalla: abre o crea una vez, cuando están los datos.
  useEffect(() => {
    const key = focusDeal || (createFor ? 'new:' + createFor.client_id + ':' + createFor.stage : '');
    if (!key || !data || handled.current === key) return;
    handled.current = key;
    if (focusDeal) {
      if (data.deals.some(d => d.id === focusDeal)) openDeal(focusDeal);
      else toast('error', 'No se encontró la oportunidad', 'Puede que la hayan borrado o que no tengas acceso.');
    } else if (createFor) openCreate(createFor);
    onHandled?.();
  }, [focusDeal, createFor, data]);

  // ---- mover
  /**
   * Mueve la oportunidad `id` a `stage`, antes de la tarjeta `beforeId` (null = al final). Perdido pide el motivo y Ganado ofrece crear el cliente:
   * en esos casos se abre el diálogo y el movimiento se hace al confirmar. Devuelve true si se movió.
   */
  const moveDeal = async (id: string, stage: string, beforeId: string | null = null): Promise<boolean> => {
    const d = deals.find(x => x.id === id);
    if (!d || !STAGES.includes(stage)) return false;
    if (!canManage) { toast('error', 'Sin permiso', NO_EDIT); return false; }
    if (d.archived_at) { toast('error', 'No se pudo mover', 'La oportunidad está archivada: restaurala para moverla.'); return false; }
    const list = byStage(stage).filter(x => x.id !== id);
    let position: number;
    if (CLOSED_STAGES.includes(stage)) position = d.stage === stage ? d.position : endPosition(stage, id);
    else {
      const i = beforeId ? list.findIndex(x => x.id === beforeId) : -1, idx = i < 0 ? list.length : i;
      if (d.stage === stage && byStage(stage).findIndex(x => x.id === id) === idx) return false;   // mismo lugar
      position = positionBetween(list[idx - 1], list[idx]);
    }
    if (d.stage === stage && CLOSED_STAGES.includes(stage)) return false;
    if (stage === 'lost') { setLose({ deal: d, position }); return false; }
    if (stage === 'won') { void askWin(d, position); return false; }
    return commitMove(d, stage as Stage, position, null);
  };
  const commitMove = async (d: Deal, stage: Stage, position: number, lostReason: string | null) => {
    try {
      const r = await actions.move(d, stage, position, lostReason);
      if (stage !== d.stage) toast('success', 'Oportunidad movida', `«${r.title}» → ${STAGE_LABEL[stage]}`);
      return true;
    } catch (e) { toast('error', 'No se pudo mover la oportunidad', explain(e)); return false; }
  };
  const askWin = async (d: Deal, position: number) => {
    const canClients = session.has('clientes:manage');
    if (!d.client_id) { setWin({ deal: d, position, step: 1, createClient: canClients, client: null }); return; }
    // ya es cliente: se gana directo y se ofrecen los próximos pasos
    try { const r = await actions.win(d, position, false); setWin({ deal: r.deal, position, step: 2, createClient: false, client: r.client }); }
    catch (e) { toast('error', 'No se pudo marcar como ganada', explain(e)); }
  };

  // ---- arrastrar
  const dragStart = (e: ReactPointerEvent<HTMLElement>, d: Deal) => {
    dragJustEnded.current = false;
    if (e.button !== 0 || e.pointerType === 'touch' || !canManage || d.archived_at) return;
    const at = (x: number, y: number) => {
      const col = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-module="crm"] [data-col]');
      if (!col) return { col: null, before: null };
      const cards = [...col.querySelectorAll<HTMLElement>('.crm-card[data-id]')].filter(c => c.dataset.id !== d.id);
      const next = cards.find(c => { const r = c.getBoundingClientRect(); return y < r.top + r.height / 2; });
      return { col: col.dataset.col ?? null, before: next?.dataset.id ?? null };
    };
    dragCard(e, {
      at, onStart: () => setDrag({ id: d.id, col: null, before: null }), onMove: (p: { col: string | null; before: string | null }) => setDrag({ id: d.id, ...p }),
      onEnd: (p: { col: string | null; before: string | null } | null) => {
        dragJustEnded.current = true;
        setDrag({ id: null, col: null, before: null });
        if (p?.col) void moveDeal(d.id, p.col, p.before);
      },
    });
  };
  /** Teclado en una tarjeta: Alt + ← / → la pasa a la etapa anterior o siguiente. */
  const cardKey = (e: ReactKeyboardEvent, d: Deal) => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openDeal(d.id); return; }
    if (!e.altKey || !['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
    e.preventDefault();
    const i = STAGES.indexOf(d.stage), j = i + (e.key === 'ArrowRight' ? 1 : -1);
    const to = STAGES[j];
    if (to) void moveDeal(d.id, to).then(() => requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-module="crm"] .crm-card[data-id="${d.id}"]`)?.focus()));
  };
  const cardClick = (d: Deal) => { if (dragJustEnded.current) { dragJustEnded.current = false; return; } openDeal(d.id); };

  // «/» busca, C crea y V cambia de vista: los mismos atajos que en Alpine.
  useShortcuts(e => {
    if (open || lose || win || shortcutBlocked(e)) return;
    if (e.key === '/') { e.preventDefault(); search.current?.focus(); }
    else if (e.key.toLowerCase() === 'c' && canManage) { e.preventDefault(); openCreate(); }
    else if (e.key.toLowerCase() === 'v') setMode(mode === 'board' ? 'list' : 'board');
  }, canView);

  const persona = demo ? me?.id ?? '' : '';
  const ready = !!data;
  const loadError = query.error ? explain(query.error) : '';
  const ownerIds = new Set(deals.map(d => d.owner_id).filter(Boolean));
  const owners = (data?.members ?? []).filter(m => ownerIds.has(m.id));
  const ownerOptions = [{ id: '', label: 'Todos los responsables', count: visible.length }, { id: 'me', label: 'Mis oportunidades', count: visible.filter(d => d.owner_id === meId).length },
    ...owners.map(m => ({ id: m.id, label: m.name, count: visible.filter(d => d.owner_id === m.id).length })), { id: 'none', label: 'Sin asignar', count: visible.filter(d => !d.owner_id).length }];
  const sourceOptions = [{ id: '', label: 'Todos los orígenes', count: visible.length },
    ...(SOURCES as string[]).map(s => ({ id: s, label: SOURCE_LABEL[s] ?? s, count: visible.filter(d => d.source === s).length }))];
  const ownerLabel = !f.owner ? 'Responsable' : f.owner === 'me' ? 'Mis oportunidades' : f.owner === 'none' ? 'Sin asignar' : view.memberName(f.owner) || 'Responsable';

  return (
    <ModulePage id="crm" className="crm-page">
      <div className="page-head">
        <div>
          <h1>Oportunidades</h1>
          <p className="muted small">{canManage ? 'El pipeline comercial. Arrastrá las tarjetas para cambiar etapa u orden.' : 'El pipeline comercial de la agencia.'}</p>
        </div>
        <div className="row">
          {canView && !canManage && <span className="badge" data-variant="outline"><Icon name="lock" className="i sm" />Solo lectura</span>}
          {canManage && <button type="button" className="btn" data-size="sm" onClick={() => openCreate()}><Icon name="plus" />Nueva oportunidad <kbd className="kbd ml-xs hide-sm">C</kbd></button>}
        </div>
      </div>

      {!canView ? (
        <div className="empty-state" data-kind="denied"><span className="ic"><Icon name="lock" /></span><strong>No tenés acceso a Oportunidades</strong>
          <span className="small">Pedile a quien administra la agencia el permiso «Ver oportunidades comerciales y propuestas».</span></div>
      ) : (<>
        {!loadError && <Stats kpis={kpis} ready={ready} activeFilters={activeFilters} view={view} convNote={convNote(OPEN_STAGES)} reportsHref={screenHref('reports', persona, { tab: 'sales' })} />}

        {ready && missing.length > 0 && (
          <div className="alert" data-variant="warning" role="status"><Icon name="alert" />
            <section><p><span>{'Falta el tipo de cambio de ' + missing.join(', ') + ' a ' + currency + ': esas oportunidades no suman en los totales.'}</span>
              <span className="muted"> Cargalo en Configuración → Tipos de cambio.</span></p></section></div>
        )}
        {loadError && (
          <div className="alert" data-variant="destructive" role="alert"><Icon name="alert" />
            <section><p><strong>No se pudo cargar el pipeline.</strong> <span>{loadError}</span></p>
              <div className="mt-xs"><button type="button" className="btn" data-variant="outline" data-size="sm" onClick={() => void query.refetch()}><Icon name="refresh" />Reintentar</button></div></section></div>
        )}

        <div className="toolbar">
          <label className="search-field"><span className="sr-only">Buscar oportunidades</span><Icon name="search" />
            <input ref={search} className="input" type="search" placeholder="Título o empresa" value={f.q} onChange={e => setFilter({ q: e.target.value })}
              onKeyDown={e => { if (e.key === 'Escape') { setFilter({ q: '' }); e.currentTarget.blur(); } }} />{!f.q && <kbd className="kbd">/</kbd>}</label>
          <ChipSelect icon="user" label={ownerLabel} ariaLabel="Responsable" value={f.owner} options={ownerOptions} onChange={v => setFilter({ owner: v })} />
          <ChipSelect icon="globe" label={f.source ? SOURCE_LABEL[f.source] ?? f.source : 'Origen'} ariaLabel="Origen" value={f.source} options={sourceOptions} onChange={v => setFilter({ source: v })} />
          <div className="segmented" role="group" aria-label="Tipo de valor">
            <button type="button" aria-pressed={!f.kind} onClick={() => setFilter({ kind: '' })}>Todas</button>
            <button type="button" aria-pressed={f.kind === 'monthly'} onClick={() => setFilter({ kind: 'monthly' })}>Mensual</button>
            <button type="button" aria-pressed={f.kind === 'one_off'} onClick={() => setFilter({ kind: 'one_off' })}>Única vez</button>
          </div>
          {(archivedCount > 0 || f.archived) && (
            <button type="button" className={'chip-btn' + (f.archived ? ' on' : '')} aria-pressed={f.archived} onClick={() => setFilter({ archived: !f.archived })}>
              <Icon name="inbox" className="i sm" />Archivadas <span className="n">{archivedCount}</span></button>
          )}
          {activeFilters && <button type="button" className="btn" data-variant="ghost" data-size="sm" onClick={clearFilters}>Limpiar <Icon name="x" className="i sm" /></button>}
          <span className="grow" />
          {ready && activeFilters && <span className="muted xs crm-count hide-sm">{filtered.length + ' de ' + fmt.plural(visible.length, 'oportunidad', 'oportunidades')}</span>}
          <div className="segmented crm-view" role="group" aria-label="Vista">
            <button type="button" aria-pressed={mode === 'board'} onClick={() => setMode('board')}><Icon name="board" className="i sm" />Tablero</button>
            <button type="button" aria-pressed={mode === 'list'} onClick={() => setMode('list')}><Icon name="list" className="i sm" />Lista</button>
          </div>
        </div>

        {!ready && !loadError && (
          <div className="board-box" aria-busy="true" aria-label="Cargando oportunidades">
            <div className="board crm-board">{[1, 2, 3, 4].map(c => <div key={c} className="column loading"><div className="skeleton line short" />{[1, 2, 3].map(k => <div key={k} className="skeleton h5" />)}</div>)}</div>
          </div>
        )}

        {ready && activeFilters && !filtered.length && (
          <div className="empty-state"><span className="ic"><Icon name="search" /></span>
            <strong>{f.q ? 'Ninguna oportunidad coincide con «' + f.q + '»' : 'Ninguna oportunidad coincide con los filtros'}</strong>
            <span className="small">Los números de arriba también están filtrados.</span>
            <button type="button" className="btn" data-variant="outline" data-size="sm" onClick={clearFilters}>Limpiar filtros</button></div>
        )}

        {ready && mode === 'board' && !(activeFilters && !filtered.length) && (
          <div className="board-box">
            <div className="segmented crm-mseg" role="group" aria-label="Etapa">
              {(OPEN_STAGES as Stage[]).map(s => <button key={s} type="button" aria-pressed={mstage === s} onClick={() => setMstage(s)}><span>{STAGE_LABEL[s]}</span><span className="muted tnum">{byStage(s).length}</span></button>)}
            </div>
            <div className="board crm-board">
              {(OPEN_STAGES as Stage[]).map(s => {
                const list = byStage(s), stats = columnStats(list, s, currency, view.fx) as ColStats, note = convNote([s]);
                return (
                  <section key={s} className={'column crm-col' + (drag.col === s ? ' drop' : '') + (drag.col === s && !drag.before ? ' drop-end' : '') + (mstage === s ? ' is-m' : '')}
                    data-col={s} data-stage={s} aria-label={STAGE_LABEL[s]}>
                    <header className="column-head crm-col-head">
                      <div className="crm-col-title">
                        <span className="crm-col-name">{STAGE_LABEL[s]}</span><span className="count">{list.length}</span>
                        {canManage && <button type="button" className="btn" data-variant="ghost" data-size="icon-xs" onClick={() => openCreate({ stage: s })} aria-label={'Nueva oportunidad en ' + STAGE_LABEL[s]}><Icon name="plus" className="i sm" /></button>}
                      </div>
                      <div className="crm-col-sum">
                        <span className="crm-col-lbl">Total</span>
                        <ColSum stats={stats} view={view} title={'Valor total en ' + currency + (stats.approx ? ' (convertido con la cotización del día)' : '') + (note ? '. ' + note : '')} />
                        {stats.missing_fx && <span role="img" aria-label="Falta un tipo de cambio" title="Falta un tipo de cambio"><Icon name="alert" className="i xs warning" /></span>}
                        <span className="muted crm-col-w" title={'Ponderado por probabilidad, en ' + currency}>{'Ponderado ' + view.parts(stats.weighted_monthly_cents, stats.weighted_one_off_cents).join(' + ')}</span>
                      </div>
                    </header>
                    <div className="column-body">
                      {list.map(d => <Card key={d.id} d={d} view={view} canManage={canManage} drag={drag} diff={valueDiff(d)} onPointerDown={dragStart} onClick={cardClick} onKey={cardKey} />)}
                      {!list.length && (
                        <div className="empty-state compact"><span className="ic"><Icon name="funnel" /></span>
                          <strong>{activeFilters ? 'Sin coincidencias en esta etapa' : 'Sin oportunidades'}</strong>
                          {!activeFilters && canManage && <span>Arrastrá una tarjeta acá o creá una con +.</span>}</div>
                      )}
                    </div>
                  </section>
                );
              })}
            </div>

            {/* Cerrados: siempre se puede soltar sobre Ganado o Perdido, aunque esté plegado */}
            <section className={'crm-closed' + (closedOpen ? ' open' : '') + (drag.id ? ' is-dragging' : '')} aria-label="Oportunidades cerradas">
              <button type="button" className="crm-closed-toggle" onClick={() => setClosedOpen(!closedOpen)} aria-expanded={closedOpen} aria-controls="crm-closed-body">
                <Icon name="chevron-down" className={'i sm' + (closedOpen ? '' : ' crm-folded')} />
                <strong>Cerrados</strong>
                {!closedOpen && <span className="muted xs">{fmt.plural(byStage('won').length, 'ganada', 'ganadas') + ' · ' + fmt.plural(byStage('lost').length, 'perdida', 'perdidas')}</span>}
              </button>
              <div className="crm-closed-grid">
                {(CLOSED_STAGES as Stage[]).map(s => {
                  const list = byStage(s), stats = columnStats(list, s, currency, view.fx) as ColStats, note = convNote([s]);
                  return (
                    <section key={s} className={'column crm-col crm-col-closed' + (drag.col === s ? ' drop' : '')} data-col={s} data-stage={s} aria-label={STAGE_LABEL[s]}>
                      <header className="column-head crm-col-head">
                        <div className="crm-col-title">
                          <Icon name={s === 'won' ? 'circle-check' : 'circle-x'} className={'i sm ' + (s === 'won' ? 'pos' : 'neg')} />
                          <span>{STAGE_LABEL[s]}</span><span className="count">{list.length}</span>
                        </div>
                        <div className="crm-col-sum">
                          <ColSum stats={stats} view={view} title={'Valor total en ' + currency + (stats.approx ? ' (convertido con la cotización del día)' : '') + (note ? '. ' + note : '')} />
                          {stats.missing_fx && <span role="img" aria-label="Falta un tipo de cambio" title="Falta un tipo de cambio"><Icon name="alert" className="i xs warning" /></span>}
                        </div>
                        {drag.id && !closedOpen && canManage && <span className="muted xs hide-sm crm-hint">{s === 'won' ? 'Soltá acá para ganarla' : 'Soltá acá para perderla'}</span>}
                      </header>
                      {closedOpen && (
                        <div className="column-body" id="crm-closed-body">
                          {list.map(d => <Card key={d.id} d={d} view={view} canManage={canManage} drag={drag} diff={null} closed onPointerDown={dragStart} onClick={cardClick} onKey={cardKey} />)}
                          {!list.length && <div className="empty-state compact"><strong>{s === 'won' ? 'Ninguna ganada' : 'Ninguna perdida'}</strong></div>}
                        </div>
                      )}
                    </section>
                  );
                })}
              </div>
            </section>
          </div>
        )}

        {ready && mode === 'list' && <List deals={filtered} view={view} sort={sort} setSort={setSort} activeFilters={activeFilters} canManage={canManage} onOpen={openDeal} />}
      </>)}

      {data && open && (
        <DealDrawer key={(open.id ?? 'new') + ':' + open.n} opened={open} data={data} view={view} actions={actions} valueDiff={valueDiff}
          endPosition={endPosition} moveDeal={moveDeal} onOpen={setOpen} onClose={() => setOpen(null)} />
      )}
      {lose && <LoseDialog deal={lose.deal} onCancel={() => setLose(null)}
        onConfirm={async reason => { const ok = await commitMove(lose.deal, 'lost', lose.position, reason); if (ok) setLose(null); return ok; }} />}
      {win && <WinDialog state={win} data={data} persona={persona} actions={actions} onChange={setWin} onClose={() => setWin(null)} />}
    </ModulePage>
  );
}

/** Cifras en partes con el «≈» aparte (va colgado en el margen para que la moneda quede alineada). */
function ApxMoney({ text }: { text: string }) {
  const m = /^≈\s*/.exec(text);
  return <>{m && <><span className="crm-apx" aria-hidden="true">≈</span><span className="sr-only">aproximadamente </span></>}<Money text={m ? text.slice(m[0].length) : text} /></>;
}

function ColSum({ stats, view, title }: { stats: ColStats; view: CrmView; title: string }) {
  const parts = view.approxParts(stats.monthly_cents, stats.one_off_cents, stats.approx);
  return <span className="money agg crm-sum" title={title}>{parts.map((t, i) => <span key={i}>{i > 0 && <span className="crm-plus">+ </span>}<ApxMoney text={t} /></span>)}</span>;
}

function Stats({ kpis, ready, activeFilters, view, convNote, reportsHref }: { kpis: Kpis; ready: boolean; activeFilters: boolean; view: CrmView; convNote: string; reportsHref: string }) {
  const { fmt, currency } = view;
  const filt = activeFilters ? ' · filtrado' : '';
  const pair = (monthly: number, oneOff: number, approx: boolean, nil = false) => ready
    ? <span className={'stat-value money-pair' + (nil ? ' crm-nil' : '')}>{view.approxParts(monthly, oneOff, approx).map(t => <span key={t}><ApxMoney text={t} /></span>)}</span>
    : <span className="stat-value">…</span>;
  return (
    <div className="stats crm-stats">
      <div className="stat static"><span className="stat-label"><Icon name="trending-up" className="i sm" />Pipeline abierto</span>
        {pair(kpis.open_monthly_cents, kpis.open_one_off_cents, kpis.open_approx)}
        <span className="stat-foot"><span>{fmt.plural(kpis.open_count, 'abierta', 'abiertas') + filt}</span>
          {convNote && <span className="crm-conv" role="img" title={convNote + '. Los montos en otra moneda se convirtieron a ' + currency + ' con la cotización del día'} aria-label={convNote}><Icon name="info" className="i xs" /></span>}</span></div>
      <div className="stat static"><span className="stat-label"><Icon name="percent" className="i sm" />Ponderado</span>
        {pair(kpis.weighted_monthly_cents, kpis.weighted_one_off_cents, kpis.open_approx)}
        <span className="stat-foot">Valor × probabilidad</span></div>
      <div className="stat static"><span className="stat-label"><Icon name="circle-check" className="i sm" />Ganado este mes</span>
        {pair(kpis.won_month_monthly_cents, kpis.won_month_one_off_cents, kpis.won_month_approx, !(kpis.won_month_monthly_cents || kpis.won_month_one_off_cents))}
        <span className="stat-foot">{(kpis.won_month_count ? fmt.plural(kpis.won_month_count, 'oportunidad ganada', 'oportunidades ganadas') : 'Todavía nada este mes') + filt}</span></div>
      <div className="stat static"><span className="stat-label"><Icon name="target" className="i sm" /><a className="link-btn crm-label-link" href={reportsHref} title="Ver en Reportes" aria-label="Win rate: ver en Reportes">Win rate<Icon name="arrow-right" className="i xs" /></a></span>
        <span className="stat-value"><span>{!ready ? '…' : kpis.win_rate_pct == null ? '—' : fmt.num(kpis.win_rate_pct, 0)}</span>{ready && kpis.win_rate_pct != null && <span className="unit">&nbsp;%</span>}</span>
        <span className="stat-foot" title={'Cerradas entre el ' + fmt.fmtShort(kpis.window_from, true) + ' y hoy, incluidas las archivadas'}>
          {(kpis.closed_90 ? fmt.num(kpis.won_90, 0) + ' de ' + fmt.plural(kpis.closed_90, 'ganada', 'ganadas') + ' en ' + kpis.window_days + ' días' : 'Sin cierres en ' + kpis.window_days + ' días') + filt}</span></div>
      <div className="stat static"><span className="stat-label"><Icon name="clock" className="i sm" />Días para cerrar</span>
        <span className="stat-value"><span>{!ready ? '…' : kpis.avg_days_to_close == null ? '—' : fmt.num(kpis.avg_days_to_close, 0)}</span>
          {ready && kpis.avg_days_to_close != null && <span className="unit">{kpis.avg_days_to_close === 1 ? ' día' : ' días'}</span>}</span>
        <span className="stat-foot">{'Promedio, últimos ' + kpis.window_days + ' días'}</span></div>
    </div>
  );
}

interface CardProps {
  d: Deal; view: CrmView; canManage: boolean; drag: { id: string | null; before: string | null }; diff: ValueDiff | null; closed?: boolean;
  onPointerDown: (e: ReactPointerEvent<HTMLElement>, d: Deal) => void; onClick: (d: Deal) => void; onKey: (e: ReactKeyboardEvent, d: Deal) => void;
}
function Card({ d, view, canManage, drag, diff, closed = false, onPointerDown, onClick, onKey }: CardProps) {
  const owner = view.memberName(d.owner_id);
  const avatar = (
    <span className={'av xs' + (d.owner_id ? '' : ' none')} style={{ '--h': avatarHue(d.owner_id) } as CSSProperties} title={owner || 'Sin asignar'} role="img"
      aria-label={'Responsable: ' + (owner || 'sin asignar')}>{d.owner_id ? personInitials(owner) : ''}</span>
  );
  const [cur, num] = view.fmt.figParts(view.valueText(d)) as [string, string, string];
  const value = <b className="money"><span className="cur">{cur}</span><span>{num}</span><span className="unit">{d.value_kind === 'monthly' ? '/mes' : ' única vez'}</span></b>;
  const cls = 'card-task crm-card' + (closed ? ' crm-card-closed' : '') + (drag.id === d.id ? ' dragging' : '') + (canManage && !d.archived_at ? ' can-drag' : '')
    + (!closed && drag.id && drag.before === d.id ? ' drop-before' : '') + (d.archived_at ? ' is-archived' : '');
  const diffParts = diff ? view.parts(diff.monthly_cents, diff.one_off_cents, diff.currency) : [];
  return (
    <div role="button" tabIndex={0} className={cls} data-id={d.id} aria-label={view.cardLabel(d)} aria-description={!closed && canManage ? 'Alt + flechas para cambiar de etapa' : undefined}
      onPointerDown={e => onPointerDown(e, d)} onClick={() => onClick(d)} onKeyDown={e => onKey(e, d)}>
      {closed ? (<>
        <span className="card-top"><span>{view.who(d) || 'Sin empresa'}</span>{d.archived_at && <span className="badge xs" data-variant="outline">Archivada</span>}</span>
        <span className="card-title">{d.title}</span>
        <span className="crm-value">{value}<span className="grow" />{avatar}</span>
        <span className="muted xs">{view.closeText(d) + (d.stage === 'lost' && d.lost_reason ? ' · ' + view.lostLabel(d) : '')}</span>
      </>) : (<>
        <span className="card-top">{!d.client_id && <Icon name="briefcase" className="i sm" />}<span>{view.who(d) || 'Sin empresa'}</span>
          <span className="grow" />{d.archived_at && <span className="badge xs" data-variant="outline">Archivada</span>}{avatar}</span>
        <span className="card-title">{d.title}</span>
        <span className="crm-value">{value}<span className="grow" />
          <span className="crm-prob" title={'Probabilidad de cierre: ' + d.probability + ' %'} aria-label={'Probabilidad de cierre: ' + d.probability + ' %'}>{d.probability + ' %'}</span></span>
        {view.stale(d) && <span className="crm-stale xs"><Icon name="clock" className="i sm" /><span>{'Sin actividad hace ' + view.idle(d) + ' días'}</span></span>}
        {diff && (
          <span className="crm-diff xs" title={'La propuesta vigente es ' + diffParts.join(' + ') + ': distinta del valor estimado'}><Icon name="file-text" className="i sm" />
            <span className="crm-diff-txt">Propuesta: {diffParts.map((t, i) => <span key={i}><span className="crm-fig"><Money text={t} />{i < diffParts.length - 1 && <span> +</span>}</span> </span>)}</span></span>
        )}
        {d.expected_close_on && <span className="card-foot"><span className={'due' + (view.overdue(d) ? ' late' : '')}><Icon name="calendar" className="i sm" /><span>{view.closeText(d)}</span></span></span>}
      </>)}
    </div>
  );
}

function List({ deals, view, sort, setSort, activeFilters, canManage, onOpen }: {
  deals: Deal[]; view: CrmView; sort: Sort; setSort: (s: Sort) => void; activeFilters: boolean; canManage: boolean; onOpen: (id: string) => void;
}) {
  const { currency, fmt } = view;
  const rows = useMemo(() => {
    const st = (s: string) => STAGES.indexOf(s), val = (d: Deal) => view.conv(d) ?? -1;
    const cmp: Record<Sort['key'], (a: Deal, b: Deal) => number> = {
      value: (a, b) => val(a) - val(b),
      close: (a, b) => String(a.expected_close_on || '9999').localeCompare(String(b.expected_close_on || '9999')),
      title: (a, b) => a.title.localeCompare(b.title, 'es'),
      stage: (a, b) => st(a.stage) - st(b.stage),
      prob: (a, b) => (a.probability || 0) - (b.probability || 0),
    };
    return deals.slice().sort((a, b) => sort.dir * cmp[sort.key](a, b) || a.title.localeCompare(b.title, 'es'));
  }, [deals, sort, view]);
  const by = (key: Sort['key']) => setSort(sort.key === key ? { key, dir: sort.dir === 1 ? -1 : 1 } : { key, dir: key === 'value' ? -1 : 1 });
  const icon = (key: Sort['key']) => (sort.key === key ? (sort.dir > 0 ? '↑' : '↓') : '');
  const th = (key: Sort['key'], label: string, withSortIcon = false) => (
    <button type="button" onClick={() => by(key)}>{label} <span>{icon(key)}</span>{withSortIcon && !icon(key) && <Icon name="sort" className="i sm" />}</button>
  );
  if (!rows.length) {
    return activeFilters ? null : (
      <div className="empty-state"><span className="ic"><Icon name="funnel" /></span><strong>Todavía no hay oportunidades</strong>
        <span className="small">{canManage ? 'Cargá la primera con «Nueva oportunidad».' : 'Cuando el equipo cargue oportunidades, las vas a ver acá.'}</span></div>
    );
  }
  return (
    <div className="list-wrap">
      <table className="tbl crm-tbl" aria-label="Oportunidades">
        <thead><tr>
          <th>{th('title', 'Oportunidad')}</th><th>{th('stage', 'Etapa')}</th><th className="num">{th('value', 'Valor', true)}</th>
          <th className="num hide-sm">{th('prob', 'Prob.')}</th><th className="hide-sm">{th('close', 'Cierre', true)}</th><th className="hide-md">Responsable</th>
        </tr></thead>
        <tbody>
          {rows.map(d => {
            const c = view.conv(d), owner = view.memberName(d.owner_id);
            return (
              <tr key={d.id} tabIndex={0} onClick={() => onOpen(d.id)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); onOpen(d.id); } }} aria-label={'Abrir ' + d.title}
                className={d.archived_at ? 'is-archived' : undefined}>
                <td className="c-main"><div className="t-title">{d.title}</div>
                  <div className="t-sub"><span>{view.who(d) || 'Sin empresa'}</span>{view.stale(d) && <span className="crm-stale-inline">{' · sin actividad hace ' + view.idle(d) + ' días'}</span>}</div></td>
                <td className="c-stage"><span className="badge crm-stage" data-variant="outline" data-stage={d.stage}>{STAGE_LABEL[d.stage]}</span>
                  {d.archived_at && <span className="badge" data-variant="outline">Archivada</span>}</td>
                <td className="num c-value"><div className="money">{view.valueText(d)}</div><div className="t-sub">{d.value_kind === 'monthly' ? '/mes' : 'única vez'}</div>
                  {d.currency !== currency && c != null && <div className="t-sub" title={'Convertido a ' + currency + ' con la cotización del día'}>{'≈ ' + fmt.fmtCentsShort(c, currency)}</div>}</td>
                <td className="num hide-sm">{d.probability + ' %'}</td>
                <td className="hide-sm"><span className={'due' + (view.overdue(d) ? ' late' : '')}>{view.closeText(d) || '—'}</span></td>
                <td className="hide-md">{d.owner_id
                  ? <div className="row gap-sm"><span className="av" style={{ '--h': avatarHue(d.owner_id) } as CSSProperties} aria-hidden="true">{personInitials(owner)}</span><span className="small">{owner}</span></div>
                  : <span className="muted">Sin asignar</span>}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

