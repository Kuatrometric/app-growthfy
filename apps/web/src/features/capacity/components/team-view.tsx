// Equipo × semanas: cada persona con lo planificado contra su capacidad (y lo real en las semanas pasadas). Al abrir una persona
// se ven sus proyectos y, con capacidad:manage, se escriben las horas de cada semana (8, 7:30 o 12,5; vaciar la celda borra).
import { useState, type CSSProperties, type FocusEvent, type KeyboardEvent } from 'react';
import { CAP_ICON, MSG, STATE_TEXT, STATE_TONE, akey, cellEdit } from '@growthfy/client/capacity/model.js';
import { avatarHue, personInitials } from '@growthfy/core/brand.js';
import { Icon } from '../../../components/icon.tsx';
import { useFormat } from '../../../lib/format.ts';
import { toast } from '../../../lib/toast.ts';
import { useApplyPlan } from '../api/apply-plan.ts';
import type { CellState, Member, Op, ProjectGroup } from '../types.ts';
import { weekSub } from './projects-view.tsx';
import { hText, type CapacityContext } from './shared.ts';

type EditResult = { op: Op } | { error: { title: string; text: string } } | { none: true };
const stateText = (s: CellState) => (STATE_TEXT as Record<CellState, string>)[s];
const stateTone = (s: CellState) => (STATE_TONE as Record<CellState, string | null>)[s] ?? undefined;
const stateIcon = (s: CellState) => (CAP_ICON as Record<CellState, string>)[s];

