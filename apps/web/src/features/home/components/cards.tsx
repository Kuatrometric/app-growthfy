// Las tarjetas de «para hoy» de Inicio (mis tareas con mi semana, alertas y cobranzas vencidas) y la lista de proyectos mensuales.
// El mismo marcado que apps/app/features/home/home.html.
import * as A from '@growthfy/core/agency.js';
import { LABELS } from '@growthfy/core/labels.js';
import { DELIVERY_TEXT, burnWidth, collTotals, dlCounts, markLeft, paceText, retCounts } from '@growthfy/client/home/model.js';
import { alertIcon, moreText, segs, sevLabel } from '@growthfy/client/alerts/model.js';
import { Icon } from '../../../components/icon.tsx';
import { cfg } from '../../../lib/env.ts';
import { openBell, useOpenAlert } from '../../../lib/alerts.ts';
import type { Retainer } from '../types.ts';
import type { HomeView } from './view.ts';

const TASK_STATUS = (LABELS as Record<string, Record<string, string>>).taskStatus ?? {};

/** Barra y textos de «Mi semana» (la franja de arriba y la tarjeta usan lo mismo). */
export function WeekBar({ view }: { view: HomeView }) {
  const { week, fmt } = view;
  return (
    <div className={'burn pace-' + week.pace} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(week.pct)} aria-label="Horas cargadas esta semana sobre tu capacidad">
      <span style={{ width: week.pct + '%' }} />{week.expectedPct < 100 && <i style={{ left: week.expectedPct + '%' }} title="Lo esperado a hoy" />}
      <span className="sr-only">{fmt.pctText(week.pct, 0)}</span>
    </div>
  );
}
export function WeekFigures({ view }: { view: HomeView }) {
  const { fmt, week } = view;
  const [, value, unit] = fmt.figParts(fmt.hoursText(view.logged)) as string[];
  return <>
    <span className="small"><b className="home-hours-fig"><span>{value}</span><span className="unit">{unit}</span></b> <span className="muted">{'de ' + fmt.hoursText(view.capacity, 0) + ' esta semana'}</span></span>
    {view.capacity > 0 && <span className={'pace-text small pace-' + week.pace}><span>{fmt.pctText(week.pct, 0)}</span>
      {week.pace !== 'ok' && <span className="pace-label"><i className="pace-dot" /><span>{week.pace === 'over' ? 'muy atrasado' : 'atrasado'}</span></span>}</span>}
  </>;
}
export function DayActions({ view }: { view: HomeView }) {
  if (!view.canLog) return null;
  return (
    <div className="day-actions">
      <a className="btn" data-variant="outline" data-size="sm" href={view.link('time', { act: 'openLog' })}><Icon name="plus" />Cargar horas</a>
      <a className="btn" data-variant="outline" data-size="sm" href={view.link('time', { act: 'startTimer' })}><Icon name="play" />Iniciar cronómetro</a>
    </div>
  );
}

function dueText(view: HomeView, t: { when: string; end_date: string }) {
  if (t.when === 'today') return 'Vence hoy';
  if (t.when === 'overdue') { const n = A.dayNum(view.today) - A.dayNum(t.end_date); return n === 1 ? 'Venció ayer' : 'Venció hace ' + n + ' días'; }
  try { return new Intl.DateTimeFormat(cfg.LOCALE || 'es-AR', { weekday: 'long', timeZone: 'UTC' }).format(A.dayNum(t.end_date) * 864e5); } catch { return view.fmt.fmtShort(t.end_date); }
}

