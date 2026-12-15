// Pantalla Propuestas: presupuestos con ítems mensuales y puntuales, envío por link privado, respuesta interna (aceptada o rechazada)
// y conversión en cliente y proyectos. La misma pantalla que apps/app/features/proposals/; reglas y textos en packages/client/src/proposals/model.js.
import { useEffect, useRef, useState } from 'react';
import { shortcutBlocked, useShortcuts } from '@growthfy/react';
import { LABELS } from '@growthfy/core/labels.js';
import { MANAGE, NO_PERM, SEGMENTS, STATUS_CLS, VIEW, filterRows, inSeg, moneyLines, numText, proposalKpis, proposalRows, rowValidText, versionText, agoText, daysAgo } from '@growthfy/client/proposals/model.js';
import { sum } from '@growthfy/core/agency.js';
import '@growthfy/ui/proposals.css';
import { ModulePage } from '../../../components/module-page.tsx';
import { Icon } from '../../../components/icon.tsx';
import { Money } from '../../../components/money.tsx';
import { useFormat } from '../../../lib/format.ts';
import { toast } from '../../../lib/toast.ts';
import { useCurrentSession } from '../../../lib/session-context.ts';
import { useProposals } from '../api/get-proposals.ts';
import { explain } from '../api/proposal-actions.ts';
import type { Converted, Kpis, ProposalsData, Row } from '../types.ts';
import { ProposalDrawer, type Opened } from './proposal-drawer.tsx';

type Seg = 'active' | 'accepted' | 'closed' | 'all';
const STATUS = LABELS.proposalStatus as Record<string, string>;

interface Props {
  /** Abrir esta propuesta (#/propuestas?proposal=<id>: las alertas y Oportunidades, también desde Alpine). */
  focusProposal?: string;
  /** Crear una propuesta para esta oportunidad o este cliente (#/propuestas?new=1&deal=<id>&client=<id>). */
  createFor?: { deal_id: string; client_id: string } | null;
  /** Avisa que ya se abrió, para sacarlo de la dirección. */
  onHandled?: () => void;
}

