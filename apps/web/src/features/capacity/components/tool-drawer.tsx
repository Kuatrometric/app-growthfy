// Herramientas de planificación: copiar la semana anterior, repetir una asignación hasta una fecha y repartir las horas de un proyecto mensual.
// Valida con toolErrors y arma lo que se guarda con toolOps (packages/client/src/capacity/model.js); pregunta antes de perder cambios.
import { useMemo, useState, type CSSProperties, type FormEvent } from 'react';
import { isSubmitShortcut, useShortcuts } from '@growthfy/react';
import { api } from '@growthfy/client/capacity/index.js';
import { TOOL_BUTTON, TOOL_DONE, TOOL_HELP, TOOL_TITLE, copySource, retainerDefaults, retainerPreview, toolErrors, toolPeriods, toolWeeks, weeksUntil } from '@growthfy/client/capacity/model.js';
import { addDays, dayNum } from '@growthfy/core/agency.js';
import { avatarHue, personInitials } from '@growthfy/core/brand.js';
import { Dialog } from '../../../components/dialog.tsx';
import { ConfirmDialog } from '../../../components/confirm-dialog.tsx';
import { Icon } from '../../../components/icon.tsx';
import { useFormat } from '../../../lib/format.ts';
import { useCurrentSession } from '../../../lib/session-context.ts';
import { isMac } from '../../../lib/env.ts';
import { toast } from '../../../lib/toast.ts';
import { useApplyPlan } from '../api/apply-plan.ts';
import type { Allocation, RetainerPreview, Tool, ToolErrors, ToolKind } from '../types.ts';
import { buildToolOps, hText, type CapacityContext } from './shared.ts';

interface Props {
  initial: Tool;
  ctx: CapacityContext;
  tenantId: string;
  onClose: () => void;
  onDone: (tool: Tool) => void;
}

