// Pantalla Capacidad: planificación semanal del equipo (allocation) contra la capacidad de cada persona, por proyecto, con lo cargado
// en Horas para las semanas pasadas. La misma pantalla que apps/app/features/capacity/; los cálculos, en packages/client/src/capacity/model.js.
import { useEffect, useMemo, useState } from 'react';
import { shortcutBlocked, usePermission, useShortcuts, useStoredState } from '@growthfy/react';
import { addDays, weekStart, weeksFrom } from '@growthfy/core/agency.js';
import { MSG, P, SPANS, newTool, retainerDefaults } from '@growthfy/client/capacity/model.js';
import '@growthfy/ui/capacity.css';
import { ModulePage } from '../../../components/module-page.tsx';
import { Icon } from '../../../components/icon.tsx';
import { Menu } from '../../../components/menu.tsx';
import { useFormat } from '../../../lib/format.ts';
import { useCurrentSession } from '../../../lib/session-context.ts';
import { toast } from '../../../lib/toast.ts';
import { useCapacityPlan, useCapacityRefs } from '../api/get-capacity.ts';
import type { Tool, ToolKind } from '../types.ts';
import { CapacityStats } from './capacity-stats.tsx';
import { TeamView } from './team-view.tsx';
import { ProjectsView } from './projects-view.tsx';
import { ToolDrawer } from './tool-drawer.tsx';
import { buildBoard, type CapacityContext } from './shared.ts';

type Tab = 'team' | 'projects';

interface Props {
  /** Persona a mostrar (desde una alerta de sobreasignación: #/capacidad?member=<id>). */
  focusMember?: string;
  /** Avisa que ya se mostró, para sacarla de la dirección (que recargar no la repita). */
  onFocused?: () => void;
  /** Link a Horas (la pantalla de las horas cargadas). */
  timeHref?: string;
}