export function ProposalsPage({ focusProposal = '', createFor = null, onHandled }: Props) {
  const session = useCurrentSession();
  const { fmt } = useFormat();
  const tid = (session.tenant as { id: string }).id, today = session.today as string;
  const canView = session.has(VIEW), canManage = session.has(MANAGE);
  const query = useProposals(tid);
  const data = query.data;
  const [seg, setSeg] = useState<Seg>('active');
  const [q, setQ] = useState('');
  const [open, setOpen] = useState<Opened | null>(null);
  const [result, setResult] = useState<Converted | null>(null);
  const search = useRef<HTMLInputElement>(null);
  const handled = useRef('');

  const openCreate = (from: { deal_id?: string; client_id?: string } = {}) => {
    if (!canManage) { toast('error', NO_PERM, 'Pedile a quien administra la agencia el permiso «Gestionar oportunidades, crear y enviar propuestas».'); return; }
    setOpen({ id: null, from: { deal_id: from.deal_id ?? '', client_id: from.client_id ?? '' }, n: Date.now() });
  };
  const openProposal = (id: string) => setOpen({ id, n: Date.now() });

  // Desde una alerta, Oportunidades o un cliente: abre o crea una vez, cuando están los datos.
  useEffect(() => {
    const key = focusProposal || (createFor ? 'new:' + createFor.deal_id + ':' + createFor.client_id : '');
    if (!key || !data || handled.current === key) return;
    handled.current = key;
    if (focusProposal) {
      if (data.proposals.some(p => p.id === focusProposal)) openProposal(focusProposal);
      else toast('error', 'No se encontró la propuesta', 'Puede que se haya eliminado o que no tengas acceso.');
    } else if (createFor) openCreate(createFor);
    onHandled?.();
  }, [focusProposal, createFor, data]);

  // «/» busca; C crea una propuesta. Los mismos atajos que en Alpine.
  useShortcuts(e => {
    if (open || shortcutBlocked(e)) return;
    if (e.key === '/') { e.preventDefault(); search.current?.focus(); }
    else if (e.key.toLowerCase() === 'c' && canManage) { e.preventDefault(); openCreate(); }
  }, canView);

  const rows = data ? proposalRows(data, today) as Row[] : [];
  const shown = filterRows(rows, seg, q) as Row[];
  const count = (s: Seg) => rows.filter(r => inSeg(r, s)).length;
  const kpi = proposalKpis(data?.proposals ?? [], today) as Kpis;
  const loading = query.isPending;
  const loadError = query.error ? 'No se pudieron cargar las propuestas: ' + explain(query.error) : '';

  return (
    <ModulePage id="proposals">
      <div className="page-head">
        <div>
          <h1>Propuestas</h1>
          <p className="muted small">Se mandan por link y, al aceptarse, crean el cliente y sus proyectos.</p>
        </div>
        {canManage && (
          <div className="row wrap">
            <button type="button" className="btn" data-size="sm" onClick={() => openCreate()}><Icon name="plus" />Nueva propuesta <kbd className="kbd ml-xs hide-sm">C</kbd></button>
          </div>
        )}
      </div>

      {!canView ? (
        <div className="empty-state" data-kind="denied"><span className="ic"><Icon name="lock" /></span><strong>No tenés acceso a Propuestas</strong>
          <span className="small">Pedile a quien administra la agencia el permiso «Ver oportunidades comerciales y propuestas».</span></div>
      ) : (
        <div className="stack-lg">
          {loadError && (
            <div className="alert" data-variant="destructive" role="alert"><Icon name="alert" />
              <section><p>{loadError}</p><button type="button" className="btn mt-sm" data-variant="outline" data-size="sm" onClick={() => void query.refetch()}>Reintentar</button></section></div>
          )}

          {!loadError && <Stats kpi={kpi} loading={loading} accepted={count('accepted')} seg={seg} setSeg={setSeg} />}

          <div className="stack">
            <div className="toolbar">
              <label className="search-field"><span className="sr-only">Buscar propuestas</span><Icon name="search" />
                <input ref={search} className="input" type="search" placeholder="Título, prospecto, cliente o número" value={q} onChange={e => setQ(e.target.value)}
                  onKeyDown={e => { if (e.key === 'Escape') { setQ(''); e.currentTarget.blur(); } }} />{!q && <kbd className="kbd">/</kbd>}</label>
              <div className="segmented seg-scroll" role="group" aria-label="Estado">
                {(SEGMENTS as { key: Seg; label: string }[]).map(s => (
                  <button key={s.key} type="button" aria-pressed={seg === s.key} onClick={() => setSeg(s.key)}>
                    <span>{s.label}</span><span className="seg-n" data-zero={!count(s.key) || undefined}>{count(s.key)}</span></button>
                ))}
              </div>
              <span className="grow" />
              {data && <span className="muted xs hide-sm">{fmt.plural(shown.length, 'propuesta', 'propuestas')}</span>}
            </div>

            {loading && <div className="list-wrap" aria-busy="true" aria-label="Cargando propuestas"><div className="stack-sm pp-skel">{[1, 2, 3, 4, 5].map(k => <div key={k} className="skeleton row" />)}</div></div>}

            {shown.length > 0 && data && <Table rows={shown} data={data} today={today} onOpen={openProposal} />}

            {data && !shown.length && (
              <div className="empty-state" data-kind={rows.length ? 'filter' : 'never'}>
                <span className="ic"><Icon name={rows.length ? 'search' : 'file-text'} /></span>
                <strong>{!rows.length ? 'Todavía no hay propuestas' : q ? 'Nada coincide con la búsqueda' : seg === 'active' ? 'No hay propuestas activas' : 'No hay propuestas en esta vista'}</strong>
                {!rows.length && canManage && <span className="small">Armá la primera con un fee mensual y, si hace falta, un trabajo puntual de arranque.</span>}
                {rows.length > 0 && !q && seg !== 'all' && <span className="small">Probá con «Todas».</span>}
                {!rows.length && canManage && <button type="button" className="btn" data-size="sm" onClick={() => openCreate()}>Nueva propuesta</button>}
                {q && <button type="button" className="btn" data-variant="outline" data-size="sm" onClick={() => setQ('')}>Limpiar búsqueda</button>}
              </div>
            )}
          </div>
        </div>
      )}

      {data && open && (
        <ProposalDrawer key={(open.id ?? 'new') + ':' + open.n} opened={open} data={data} result={result} setResult={setResult}
          onOpen={setOpen} onClose={() => setOpen(null)} refetch={async () => { await query.refetch(); }} />
      )}
    </ModulePage>
  );
}