export function TeamView({ ctx }: { ctx: CapacityContext }) {
  const { fmt } = useFormat();
  const { board, weeks, thisWeek, mW, canManage, meId, showReal, expanded, extra, flash } = ctx;
  const apply = useApplyPlan();
  const [savingKey, setSavingKey] = useState('');

  const cellVal = (mid: string, pid: string, w: string) => { const m = board.allocMinutes(mid, pid, w); return m ? hText(fmt, m) : ''; };
  const cellTitle = (mid: string, w: string) => {
    const x = board.c(mid, w), r = board.realMin(mid, w);
    return `${board.memberById(mid)?.name ?? ''}, semana del ${fmt.fmtShort(w)}: ${fmt.hoursText(x.planned)} planificadas de ${fmt.hoursText(x.capacity)} (${stateText(board.st(mid, w)).toLowerCase()})`
      + (r != null ? `. Cargadas: ${fmt.hoursText(r)}` : '');
  };
  const freeText = (mid: string, w: string) => { const x = board.c(mid, w); return x.over ? fmt.hoursText(x.planned - x.capacity) + ' de más' : fmt.hoursText(x.capacity - x.planned) + ' libres'; };
  const hasReal = (mid: string, w: string) => showReal && board.realMin(mid, w) != null;
  const cellAria = (mid: string, pid: string, w: string) => `${board.memberById(mid)?.name ?? ''}, ${board.projectName(pid)}, semana del ${fmt.fmtShort(w)}`;
  const isExtra = (mid: string, pid: string) => !board.rowTotal(mid, pid) && (extra[mid] ?? []).includes(pid);
  const memberName = (m: Member) => (m.id === meId ? m.name + ' (vos)' : m.name);

  /** Guarda lo escrito en una celda (al salir de ella). Si no se puede, la celda vuelve a lo que había. */
  const commit = (el: HTMLInputElement, mid: string, pid: string, w: string) => {
    const back = () => { el.value = cellVal(mid, pid, w); };
    if (!canManage) { back(); toast('error', 'Solo lectura', MSG.noPerm); return; }
    const key = akey(mid, pid, w);
    const r = cellEdit(board.byKey[key], el.value, { member_id: mid, project_id: pid, week_start: w }) as EditResult;
    if ('error' in r) { back(); toast('error', r.error.title, r.error.text); return; }
    if ('none' in r) { back(); return; }
    setSavingKey(key);
    apply.mutate([r.op], {
      onError: e => { back(); toast('error', 'No se pudo guardar la planificación', e instanceof Error ? e.message : String(e)); },
      onSettled: () => setSavingKey(k => (k === key ? '' : k)),
    });
  };
  const onFocus = (e: FocusEvent<HTMLInputElement>) => { e.target.dataset.orig = e.target.value; e.target.select(); };
  /** Esc vuelve a lo que había; Enter baja a la persona o al proyecto siguiente de la misma semana. */
  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    const el = e.currentTarget;
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); el.value = el.dataset.orig ?? el.value; el.blur(); return; }
    if (e.key === 'Enter') {
      e.preventDefault();
      const all = [...(el.closest('[data-grid]')?.querySelectorAll<HTMLInputElement>('input.cap-in:not(:disabled)') ?? [])].filter(x => x.dataset.w === el.dataset.w);
      const next = all[all.indexOf(el) + 1];
      if (next) next.focus(); else el.blur();
    }
  };
  const cellInput = (mid: string, pid: string, w: string, enterHint = true) => {
    const v = cellVal(mid, pid, w), key = akey(mid, pid, w);
    return (
      <input key={v} className={savingKey === key ? 'cap-in tnum saving' : 'cap-in tnum'} type="text" inputMode="decimal" autoComplete="off" enterKeyHint={enterHint ? 'next' : undefined} placeholder="—"
        defaultValue={v} data-m={mid} data-p={pid} data-w={w} disabled={!canManage} aria-label={cellAria(mid, pid, w)}
        onFocus={onFocus} onKeyDown={onKey}
        onBlur={e => { if (e.target.value !== (e.target.dataset.orig ?? v)) commit(e.target, mid, pid, w); }} />
    );
  };

  if (!board.rows.length) {
    return (
      <div className="empty-state">
        <span className="ic"><Icon name="users" /></span>
        <strong>No hay personas activas en el equipo</strong>
        <span className="small">Invitá a tu equipo desde Equipo y cargá la capacidad semanal de cada persona.</span>
      </div>
    );
  }

  return (
    <>
      {/* Escritorio */}
      <div className="list-wrap cap-wrap hide-sm" data-grid="d">
        <table className="tbl static cap-grid" style={{ '--wks': weeks.length } as CSSProperties}>
          <caption className="sr-only">Horas planificadas contra la capacidad de cada persona, por semana</caption>
          <thead><tr>
            <th scope="col" className="cap-who">Persona</th>
            {weeks.map(w => <th key={w} scope="col" className={w === thisWeek ? 'cap-wk today' : 'cap-wk'}><span>{fmt.fmtShort(w)}</span><span className="xs muted">{weekSub(w, thisWeek) || ' '}</span></th>)}
          </tr></thead>
          {board.rows.map(m => {
            const open = !!expanded[m.id], projects = open ? board.memberProjects(m.id, extra[m.id]) : [];
            return (
              <tbody key={m.id} data-member={m.id} className={[flash === m.id && 'flash', open && 'open'].filter(Boolean).join(' ') || undefined}>
                <tr className="cap-row">
                  <th scope="row" className="cap-who">
                    <button type="button" className="cap-person" onClick={() => ctx.toggle(m.id)} aria-expanded={open} aria-label={(open ? 'Ocultar' : 'Ver') + ' los proyectos de ' + m.name}>
                      <Icon name="chevron-right" className="i sm chev" />
                      <Avatar member={m} large />
                      <span className="minw-0"><span className="t-title">{memberName(m)}</span>
                        <span className="t-sub cap-role"><span>{m.title || 'Sin puesto'}</span><span className="tnum">{' · ' + hText(fmt, m.weekly_capacity_minutes) + ' h/sem.'}</span></span></span>
                    </button>
                  </th>
                  {weeks.map(w => {
                    const x = board.c(m.id, w), st = board.st(m.id, w), title = cellTitle(m.id, w);
                    return (
                      <td key={w} className={'cap-cell st-' + st + (w === thisWeek ? ' today' : '')} title={title}>
                        <div className="cap-meter" role="meter" aria-label={title} aria-valuemin={0} aria-valuemax={x.capacity} aria-valuenow={x.planned}>
                          <div className="cap-bar"><span className={x.planned > 0 ? 'some' : undefined} style={{ width: board.fill(m.id, w) + '%' }} />
                            {hasReal(m.id, w) && <i className="real" style={{ left: board.realPos(m.id, w) + '%' }} />}</div>
                          <div className="cap-fig"><Icon name={stateIcon(st)} className="i sm cap-ic" />
                            <b>{hText(fmt, x.planned)}</b><span className="muted">{'/ ' + hText(fmt, x.capacity) + ' h'}</span></div>
                          <div className="cap-note">
                            <span className="state" data-tone={stateTone(st)}>{stateText(st)}</span>
                            <span className={x.over ? 'xs cap-excess' : 'xs muted'}>{freeText(m.id, w)}</span>
                            {hasReal(m.id, w) && <span className="cap-real xs"><span className="cap-tick" aria-hidden="true" /><span>{'real ' + hText(fmt, board.realMin(m.id, w)) + ' h'}</span></span>}</div>
                        </div>
                      </td>
                    );
                  })}
                </tr>
                {projects.map(p => {
                  const first = weeks.find(w => cellVal(m.id, p.id, w)) ?? weeks[0] ?? thisWeek;
                  return (
                    <tr key={p.id} className="cap-sub">
                      <th scope="row" className="cap-proj"><div className="t-title">{p.name}</div><div className="t-sub">{board.clientLabel(p.id)}</div>
                        {canManage && (
                          <span className="cap-row-acts">
                            <button type="button" className="btn" data-variant="ghost" data-size="icon-xs" aria-label={'Repetir ' + p.name + ' en las semanas siguientes'} title="Repetir hasta…"
                              onClick={() => ctx.openTool('repeat', { member_id: m.id, project_id: p.id, hours: cellVal(m.id, p.id, first), from: first })}><Icon name="repeat" className="i sm" /></button>
                            {isExtra(m.id, p.id) && (
                              <button type="button" className="btn" data-variant="ghost" data-size="icon-xs" aria-label="Quitar fila" title="Quitar fila" onClick={() => ctx.removeExtra(m.id, p.id)}><Icon name="x" className="i sm" /></button>
                            )}
                          </span>
                        )}
                      </th>
                      {weeks.map(w => <td key={w} className={w === thisWeek ? 'cap-edit today' : 'cap-edit'}>{cellInput(m.id, p.id, w)}</td>)}
                    </tr>
                  );
                })}
                {open && (
                  <tr className="cap-sub cap-add">
                    <td colSpan={weeks.length + 1}>
                      <div className="row wrap">
                        {!projects.length && <span className="xs muted">Sin horas planificadas en estas semanas.</span>}
                        {canManage ? (
                          <div className="row wrap">
                            <AddProject member={m} groups={board.addOptions(m.id, extra[m.id])} onAdd={pid => ctx.addExtra(m.id, pid)} />
                            <button type="button" className="btn" data-variant="ghost" data-size="sm" onClick={() => ctx.openTool('copy', { scope: 'member', member_id: m.id })}><Icon name="copy" />Copiar semana anterior</button>
                          </div>
                        ) : <span className="xs muted">No tenés permiso para planificar.</span>}
                      </div>
                    </td>
                  </tr>
                )}
              </tbody>
            );
          })}
          <tfoot>
            <tr><th scope="row">Capacidad del equipo</th>{weeks.map(w => <td key={w} className={w === thisWeek ? 'today' : undefined}><b>{hText(fmt, board.total(w).capacity)}</b><span className="muted">&nbsp;h</span></td>)}</tr>
            <tr><th scope="row">Planificado</th>{weeks.map(w => <td key={w} className={w === thisWeek ? 'today' : undefined}><b>{hText(fmt, board.total(w).planned)}</b><span className="muted">&nbsp;h</span><span className="xs muted">{' · ' + board.total(w).pct + ' %'}</span></td>)}</tr>
            <tr><th scope="row">Libre</th>{weeks.map(w => <td key={w} className={[w === thisWeek && 'today', board.total(w).free < 0 && 'danger'].filter(Boolean).join(' ') || undefined}><b>{hText(fmt, board.total(w).free)}</b><span className="muted">&nbsp;h</span></td>)}</tr>
          </tfoot>
        </table>
      </div>

      {/* Teléfono: personas como tarjetas, una semana por vez */}
      <div className="show-sm cap-cards" data-grid="m">
        {board.rows.map(m => {
          const x = board.c(m.id, mW), st = board.st(m.id, mW), open = !!expanded[m.id], projects = board.memberProjects(m.id, extra[m.id]);
          return (
            <article key={m.id} className={'cap-card st-' + st + (flash === m.id ? ' flash' : '')} data-member={m.id}>
              <button type="button" className="cap-person" onClick={() => ctx.toggle(m.id)} aria-expanded={open}>
                <Avatar member={m} large />
                <span className="minw-0 grow"><span className="t-title">{memberName(m)}</span><span className="t-sub">{m.title || 'Sin puesto'}</span></span>
                <span className="cap-fig">{x.over && <Icon name="alert" className="i sm" />}<b>{hText(fmt, x.planned)}</b><span className="muted">{'/ ' + hText(fmt, x.capacity) + ' h'}</span></span>
                <Icon name="chevron-down" className="i sm chev" />
              </button>
              <div className="cap-bar" role="meter" aria-label={cellTitle(m.id, mW)} aria-valuemin={0} aria-valuemax={x.capacity} aria-valuenow={x.planned}>
                <span className={x.planned > 0 ? 'some' : undefined} style={{ width: board.fill(m.id, mW) + '%' }} />
                {hasReal(m.id, mW) && <i className="real" style={{ left: board.realPos(m.id, mW) + '%' }} />}</div>
              <div className="cap-card-foot xs"><span className="cap-state">{stateText(st)}</span><span className={x.over ? 'cap-excess' : 'muted'}>{freeText(m.id, mW)}</span>
                {hasReal(m.id, mW) && <span className="cap-real"><span className="cap-tick" aria-hidden="true" /><span>{'real ' + hText(fmt, board.realMin(m.id, mW)) + ' h'}</span></span>}</div>
              {open && (
                <div className="cap-card-body">
                  {projects.map(p => (
                    <div key={p.id} className="m-row"><div className="grow minw-0"><div className="t-title">{p.name}</div><div className="t-sub">{board.clientLabel(p.id)}</div></div>
                      {cellInput(m.id, p.id, mW, false)}</div>
                  ))}
                  {!projects.length && <p className="xs muted">Sin horas planificadas en estas semanas.</p>}
                  {canManage && <div className="row wrap"><AddProject member={m} groups={board.addOptions(m.id, extra[m.id])} onAdd={pid => ctx.addExtra(m.id, pid)} compact /></div>}
                </div>
              )}
            </article>
          );
        })}
        <div className="cap-card cap-total"><div className="row"><span className="grow">Equipo</span>
          <span className="tnum"><b>{hText(fmt, board.total(mW).planned)}</b> <span className="muted">{'/ ' + hText(fmt, board.total(mW).capacity) + ' h'}</span></span></div>
          <span className={board.total(mW).free < 0 ? 'xs danger' : 'xs muted'}>{hText(fmt, board.total(mW).free) + ' h libres'}</span></div>
      </div>

      <div className="cap-legend xs muted" aria-hidden="true">
        <span className="st-free"><Icon name="circle-dashed" className="i xs cap-ic" />Con lugar (menos del 70 %)</span>
        <span className="st-ok"><Icon name="circle-check" className="i xs cap-ic" />Bien ocupada (70 a 94 %)</span>
        <span className="st-full"><Icon name={stateIcon('full')} className="i xs cap-ic" />Completa (95 a 100 %)</span>
        <span className="st-over"><Icon name="alert" className="i xs cap-ic" />Sobreasignada (más del 100 %)</span>
        {showReal && board.rows.some(m => weeks.some(w => board.realMin(m.id, w) != null)) && <span><i className="cap-tick" />Real: lo cargado en Horas</span>}
      </div>
      {canManage && <p className="xs muted hide-sm">Elegí una persona para ver sus proyectos. Escribí las horas de la semana (8, 7:30 o 12,5) y apretá Enter; vaciá la celda para borrar.</p>}
    </>
  );
}