export function DayCard({ view }: { view: HomeView }) {
  const { fmt, day, dayTasks, groups } = view;
  const shown = dayTasks.slice(0, 8);
  const canTasks = view.canOpen('tasks');
  return (
    <section className="viz-panel home-card home-day" aria-labelledby="h-day">
      <header className="home-card-head"><h2 id="h-day">Mis tareas</h2>{dayTasks.length > 0 && <span className="home-n">{dayTasks.length}</span>}
        <span className="grow" />{groups.overdue.length > 0 && <span className="muted xs">{fmt.plural(groups.overdue.length, 'vencida', 'vencidas')}</span>}</header>
      {day.error && <div className="alert" data-variant="destructive" role="alert"><Icon name="alert" /><section><p><span>{fmt && String((day.error as Error).message || day.error)}</span></p>
        <button type="button" className="btn" data-variant="outline" data-size="xs" onClick={() => void day.refetch()}>Reintentar</button></section></div>}
      {view.hoursOn && (
        <div className="day-hours" role="group" aria-labelledby="h-day-week">
          <h3 className="day-hours-title" id="h-day-week">Mi semana</h3>
          <div className="day-hours-head"><WeekFigures view={view} /></div>
          <WeekBar view={view} />
          <p className="muted xs">{day.isPending ? 'Cargando…' : view.weekHint}</p>
          <DayActions view={view} />
        </div>
      )}
      <div className="home-card-body">
        {day.isPending && <div className="day-skel"><div className="skeleton row" /><div className="skeleton row" /><div className="skeleton row" /></div>}
        {!day.isPending && !dayTasks.length && !day.error && (
          <div className="empty-state compact"><div className="ic"><Icon name="check" /></div><strong>Nada urgente en tus tareas</strong><span>No tenés tareas vencidas ni que venzan en los próximos días.</span></div>
        )}
        {shown.length > 0 && (
          <ul className="mini-list home-list">
            {shown.map(t => {
              const inner = <>
                <Icon name={'pr-' + (t.priority || 'normal')} className={'i sm pr-' + t.priority} />
                <span className="grow"><span className="home-item-title">{t.title}</span>
                  <span className="home-item-sub muted">{[t.client_name, t.project_name].filter(Boolean).join(' · ') || TASK_STATUS[t.status] || t.status}</span></span>
                <span className={'due' + (t.when === 'overdue' ? ' late' : t.when === 'today' ? ' soon' : '')}>{dueText(view, t)}</span>
              </>;
              return <li key={t.id}>{canTasks ? <a className="home-item" href={view.link('tasks', { open: t.id })}>{inner}</a> : <button type="button" className="home-item" disabled>{inner}</button>}</li>;
            })}
          </ul>
        )}
        {dayTasks.length > shown.length && canTasks && (
          <a className="home-card-more" href={view.link('tasks')}><span>{'Ver las ' + dayTasks.length + ' en Tareas'}</span><Icon name="arrow-right" className="i sm" /></a>
        )}
      </div>
    </section>
  );
}

export function AlertsCard({ view }: { view: HomeView }) {
  const { alerts, topGroups, alertGroups, crit, hoursOn } = view;
  const openAlert = useOpenAlert();
  const more = alerts.groups.length > topGroups.length;
  return (
    <section className="viz-panel home-card home-alerts" aria-labelledby="h-alerts">
      <header className="home-card-head"><h2 id="h-alerts">Necesitan atención</h2>{alerts.items.length > 0 && <span className="home-n">{alerts.items.length}</span>}
        <span className="grow" />{crit.shown > 0 && <span className="home-crit xs"><b>{crit.shown}</b><span>{crit.shown === 1 ? ' crítica' : ' críticas'}</span></span>}</header>
      <div className="home-card-body">
        {!alerts.groups.length && (
          <div className="empty-state compact"><div className="ic"><Icon name="bell" /></div><strong>Sin alertas</strong>
            <span>{hoursOn ? 'Te avisamos acá y en la campana si un proyecto mensual se pasa de horas, vence una factura o una tarea.' : 'Te avisamos acá y en la campana si un proyecto viene atrasado con sus entregables, vence una factura o una tarea.'}</span></div>
        )}
        {topGroups.length > 0 && (
          <ul className="mini-list home-list">
            {topGroups.map(g => (
              <li key={g.key}><button type="button" className={'home-item home-alert sev-' + g.severity + (g.unread ? ' unread' : '')}
                onClick={() => (g.items.length === 1 ? openAlert(g.top) : openBell(g.key))}>
                <span className="home-alert-ic" aria-hidden="true"><Icon name={alertIcon(g.top)} className="i sm" /></span>
                <span className="grow"><span className="home-item-title" title={g.top.title}>{g.top.title}</span>
                  <span className="home-item-sub muted">{(segs(g.top.detail || g.label) as string[]).map((s, k) => <span className="seg" key={k}>{s}</span>)}
                    {g.items.length > 1 && <span className="home-more">{moreText(g)}</span>}</span></span>
                <span className={'home-sev sev-' + g.severity}>{g.severity === 'critical' && <Icon name="alert" className="i kpi-mark kpi-warn" />}<span>{sevLabel(g.severity)}</span></span>
              </button></li>
            ))}
          </ul>
        )}
        {(view.alertsNote || more) && (
          <div className="home-card-foot">
            {more && <button type="button" className="home-card-more" onClick={() => openBell()}><span>{'Ver las ' + alerts.items.length + ' alertas'}</span><Icon name="arrow-right" className="i sm" /></button>}
            {view.alertsNote && <span className="home-more-note muted xs">{view.alertsNote}</span>}
          </div>
        )}
        {alertGroups.length === 0 && alerts.groups.length > 0 && null}
      </div>
    </section>
  );
}