function Stats({ kpi, loading, accepted, seg, setSeg }: { kpi: Kpis; loading: boolean; accepted: number; seg: Seg; setSeg: (s: Seg) => void }) {
  const { fmt } = useFormat();
  const wait = loading ? '…' : null;
  const days = kpi.avg_days == null ? '—' : fmt.num(kpi.avg_days, 1) + (Math.round(kpi.avg_days * 10) === 10 ? ' día' : ' días');
  return (
    <div className="stats pp-stats">
      <div className="stat static">
        <span className="stat-label"><Icon name="send" className="i sm" />Enviadas abiertas</span>
        <span className="stat-value money-stack">
          {kpi.openByCurrency.map(g => <span key={g.currency} className="money-pair">{(moneyLines(g.monthly, g.one_off, g.currency, fmt) as string[]).map(t => <Money key={t} text={t} />)}</span>)}
          {!kpi.openByCurrency.length && !loading && <span className="nil">—</span>}
          {loading && <span className="skeleton line" />}
        </span>
        <span className="stat-foot">{kpi.open ? fmt.plural(kpi.open, 'esperando respuesta', 'esperando respuesta') : 'Ninguna esperando respuesta'}</span>
      </div>
      <div className="stat static">
        <span className="stat-label"><Icon name="target" className="i sm" />Tasa de aceptación</span>
        <span className="stat-value"><Money text={wait ?? (kpi.acceptance_pct == null ? '—' : fmt.pctText(kpi.acceptance_pct, 0))} /></span>
        <span className="stat-foot" title="Aceptadas sobre aceptadas y rechazadas en los últimos 90 días"><span>{kpi.decided ? kpi.accepted + ' de ' + fmt.plural(kpi.decided, 'decidida', 'decididas') : 'Sin respuestas en 90 días'}</span>
          {kpi.decided > 0 && <span className="touch-hint inline"> en 90 días</span>}</span>
      </div>
      <div className="stat static">
        <span className="stat-label"><Icon name="clock" className="i sm" />Tiempo hasta respuesta</span>
        <span className="stat-value"><Money text={wait ?? days} /></span>
        <span className="stat-foot" title="Promedio de días entre el envío y la respuesta del cliente">{kpi.responses ? 'Sobre ' + fmt.plural(kpi.responses, 'respuesta', 'respuestas') : 'Del envío a la respuesta'}</span>
      </div>
      <button type="button" className="stat" aria-pressed={seg === 'accepted'} onClick={() => setSeg(seg === 'accepted' ? 'active' : 'accepted')}>
        <span className="stat-label"><Icon name="circle-check" className="i sm success" />Aceptadas</span>
        <span className="stat-value">{wait ?? accepted}</span>
        <span className="stat-foot" title="Al aceptarse se crearon el cliente y sus proyectos">Pasaron a clientes<span className="touch-hint inline"> y proyectos</span></span>
      </button>
    </div>
  );
}

function Table({ rows, data, today, onOpen }: { rows: Row[]; data: ProposalsData; today: string; onOpen: (id: string) => void }) {
  const { fmt } = useFormat();
  const viewedSub = (r: Row) => {
    const views = sum(data.links.filter(l => l.proposal_id === r.id), (x: { view_count: number }) => x.view_count) as number;
    return [agoText(daysAgo(r.viewed_at, today, fmt.dayIn)), views ? fmt.plural(views, 'apertura', 'aperturas') : ''].filter(Boolean).join(' · ');
  };
  return (
    <div className="list-wrap">
      <table className="tbl pp-table" aria-label="Propuestas">
        <thead><tr>
          <th className="hide-sm">#</th><th>Propuesta</th><th className="hide-md">Prospecto / cliente</th><th className="num">Total</th><th>Estado</th><th className="hide-sm">Válida hasta</th><th className="hide-md">Responsable</th>
        </tr></thead>
        <tbody>
          {rows.map(r => {
            const valid = rowValidText(r, today) as string, version = versionText(r, data.proposals) as string, n = numText(r) as string;
            const soon = ['sent', 'viewed'].includes(r.st) && /hoy|mañana|en [1-3] días/.test(valid);
            return (
              <tr key={r.id} tabIndex={0} aria-label={'Abrir propuesta ' + n + ': ' + r.title} onClick={() => onOpen(r.id)}
                onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onOpen(r.id); } }}>
                <td className="c-num tnum hide-sm muted">{n}</td>
                <td className="c-title"><div className="t-title">{r.title}</div>
                  <div className="t-sub pp-sub-md"><span className="show-sm-inline"><span className="tnum">{n}</span>&nbsp;· </span><span>{r.party}</span>{r.prospect && <span>&nbsp;· Prospecto</span>}</div>
                  {version && <div className="t-sub">{version}</div>}</td>
                <td className="c-party hide-md"><span>{r.party}</span><div className="t-sub">{r.prospect ? 'Prospecto' : 'Cliente'}</div></td>
                <td className="c-total num">
                  {(moneyLines(r.monthly_cents, r.one_off_cents, r.currency, fmt) as string[]).map((t, i) => (
                    <div key={i} className={[i ? 't-sub' : '', !r.monthly_cents && !r.one_off_cents ? 'muted' : ''].join(' ').trim() || undefined}><Money text={t} /></div>))}</td>
                <td className="c-status"><span className={'badge ' + (STATUS_CLS[r.st] ?? 'muted')} data-variant="outline">{STATUS[r.st] ?? r.st}</span>
                  {r.superseded_at && <span className="badge" data-variant="outline" title="Se mandó una versión nueva: el link de esta ya no funciona">Reemplazada</span>}
                  {r.st === 'viewed' && <div className="t-sub">{viewedSub(r)}</div>}
                  {valid && <div className={'t-sub show-sm' + (r.st !== 'expired' ? ' warning' : '')}>{valid}</div>}</td>
                <td className="c-valid hide-sm">{r.valid_until ? <span>{fmt.fmtShort(r.valid_until)}</span> : <span className="nil">—</span>}
                  <div className={'t-sub' + (soon ? ' warning' : '')}>{valid}</div></td>
                <td className="c-owner hide-md">{r.owner ? <span>{r.owner}</span> : <span className="nil">—</span>}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