function Avatar({ member, large = false }: { member: Member; large?: boolean }) {
  return <span className={large ? 'av lg' : 'av'} style={{ '--h': avatarHue(member.id) } as CSSProperties} aria-hidden="true">{personInitials(member.name)}</span>;
}

/** «Agregar un proyecto…»: suma una fila vacía para planificar ese proyecto, y lleva el foco a su primera celda. */
function AddProject({ member, groups, onAdd, compact = false }: { member: Member; groups: ProjectGroup[]; onAdd: (projectId: string) => void; compact?: boolean }) {
  const [sel, setSel] = useState('');
  const add = () => {
    if (!sel) return;
    onAdd(sel);
    const pid = sel;
    setSel('');
    requestAnimationFrame(() => {
      const el = [...document.querySelectorAll<HTMLInputElement>(`[data-module="capacity"] input[data-m="${CSS.escape(member.id)}"][data-p="${CSS.escape(pid)}"]:not(:disabled)`)].find(x => x.offsetParent !== null);
      el?.focus();
    });
  };
  return (
    <>
      <select className={compact ? 'select sm grow' : 'select sm'} aria-label={'Proyecto a planificar para ' + member.name} value={sel} onChange={e => setSel(e.target.value)}>
        <option value="">Agregar un proyecto…</option>
        {groups.map(g => <optgroup key={g.label} label={g.label}>{g.projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</optgroup>)}
      </select>
      <button type="button" className="btn" data-variant="outline" data-size="sm" disabled={!sel} onClick={add} aria-label={compact ? 'Agregar fila' : undefined}>
        <Icon name="plus" />{!compact && 'Agregar fila'}</button>
    </>
  );
}