export function CollectionsCard({ view }: { view: HomeView }) {
  const { coll, fmt } = view;
  const data = coll.data;
  const shortDate = (d: string) => fmt.fmtShort(d).replace(/\bsept\b/, 'sep');
  const canInv = view.canOpen('invoices');
  const totals = data ? collTotals(data) as [string, number][] : [];
  const parts = (t: string) => fmt.figParts(t) as string[];
  return (
    <section className="viz-panel home-card" aria-labelledby="h-coll">
      <header className="home-card-head"><h2 id="h-coll">Cobranzas vencidas</h2>{!!data?.count && <span className="home-n">{data.count}</span>}</header>
      <div className="home-card-body">
        {coll.error && <div className="alert" data-variant="destructive" role="alert"><Icon name="alert" /><section><p><span>{String((coll.error as Error).message || coll.error)}</span></p>
          <button type="button" className="btn" data-variant="outline" data-size="xs" onClick={() => void coll.refetch()}>Reintentar</button></section></div>}
        {coll.isPending && <div className="day-skel"><div className="skeleton row" /><div className="skeleton row" /></div>}
        {data && !data.rows.length && (
          <div className="empty-state compact"><div className="ic"><Icon name="check" /></div><strong>Todo cobrado a tiempo</strong><span>No hay facturas vencidas con saldo pendiente.</span></div>
        )}
        {data && data.rows.length > 0 && (
          <ul className="mini-list home-list">
            {data.rows.map(i => {
              const [c, n, u] = parts(fmt.fmtCentsShort(i.balance, i.currency));
              const inner = <>
                <span className="grow"><span className="home-item-title">{i.client_name}</span>
                  <span className="home-item-sub coll-sub muted"><span className="seg">{i.number ? 'Factura N.º ' + i.number : 'venció el ' + shortDate(i.due_date)}</span></span></span>
                <span className="coll-amt"><b className="money"><span className="cur">{c!.trim()}</span><span>{n! + u!}</span></b>
                  <span className="coll-days" title={'Venció el ' + shortDate(i.due_date)}>
                    {i.days > 30 && <span className="coll-crit" title="Crítica: vencida hace más de 30 días"><Icon name="alert" className="i kpi-mark kpi-warn" />Crítica · </span>}
                    <span>{'hace ' + fmt.plural(i.days, 'día', 'días')}</span>{i.number && <span className="sr-only">{', venció el ' + shortDate(i.due_date)}</span>}</span></span>
              </>;
              return <li key={i.id}>{canInv ? <a className="home-item" href={view.link('invoices', { open: i.id })}>{inner}</a> : <button type="button" className="home-item" disabled>{inner}</button>}</li>;
            })}
          </ul>
        )}
        {totals.length > 0 && (
          <div className="coll-total"><span>Total vencido</span><b className="money">
            {totals.map(([cur, v], k) => { const [c, n, u] = parts(fmt.fmtCentsShort(v, cur)); return <span key={cur}>{k > 0 && <span className="coll-plus"> + </span>}<span className="cur">{c!.trim()}</span><span>{n! + u!}</span></span>; })}
          </b></div>
        )}
        {canInv && <a className="home-card-more" href={view.link('invoices')}><span>Ver facturas</span><Icon name="arrow-right" className="i sm" /></a>}
      </div>
    </section>
  );
}

