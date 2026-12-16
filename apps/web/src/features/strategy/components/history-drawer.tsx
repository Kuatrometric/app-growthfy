// Historial de la estrategia: la versión actual y las anteriores (quién, cuándo, con qué nota y qué secciones cambian respecto de la actual).
// Se puede ver cada versión como documento (docHtml escapa todo) y restaurarla, que la guarda como una versión nueva.
import { useState } from 'react';
import { changedSections } from '@growthfy/core/strategy.js';
import { STATUS_CLASS, STATUS_LABEL, docHtml, statusOf } from '@growthfy/client/strategy/model.js';
import { Dialog } from '../../../components/dialog.tsx';
import { Icon } from '../../../components/icon.tsx';
import { useRevisions } from '../api/get-strategy.ts';
import { explain } from '../api/strategy-actions.ts';
import type { Revision, Strategy } from '../types.ts';
import type { StrategyView } from './view.ts';

interface Props {
  open: boolean;
  cid: string;
  base: Strategy | null;
  canEdit: boolean;
  busy: boolean;
  view: StrategyView;
  onClose: () => void;
  /** Pide confirmar y restaura; `done` se llama si salió bien (vuelve a la lista de versiones). */
  onRestore: (r: Revision, done: () => void) => void;
}

export function HistoryDrawer({ open, cid, base, canEdit, busy, view, onClose, onRestore }: Props) {
  const { fmt } = view;
  const query = useRevisions(view.tid, cid, open);
  const revs = query.data ?? [];
  const [seen, setSeen] = useState<Revision | null>(null);
  const st = statusOf(base);
  const diff = (r: Revision) => changedSections(r.snapshot, base) as string[];
  const who = (r: Revision) => view.memberName(r.member_id) || 'Alguien del equipo';
  /** Quién, cuándo y con qué nota se creó la versión `k`: lo registra la revisión de la versión anterior (la nota describe el cambio que la generó). */
  const meta = (k: number, snap: Strategy | null = null) => {
    const prev = revs.find(x => x.version === k - 1), cur = k === base?.version ? base : null, note = prev?.note || '';
    if (cur) return { who: view.memberName(cur.updated_by) || (prev && who(prev)) || 'Alguien del equipo', when: cur.updated_at, note };
    if (prev) return { who: who(prev), when: prev.created_at, note };
    return { who: view.memberName(snap?.updated_by) || 'Alguien del equipo', when: (k === 1 ? snap?.created_at : snap?.updated_at) || null, note };
  };
  const close = () => { setSeen(null); onClose(); };

  const m = seen ? meta(seen.version, seen.snapshot) : null, d = seen ? diff(seen) : [];
  return (
    <Dialog open={open} onRequestClose={close} className="drawer st-hist" side="right" labelledBy="st-hist-title">
      <article>
        <header>
          <div className="row">
            {seen && <button type="button" className="btn" data-variant="ghost" data-size="icon-sm" onClick={() => setSeen(null)} aria-label="Volver al historial"><Icon name="arrow-right" className="i rot-180" /></button>}
            <div className="grow st-min0"><h2 id="st-hist-title" className="title-md">{seen ? 'Versión ' + seen.version : 'Historial'}</h2>
              <p className="muted xs">{view.clientName(cid)}</p></div>
            <button type="button" className="btn" data-variant="ghost" data-size="icon-sm" aria-label="Cerrar" onClick={close}><Icon name="x" /></button>
          </div>
        </header>
        <section className="drawer-body">
          {!seen ? (
            <div className="stack-sm">
              {query.error && <div className="alert" data-variant="destructive" role="alert"><Icon name="alert" />
                <section><p><span>{explain(query.error)}</span> <button type="button" className="link-btn link-u" onClick={() => void query.refetch()}>Reintentar</button></p></section></div>}
              <ol className="st-revs">
                {base && (() => { const cm = meta(base.version); return (
                  <li className="st-rev is-current">
                    <div className="st-rev-v tnum">{'v' + base.version}</div>
                    <div className="st-min0 grow"><div className="small"><strong>Versión actual</strong> <span className={'badge ' + (STATUS_CLASS[st] ?? '')} data-variant="outline">{STATUS_LABEL[st]}</span></div>
                      <div className="muted xs">{cm.who + ' · ' + fmt.relTime(cm.when || base.updated_at)}</div>
                      {cm.note && <div className="xs">{'«' + cm.note + '»'}</div>}</div>
                  </li>); })()}
                {revs.map(r => {
                  const rm = meta(r.version, r.snapshot), rd = diff(r);
                  return (
                    <li key={r.id}><button type="button" className="st-rev" onClick={() => setSeen(r)} aria-label={'Ver la versión ' + r.version}>
                      <div className="st-rev-v tnum">{'v' + r.version}</div>
                      <div className="st-min0 grow">
                        <div className="small"><strong>{rm.who}</strong> <span className="muted" title={rm.when ?? undefined}>{rm.when ? '· ' + fmt.relTime(rm.when) : ''}</span></div>
                        {rm.note && <div className="xs">{'«' + rm.note + '»'}</div>}
                        <div className="muted xs">{rd.length ? 'Distinta de la actual en: ' + rd.join(', ') : 'Mismo contenido que la actual'}</div>
                      </div>
                      <Icon name="chevron-right" className="i sm muted" /></button></li>
                  );
                })}
              </ol>
              {query.isPending && <div className="stack-xs"><div className="skeleton row" /><div className="skeleton row" /></div>}
              {!query.isPending && !query.error && !revs.length && (
                <div className="empty-state compact"><span className="ic"><Icon name="clock" /></span>
                  <strong>Todavía no hay versiones anteriores</strong>
                  <span className="small">Cada vez que guardás cambios, la versión anterior queda acá y la podés restaurar.</span></div>
              )}
            </div>
          ) : m && (
            <div className="stack-md">
              <p className="muted xs">{'Creada por ' + m.who + (m.when ? ' · ' + fmt.fmtShort(fmt.dayIn(m.when)) + ' (' + fmt.relTime(m.when) + ')' : '')}</p>
              {m.note && <p className="small">{'Nota del cambio: «' + m.note + '»'}</p>}
              <div className="alert" role="status"><Icon name="eye" />
                <section><p>{d.length ? 'Cambia respecto de la actual: ' + d.join(', ') + '.' : 'El contenido es igual al de la versión actual.'}</p></section></div>
              {/* docHtml escapa cada texto y solo acepta hex válidos: no hay HTML de la persona. */}
              <div className="st-ro" dangerouslySetInnerHTML={{ __html: docHtml(seen?.snapshot, { internal: true, fmtNum: n => fmt.num(n, 1) }) }} />
            </div>
          )}
        </section>
        {seen && (
          <footer>
            <span className="grow" />
            <button type="button" className="btn" data-variant="outline" data-size="sm" onClick={() => setSeen(null)}>Volver</button>
            {canEdit && <button type="button" className="btn" data-size="sm" disabled={busy || !d.length} title={d.length ? '' : 'Es igual a la actual'} onClick={() => onRestore(seen, () => setSeen(null))}>
              <Icon name="repeat" />Restaurar esta versión</button>}
          </footer>
        )}
      </article>
    </Dialog>
  );
}