export function CapacityPage({ focusMember = '', onFocused, timeHref }: Props) {
  const session = useCurrentSession();
  const { fmt } = useFormat();
  const canManage = usePermission(P.MANAGE);
  const canViewTeam = usePermission(P.VIEW);
  const canSeeTime = usePermission(P.H_ALL);
  const today = session.today as string;
  const thisWeek = weekStart(today) as string;
  const meId = (session.me as { id: string } | null)?.id ?? '';
  const tenantId = (session.tenant as { id: string }).id;

  const [tab, setTab] = useStoredState<Tab>('capTab', 'team', r => (r === 'team' || r === 'projects' ? r : undefined));
  const [span, setSpan] = useStoredState<number>('capSpan', 6, r => (SPANS.includes(Number(r)) ? Number(r) : undefined));
  const [showReal, setShowReal] = useStoredState<boolean>('capReal', true, r => r === '1', v => (v ? '1' : '0'));
  const [start, setStart] = useState(thisWeek);
  const [mWeek, setMWeek] = useState(0);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [extra, setExtra] = useState<Record<string, string[]>>({});
  const [flash, setFlash] = useState('');
  const [tool, setTool] = useState<Tool | null>(null);

  const weeks = useMemo(() => weeksFrom(start, span) as string[], [start, span]);
  const refs = useCapacityRefs(tenantId);
  const plan = useCapacityPlan(session, weeks);
  const board = useMemo(() => buildBoard({
    ...refs.data, allocs: plan.data?.allocs ?? [], weeks, real: plan.data?.real ?? null, realAll: plan.data?.realAll ?? false, meId, canViewTeam, thisWeek,
  }), [refs.data, plan.data, weeks, meId, canViewTeam, thisWeek]);

  const loading = refs.isPending || (plan.isPending && !plan.data);
  const loadError = refs.error ? 'No se pudo cargar la capacidad: ' + errText(refs.error) : plan.error ? 'No se pudo cargar la planificación: ' + errText(plan.error) : '';
  const mW = weeks[mWeek] ?? weeks[0] ?? thisWeek;
  const isTodayVisible = weeks.includes(thisWeek);
  const hasRealData = !!plan.data?.real;

  const goWeek = (n: number) => {
    if (n === 0) { setStart(thisWeek); setMWeek(0); } else setStart(s => addDays(s, 7 * n) as string);
  };
  const changeSpan = (n: number) => { setSpan(n); if (mWeek >= n) setMWeek(0); };

  const openTool = (kind: ToolKind, preset: Partial<Tool> = {}) => {
    if (!canManage) { toast('error', 'Solo lectura', MSG.noPerm); return; }
    const t = newTool(kind, { weeks, thisWeek, preset }) as Tool;
    if (kind === 'retainer') {
      t.project_id ||= board.retainers[0]?.id ?? '';
      Object.assign(t, retainerDefaults(t, { project: board.projectById(t.project_id), allocs: plan.data?.allocs ?? [], rows: board.rows, num: fmt.num }));
    }
    setTool(t);
  };

  // Desde una alerta: la persona a la vista, abierta, en la semana en la que se pasa (o esta) y resaltada un momento.
  useEffect(() => {
    if (!focusMember || loading || plan.isPlaceholderData) return;
    if (!isTodayVisible) { setStart(thisWeek); return; }
    setTab('team');
    const over = weeks.findIndex(w => board.c(focusMember, w).over);
    setMWeek(over >= 0 ? over : Math.max(0, weeks.indexOf(thisWeek)));
    setExpanded(e => ({ ...e, [focusMember]: true }));
    setFlash(focusMember);
    if (!board.rows.some(m => m.id === focusMember)) toast('info', 'No ves a esa persona', 'Está inactiva o no tenés permiso para ver su planificación.');
    requestAnimationFrame(() => {
      const el = [...document.querySelectorAll<HTMLElement>(`[data-module="capacity"] [data-member="${CSS.escape(focusMember)}"]`)].find(x => x.offsetParent !== null);
      el?.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    });
    onFocused?.();
    // Una vez por persona pedida, cuando están los datos (no en cada cambio del tablero).
  }, [focusMember, loading, plan.isPlaceholderData, isTodayVisible]);
  useEffect(() => {
    if (!flash) return;
    const t = setTimeout(() => setFlash(''), 2400);
    return () => clearTimeout(t);
  }, [flash]);

  // Los mismos atajos que la pantalla de Alpine: [ y ] cambian de semana.
  useShortcuts(e => {
    if (shortcutBlocked(e)) return;
    if (e.key === '[') goWeek(-1);
    else if (e.key === ']') goWeek(1);
  }, !loading);

  const ctx: CapacityContext = {
    board, weeks, thisWeek, mW, canManage, meId, showReal, allocs: plan.data?.allocs ?? [],
    expanded, toggle: mid => setExpanded(e => ({ ...e, [mid]: !e[mid] })),
    extra, addExtra: (mid, pid) => setExtra(x => ({ ...x, [mid]: [...new Set([...(x[mid] ?? []), pid])] })),
    removeExtra: (mid, pid) => setExtra(x => ({ ...x, [mid]: (x[mid] ?? []).filter(id => id !== pid) })),
    flash, openTool,
  };
  const kpi = board.kpi;
  const range = weeks.length ? fmt.fmtShort(weeks[0]) + ' – ' + fmt.fmtShort(addDays(weeks[weeks.length - 1], 6)) : '';

  return (
    <ModulePage id="capacity" className="cap-page">
      <div className="page-head cap-pagehead">
        <div>
          <h1>Capacidad</h1>
          <p className="muted small">Quién está ocupado y quién tiene lugar. <span className="kbd-hint">Atajos: <kbd className="kbd">[</kbd> <kbd className="kbd">]</kbd> cambian de semana.</span></p>
        </div>
        <div className="page-actions cap-head-actions">
          {canManage ? (
            <div className="cap-tools">
              <Menu label="Herramientas" icon="settings" items={[
                { label: 'Copiar semana anterior', icon: 'copy', onSelect: () => openTool('copy') },
                { label: 'Repetir hasta…', icon: 'repeat', onSelect: () => openTool('repeat') },
              ]} />
              <button type="button" className="btn" data-size="sm" onClick={() => openTool('retainer')}><Icon name="calendar-check" />Planificar proyecto mensual</button>
            </div>
          ) : (
            <span className="badge" data-variant="outline" title="No tenés permiso para planificar."><Icon name="lock" className="i sm" />Solo lectura</span>
          )}
        </div>
      </div>

      {loadError && (
        <div className="alert" data-variant="destructive" role="alert"><Icon name="alert" />
          <section><p>{loadError}</p>
            <button type="button" className="btn mt-sm" data-variant="outline" data-size="sm" onClick={() => { void refs.refetch(); void plan.refetch(); }}>Reintentar</button></section></div>
      )}

      {loading && !loadError && (
        <div className="stack-sm" aria-busy="true" aria-label="Cargando la capacidad">
          <div className="skeleton h4" />{[1, 2, 3, 4, 5, 6].map(k => <div key={k} className="skeleton row" />)}
        </div>
      )}

      {!loading && !loadError && (
        <div className="stack">
          <p className="cap-band xs muted"><span>{(kpi.week === thisWeek ? 'Esta semana, del ' : 'Semana del ') + fmt.fmtShort(kpi.week)}</span>
            {timeHref && session.hoursOn && canSeeTime && (
              <span className="cap-band-link"><span className="cap-band-sep" aria-hidden="true">&nbsp;·&nbsp;</span><a className="link-btn link-u" href={timeHref}>Ver las horas cargadas, en Horas</a></span>
            )}</p>
          <CapacityStats kpi={kpi} people={board.rows.length} />

          <div className="toolbar cap-toolbar">
            <div className="segmented" role="group" aria-label="Vista">
              <button type="button" aria-pressed={tab === 'team'} onClick={() => setTab('team')}><Icon name="users" className="i sm" />Equipo</button>
              <button type="button" aria-pressed={tab === 'projects'} onClick={() => setTab('projects')}><Icon name="folder" className="i sm" />Proyectos
                {board.overRetainers > 0 && (
                  <span className="cap-n" title={fmt.plural(board.overRetainers, 'proyecto mensual', 'proyectos mensuales') + ' con más horas planificadas que las incluidas'}>
                    <Icon name="alert" className="i xs" />{board.overRetainers}<span className="sr-only">{board.overRetainers === 1 ? ' excedido en horas' : ' excedidos en horas'}</span></span>
                )}</button>
            </div>
            <div className="week-nav">
              <button type="button" className="btn" data-variant="outline" data-size="icon-sm" aria-label="Semana anterior" title="Semana anterior ([)" onClick={() => goWeek(-1)}><Icon name="chevron-right" className="i rot-180" /></button>
              <button type="button" className="btn" data-variant="outline" data-size="sm" onClick={() => goWeek(0)} disabled={start === thisWeek}>Hoy</button>
              <button type="button" className="btn" data-variant="outline" data-size="icon-sm" aria-label="Semana siguiente" title="Semana siguiente (])" onClick={() => goWeek(1)}><Icon name="chevron-right" /></button>
              <strong className="week-label" aria-live="polite">{range}</strong>
            </div>
            <span className="grow" />
            <div className="segmented hide-sm" role="group" aria-label="Cantidad de semanas">
              {SPANS.map((n: number) => <button key={n} type="button" aria-pressed={span === n} onClick={() => changeSpan(n)}>{n + ' sem'}</button>)}
            </div>
            {tab === 'team' && hasRealData && (
              <label className="cap-switch" title="Real: marca lo cargado en Horas sobre lo planificado (semanas pasadas y actual)">
                <input type="checkbox" className="input" role="switch" checked={showReal} onChange={e => setShowReal(e.target.checked)} /> <span className="small">Ver real</span></label>
            )}
          </div>

          {!canViewTeam && <p className="xs muted cap-own"><Icon name="eye" className="i sm" /> Ves solo tu planificación: para ver la del equipo hace falta el permiso «Ver el equipo».</p>}

          <div className="week-strip show-sm" role="group" aria-label="Semana">
            {weeks.map((w, i) => {
              const over = tab === 'team' ? board.overCount(w) : 0;
              return (
                <button key={w} type="button" aria-pressed={mWeek === i} className={w === thisWeek ? 'today' : undefined} onClick={() => setMWeek(i)}>
                  <span className="xs cap-wk-top"><span>{w === thisWeek ? 'Hoy' : ' '}</span>
                    {over > 0 && <span className="cap-dot" title={over + (over === 1 ? ' sobreasignada' : ' sobreasignadas')} aria-hidden="true"><Icon name="alert" className="i xs" />{over}</span>}</span>
                  <b>{fmt.fmtShort(w)}</b>
                  {over > 0 && <span className="sr-only">{', ' + over + (over === 1 ? ' sobreasignada' : ' sobreasignadas')}</span>}
                </button>
              );
            })}
          </div>

          <div className={plan.isPlaceholderData ? 'stack dim' : 'stack'}>
            {tab === 'team' ? <TeamView ctx={ctx} /> : <ProjectsView ctx={ctx} />}
          </div>
        </div>
      )}

      {tool && (
        <ToolDrawer key={tool.kind + tool.member_id + tool.project_id} initial={tool} ctx={ctx} tenantId={tenantId}
          onClose={() => setTool(null)}
          onDone={t => { setTool(null); if (t.kind === 'copy' && !weeks.includes(t.target)) setStart(t.target); }} />
      )}
    </ModulePage>
  );
}

const errText = (e: unknown) => (e instanceof Error ? e.message : String(e));