const periodLabel = (per: string) => new Intl.DateTimeFormat('es-AR', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(dayNum(per) * 864e5);
const FIELDS = ['scope', 'member_id', 'target', 'project_id', 'from', 'until', 'hours', 'period', 'people'] as const;
const snapOf = (t: Tool) => JSON.stringify(FIELDS.map(k => t[k]));

export function ToolDrawer({ initial, ctx, tenantId, onClose, onDone }: Props) {
  const session = useCurrentSession();
  const { fmt } = useFormat();
  const { board, thisWeek, allocs } = ctx;
  const [tool, setTool] = useState(initial);
  const [errs, setErrs] = useState<ToolErrors>({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [askDiscard, setAskDiscard] = useState(false);
  const apply = useApplyPlan();

  const snap = useMemo(() => snapOf(initial), [initial]);
  const dirty = snapOf(tool) !== snap;
  const weeks = useMemo(() => toolWeeks(thisWeek) as string[], [thisWeek]);
  const periods = useMemo(() => toolPeriods(session.today) as string[], [session.today]);
  const preview = retainerPreview(tool, allocs) as RetainerPreview;
  const included = board.projectById(tool.project_id)?.hours_budget_minutes ?? 0;
  const errCount = Object.keys(errs).length;

  const set = (patch: Partial<Tool>) => { setTool(t => ({ ...t, ...patch })); setErrs({}); };
  /** Al cambiar de mensual o de mes se proponen las horas incluidas y quienes ya trabajan en él ese mes. */
  const setRetainer = (patch: Partial<Tool>) => setTool(t => {
    const next = { ...t, ...patch };
    return { ...next, ...(retainerDefaults(next, { project: board.projectById(next.project_id), allocs, rows: board.rows, num: fmt.num }) as Pick<Tool, 'hours' | 'people'>) };
  });
  const setKind = (kind: ToolKind) => {
    setError(''); setErrs({});
    if (kind === 'retainer') setRetainer({ kind, project_id: tool.project_id || board.retainers[0]?.id || '' });
    else set({ kind });
  };
  const togglePerson = (id: string) => set({ people: tool.people.includes(id) ? tool.people.filter(x => x !== id) : [...tool.people, id] });
  const requestClose = () => { if (busy) return; if (dirty) setAskDiscard(true); else onClose(); };
  const focusErr = () => document.querySelector<HTMLElement>('#cap-tool [aria-invalid="true"], #cap-tool [data-invalid="true"] input')?.focus();

  const run = async (e?: FormEvent) => {
    e?.preventDefault();
    if (busy) return;
    setError('');
    const found = toolErrors(tool) as ToolErrors;
    setErrs(found);
    if (Object.keys(found).length) { requestAnimationFrame(focusErr); return; }
    setBusy(true);
    try {
      const source = tool.kind === 'copy' ? (await api().allocations(tenantId, copySource(tool), copySource(tool))) as Allocation[] : [];
      const r = buildToolOps(tool, { allocs, rows: board.rows, projectById: board.projectById, source, fmtShort: d => fmt.fmtShort(d) });
      if ('error' in r) { setError(r.error); setBusy(false); return; }
      await apply.mutateAsync(r.ops);
      toast('success', TOOL_DONE[tool.kind], fmt.plural(r.ops.filter(o => o.minutes > 0).length, 'asignación guardada', 'asignaciones guardadas') + '.');
      onDone(tool);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setError(msg); setBusy(false);
      toast('error', 'No se pudo guardar la planificación', msg);
    }
  };
  useShortcuts(e => { if (isSubmitShortcut(e)) { e.preventDefault(); void run(); } }, true);

  const noRetainers = tool.kind === 'retainer' && !board.retainers.length;
  const invalid = (k: keyof ToolErrors) => (errs[k] ? true : undefined);
  const fieldErr = (k: keyof ToolErrors, id: string) => errs[k] ? <p className="field-error" id={id} role="alert">{errs[k]}</p> : null;

  return (
    <>
      <Dialog open onRequestClose={requestClose} className="drawer" side="right" labelledBy="cap-tool-title">
        <article>
            <header>
              <div className="row">
                <Icon name="gauge" />
                <h2 id="cap-tool-title" className="title-md">{TOOL_TITLE[tool.kind]}</h2>
                <span className="grow" />
                <button type="button" className="btn" data-variant="ghost" data-size="icon-sm" aria-label="Cerrar" onClick={requestClose}><Icon name="x" /></button>
              </div>
              <p className="muted small">{TOOL_HELP[tool.kind]}</p>
            </header>
            <section className="drawer-body"><form id="cap-tool" className="stack" onSubmit={run} noValidate>
              <div className="segmented" role="group" aria-label="Herramienta">
                {(['copy', 'repeat', 'retainer'] as const).map(k => (
                  <button key={k} type="button" aria-pressed={tool.kind === k} onClick={() => setKind(k)}>{k === 'copy' ? 'Copiar' : k === 'repeat' ? 'Repetir' : 'Mensual'}</button>
                ))}
              </div>

              {tool.kind === 'copy' && (
                <div className="stack">
                  <label className="field" data-invalid={invalid('target')}><span className="label">Semana a completar</span>
                    <select className="select" value={tool.target} onChange={e => set({ target: e.target.value })} aria-invalid={invalid('target')} aria-describedby="cap-e-target">
                      {weeks.map(w => <option key={w} value={w}>{'Semana del ' + fmt.fmtShort(w) + (w === thisWeek ? ' (esta)' : '')}</option>)}</select>
                    <span className="xs muted">{'Se copia la semana del ' + fmt.fmtShort(addDays(tool.target, -7)) + '.'}</span>
                    {fieldErr('target', 'cap-e-target')}</label>
                  <div className="field"><span className="label">Para</span>
                    <div className="segmented" role="group" aria-label="Para quién">
                      <button type="button" aria-pressed={tool.scope === 'all'} onClick={() => set({ scope: 'all' })}>Todo el equipo</button>
                      <button type="button" aria-pressed={tool.scope === 'member'} onClick={() => set({ scope: 'member', member_id: tool.member_id || board.rows[0]?.id || '' })}>Una persona</button>
                    </div></div>
                  {tool.scope === 'member' && (
                    <label className="field" data-invalid={invalid('member_id')}><span className="label">Persona</span>
                      <select className="select" value={tool.member_id} onChange={e => set({ member_id: e.target.value })} aria-invalid={invalid('member_id')} aria-describedby="cap-e-member">
                        {board.rows.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}</select>
                      {fieldErr('member_id', 'cap-e-member')}</label>
                  )}
                </div>
              )}

              {tool.kind === 'repeat' && (
                <div className="stack">
                  <label className="field" data-invalid={invalid('member_id')}><span className="label">Persona</span>
                    <select className="select" value={tool.member_id} onChange={e => set({ member_id: e.target.value })} aria-invalid={invalid('member_id')} aria-describedby="cap-e-rmember">
                      <option value="">Elegí…</option>{board.rows.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}</select>
                    {fieldErr('member_id', 'cap-e-rmember')}</label>
                  <label className="field" data-invalid={invalid('project_id')}><span className="label">Proyecto</span>
                    <select className="select" value={tool.project_id} onChange={e => set({ project_id: e.target.value })} aria-invalid={invalid('project_id')} aria-describedby="cap-e-rproject">
                      <option value="">Elegí…</option>
                      {board.projectGroups.map(g => <optgroup key={g.label} label={g.label}>{g.projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</optgroup>)}</select>
                    {fieldErr('project_id', 'cap-e-rproject')}</label>
                  <label className="field" data-invalid={invalid('hours')}><span className="label">Horas por semana</span>
                    <input className="input tnum" type="text" inputMode="decimal" placeholder="8 o 7:30" value={tool.hours} onChange={e => set({ hours: e.target.value })} aria-invalid={invalid('hours')} aria-describedby="cap-e-rhours" />
                    {fieldErr('hours', 'cap-e-rhours')}</label>
                  <div className="cap-two">
                    <label className="field"><span className="label">Desde</span>
                      <select className="select" value={tool.from} onChange={e => set({ from: e.target.value })}>{weeks.map(w => <option key={w} value={w}>{fmt.fmtShort(w)}</option>)}</select></label>
                    <label className="field" data-invalid={invalid('until')}><span className="label">Hasta (inclusive)</span>
                      <select className="select" value={tool.until} onChange={e => set({ until: e.target.value })} aria-invalid={invalid('until')} aria-describedby="cap-e-until">
                        {weeks.filter(w => w >= tool.from).map(w => <option key={w} value={w}>{fmt.fmtShort(w)}</option>)}</select>
                      {fieldErr('until', 'cap-e-until')}</label>
                  </div>
                  {tool.from && tool.until >= tool.from && (
                    <p className="xs muted">{'Son ' + fmt.plural(weeksUntil(tool.from, tool.until).length, 'semana', 'semanas') + '. Si ya había horas en esas semanas, se reemplazan.'}</p>
                  )}
                </div>
              )}

              {tool.kind === 'retainer' && (
                <div className="stack">
                  {noRetainers ? (
                    <div className="empty-state compact"><strong>No hay proyectos mensuales activos</strong><span>Creá uno en Proyectos.</span></div>
                  ) : (
                    <>
                      <label className="field" data-invalid={invalid('project_id')}><span className="label">Proyecto mensual</span>
                        <select className="select" value={tool.project_id} onChange={e => setRetainer({ project_id: e.target.value })} aria-invalid={invalid('project_id')} aria-describedby="cap-e-mproject">
                          {board.retainers.map(p => <option key={p.id} value={p.id}>{board.clientLabel(p.id) + ' · ' + p.name}</option>)}</select>
                        {fieldErr('project_id', 'cap-e-mproject')}</label>
                      <div className="cap-two">
                        <label className="field"><span className="label">Mes</span>
                          <select className="select" value={tool.period} onChange={e => setRetainer({ period: e.target.value })}>{periods.map(per => <option key={per} value={per}>{periodLabel(per)}</option>)}</select></label>
                        <label className="field" data-invalid={invalid('hours')}><span className="label">Horas a repartir</span>
                          <input className="input tnum" type="text" inputMode="decimal" placeholder="40" value={tool.hours} onChange={e => set({ hours: e.target.value })} aria-invalid={invalid('hours')} aria-describedby="cap-e-mhours" />
                          {fieldErr('hours', 'cap-e-mhours')}</label>
                      </div>
                      <fieldset className="field cap-people" data-invalid={invalid('people')} aria-invalid={invalid('people')}><legend className="label">Personas</legend>
                        {board.rows.map(m => (
                          <label key={m.id} className="cap-person-opt"><input type="checkbox" className="input" checked={tool.people.includes(m.id)} onChange={() => togglePerson(m.id)} />
                            <span className="av" style={{ '--h': avatarHue(m.id) } as CSSProperties} aria-hidden="true">{personInitials(m.name)}</span><span className="grow">{m.name}</span>
                            {!!preview.per[m.id] && <span className="xs tnum muted">{hText(fmt, preview.per[m.id]) + ' h'}</span>}</label>
                        ))}
                        {errs.people && <p className="field-error" role="alert">{errs.people}</p>}
                      </fieldset>
                      {preview.rows.length > 0 && (
                        <div className="mini-list">
                          {preview.weeks.map(w => (
                            <div key={w} className="mini-row"><span className="grow">{'Semana del ' + fmt.fmtShort(w)}</span>
                              <span className="tnum">{hText(fmt, preview.rows.filter(r => r.week_start === w).reduce((s, r) => s + r.minutes, 0)) + ' h'}</span></div>
                          ))}
                        </div>
                      )}
                      <p className="xs muted">{'Incluidas en el proyecto: ' + hText(fmt, included) + ' h por mes.' + (preview.others ? ' Otras personas ya tienen ' + hText(fmt, preview.others) + ' h planificadas ese mes.' : '') + ' A quienes elijas se les reemplaza lo planificado en este proyecto ese mes.'}</p>
                      {preview.rows.length > 0 && preview.min + preview.others > included && (
                        <div className="alert" data-variant="warning" role="status"><Icon name="alert" /><section><p>Con esto el mes queda con más horas planificadas que las incluidas: riesgo de sobreservicio.</p></section></div>
                      )}
                    </>
                  )}
                </div>
              )}
            </form></section>
            <footer>
              <span className="grow" />
              {(error || errCount > 0) && (
                <div className="form-summary" role="alert"><span>{error || (errCount === 1 ? 'Hay 1 campo para corregir.' : 'Hay ' + errCount + ' campos para corregir.')}</span>
                  {errCount > 0 && <button type="button" onClick={focusErr}>Ver</button>}</div>
              )}
              {noRetainers && <span className="form-summary muted">No hay proyectos mensuales para planificar</span>}
              <button type="button" className="btn" data-variant="outline" onClick={requestClose}>Cancelar</button>
              <button type="submit" form="cap-tool" className="btn" disabled={busy || noRetainers}>{busy ? 'Guardando…' : TOOL_BUTTON[tool.kind]}
                {!busy && <kbd className="kbd ml-xs hide-sm">{isMac ? '⌘↵' : 'Ctrl↵'}</kbd>}</button>
            </footer>
        </article>
      </Dialog>
      <ConfirmDialog id="cap-discard" open={askDiscard} title="¿Descartar los cambios?" confirm="Descartar cambios" cancel="Seguir editando" destructive
        onConfirm={() => { setAskDiscard(false); onClose(); }} onCancel={() => setAskDiscard(false)}>
        Hay cambios sin guardar. Si salís ahora, se pierden.
      </ConfirmDialog>
    </>
  );
}