export function Retainers({ view }: { view: HomeView }) {
  const { fmt, hoursOn, canFin, retRows, dlRows, retLoading, cur, seesAll } = view;
  const pctOr = (x: number | null | undefined) => (x == null ? '—' : fmt.pctText(x, 0));
  const curLabel = (r: Retainer) => ((r.currency || cur) === 'USD' ? 'US$' : (r.currency || cur));
  const href = (r: Retainer) => view.link('projects', { open: r.project_id });
  const rc = retCounts(retRows), dc = dlCounts(dlRows);
  const dlTone = (r: Retainer) => (r.dl?.pace === 'behind' ? 'warn' : 'ok');
  const dlText = (r: Retainer) => (DELIVERY_TEXT as Record<string, string>)[r.dl?.pace ?? ''] || 'Sin entregables definidos';
  const dlTitle = (r: Retainer) => `${r.client_name} · ${r.name}: ` + (r.dl ? `${r.dl.done} de ${fmt.plural(r.dl.planned, 'entregable', 'entregables')} con el ${pctOr(r.dl.elapsed_pct)} del mes. ${dlText(r)}` : 'sin entregables definidos');
  const retTitle = (r: Retainer) => `${r.client_name} · ${r.name}: ${fmt.fmtHours(r.used)} de ${fmt.fmtHours(r.available)} (${pctOr(r.burn_pct)}) con el ${pctOr(r.elapsed_pct)} del mes`;
  const stale = retLoading ? ' is-stale' : '';
  const errorText = view.retError ? String((view.retError as Error).message || view.retError) : '';
  return (
    <section className="viz-panel home-ret" aria-labelledby="h-ret">
      <div className="viz-head">
        <div><h2 id="h-ret">Proyectos mensuales de <span>{view.monthName}</span></h2>
          <p className="muted small">{(seesAll ? (hoursOn ? 'Consumo de horas contra lo incluido.' : 'Lo entregado en el mes contra lo pactado.') : 'Los proyectos mensuales que tenés a cargo.') + ' La marca es el % del mes transcurrido.'}</p></div>
        {retRows.length > 0 && !hoursOn && (
          <div className="ret-summary small">
            {dc.behind! > 0 && <span><i className="pace-dot pace-warn" /> <span>{dc.behind + ' atrasado' + (dc.behind! > 1 ? 's' : '')}</span></span>}
            {dc.ok! > 0 && <span><i className="pace-dot pace-ok" /> <span>{dc.ok + ' al día'}</span></span>}
            {dc.done! > 0 && <span><i className="pace-dot pace-ok" /> <span>{dc.done + ' completo' + (dc.done! > 1 ? 's' : '')}</span></span>}
            {dc.none! > 0 && <span>{dc.none + ' sin entregables'}</span>}
          </div>
        )}
        {retRows.length > 0 && hoursOn && (
          <div className="ret-summary small">
            {rc.over! > 0 && <span><i className="pace-dot pace-over" /> <span>{rc.over + ' superado' + (rc.over! > 1 ? 's' : '')}</span></span>}
            {rc.warn! > 0 && <span><i className="pace-dot pace-warn" /> <span>{rc.warn + ' en riesgo'}</span></span>}
            {rc.ok! > 0 && <span><i className="pace-dot pace-ok" /> <span>{rc.ok + ' en ritmo'}</span></span>}
          </div>
        )}
      </div>
      {errorText && !canFin && <div className="alert" data-variant="destructive" role="alert"><Icon name="alert" /><section><p><span>{errorText}</span></p></section></div>}
      {retLoading && !retRows.length && <div className="day-skel"><div className="skeleton row" /><div className="skeleton row" /><div className="skeleton row" /><div className="skeleton row" /></div>}
      {!retLoading && !retRows.length && !errorText && (
        <div className="empty-state compact"><div className="ic"><Icon name="repeat" /></div>
          <strong>{seesAll ? 'No hay proyectos mensuales activos en el mes' : 'No tenés proyectos mensuales a cargo en el mes'}</strong>
          <span>{seesAll ? (hoursOn ? 'Creá un proyecto mensual en Proyectos para seguir su consumo de horas acá.' : 'Creá un proyecto mensual en Proyectos para seguir sus entregables acá.')
            : (hoursOn ? 'Cuando te asignen un proyecto mensual, vas a ver acá cómo viene su consumo.' : 'Cuando te asignen un proyecto mensual, vas a ver acá cómo vienen sus entregables.')}</span></div>
      )}
      {retRows.length > 0 && (
        <div className="ret-wrap"><div className={'ret-list' + (hoursOn ? '' : ' ret-dl') + (canFin ? '' : ' no-fee') + stale} role="list">
          <div className="ret-head" aria-hidden="true"><span>Cliente y proyecto</span>{canFin && <span>Fee</span>}<span>{hoursOn ? 'Consumo' : 'Avance'}</span><span>{hoursOn ? 'Horas' : 'Entregables'}</span><span className="ret-pace">Ritmo</span></div>
          {hoursOn ? retRows.map(r => (
            <div role="listitem" key={r.project_id}>
              <a className={'ret-row pace-' + r.pace} href={href(r)} title={retTitle(r)} aria-label={retTitle(r) + '. ' + paceText(r)}>
                <span className="ret-name"><b>{r.client_name}</b><span className="muted">{r.name}</span></span>
                {canFin && <span className="ret-fee money"><span className="cur">{curLabel(r)}</span><span>{fmt.num(r.fee_cents / 100, 0)}</span></span>}
                <span className="ret-burn"><span className={'burn pace-' + r.pace}>
                  <span style={{ width: burnWidth(r) + '%', ...((r.burn_pct ?? 0) > 100 ? { ['--inc' as string]: (10000 / r.burn_pct!).toFixed(1) + '%' } : {}) }} />
                  <i style={{ left: markLeft(r) + '%' }} /></span></span>
                <span className="ret-hours money small"><span>{fmt.fmtHours(r.used)}</span><span className="muted">{'/ ' + fmt.fmtHours(r.available)}</span>
                  {!!r.rollover_in && <span className="muted xs ret-roll">{'+' + fmt.fmtHours(r.rollover_in) + ' del mes anterior'}</span>}</span>
                <span className="ret-pace small"><i className="pace-dot" /><span className="pace-text">{pctOr(r.burn_pct)}</span><span className="muted xs">{paceText(r)}</span></span>
              </a>
            </div>
          )) : dlRows.map(r => (
            <div role="listitem" key={r.project_id}>
              <a className={'ret-row pace-' + dlTone(r)} href={href(r)} title={dlTitle(r)} aria-label={dlTitle(r)}>
                <span className="ret-name"><b>{r.client_name}</b><span className="muted">{r.name}</span></span>
                {canFin && <span className="ret-fee money"><span className="cur">{curLabel(r)}</span><span>{fmt.num(r.fee_cents / 100, 0)}</span></span>}
                <span className="ret-burn"><span className={'burn pace-' + dlTone(r)}><span style={{ width: Math.min(100, r.dl?.pct || 0) + '%' }} />
                  {r.dl?.elapsed_pct != null && r.dl.elapsed_pct < 100 && <i style={{ left: (r.dl.elapsed_pct || 0) + '%' }} />}</span></span>
                <span className="ret-hours money small">{r.dl ? <span><span>{fmt.num(r.dl.done, 0)}</span><span className="muted">{' de ' + fmt.num(r.dl.planned, 0)}</span></span> : <span className="muted">—</span>}</span>
                <span className="ret-pace small">{r.dl && <><i className="pace-dot" /><span className="pace-text">{pctOr(r.dl.pct)}</span></>}<span className="muted xs">{dlText(r)}</span></span>
              </a>
            </div>
          ))}
        </div></div>
      )}
    </section>
  );
}
