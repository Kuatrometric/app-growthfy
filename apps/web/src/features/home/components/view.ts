// Lo que pinta Inicio, armado una vez: permisos, mes elegido, las lecturas de cada bloque y los textos que dependen de ellas.
// Las mismas reglas que homePage() de apps/app/features/home/home.js (packages/client/src/home/model.js).
import * as A from '@growthfy/core/agency.js';
import {
  critSplit, expectedByToday, fmtMonth, groupMyTasks, homeAlertGroups, kpiHints, mrrDelta, setupSteps, teamRows, weekStats, withDeliveries,
} from '@growthfy/client/home/model.js';
import { useAlerts } from '../../../lib/alerts.ts';
import { errorText, missingFeature } from '../../../lib/errors.ts';
import { cfg } from '../../../lib/env.ts';
import { useFormat } from '../../../lib/format.ts';
import { canOpenScreen, screenLink } from '../../../lib/screens.ts';
import { useCurrentSession } from '../../../lib/session-context.ts';
import { useCollections, useDeliverables, useMetrics, useMyDay, useRetainers, useSetup } from '../api/get-home.ts';
import type { DayTask, Retainer } from '../types.ts';

export type HomeView = ReturnType<typeof useHomeView>;
type Groups = { overdue: DayTask[]; today: DayTask[]; week: DayTask[] };

export function useHomeView(month: string) {
  const session = useCurrentSession();
  const { fmt, locale } = useFormat();
  const today = session.today as string;
  const has = session.has;
  const hoursOn = session.hoursOn !== false;
  const canFin = has('finanzas:view'), canRet = has('proyectos:view'), canColl = has('facturacion:view');
  const seesAll = has('proyectos:manage') || canFin;
  const canOpen = (id: string) => canOpenScreen(session, id);
  const link = (id: string, opts?: Parameters<typeof screenLink>[2]) => screenLink(id, session.me.id, opts);
  const currentMonth = A.periodOf(today) as string;
  const m = month || currentMonth;
  const grace = Number((session.settings as { alert_config?: Record<string, unknown> } | null)?.alert_config?.invoice_overdue_grace_days) || 0;

  const metrics = useMetrics(m, canFin);
  const retainers = useRetainers(session, m, seesAll, canRet && !canFin);
  const deliverables = useDeliverables(m, canRet && !hoursOn);
  const day = useMyDay(session.me.id, today);
  const coll = useCollections(today, grace, canColl);
  const setup = useSetup(session);
  const alerts = useAlerts(session.tenant.id, session.me.id);

  // Se arma en cada render: son cuentas chicas, y así los estados de carga y error de cada consulta nunca quedan viejos.
  {
    const d = metrics.data ?? null;
    const cur = d?.currency || cfg.REPORT_CURRENCY || 'USD';
    const fm = (period: string, opts: Intl.DateTimeFormatOptions) => fmtMonth(period, opts, locale) as string;
    const inProgress = !!d?.in_progress;
    const isCurrentMonth = m === currentMonth;
    const monthName = fm(m, { month: 'long' });

    // proyectos mensuales: con finanzas vienen en las métricas (filtrados a los propios si no ve todos)
    const retRows: Retainer[] = canFin ? (d?.retainers ?? []).filter(r => seesAll || A.isProjectOwner(r, session.me.id)) : retainers.data ?? [];
    const retLoading = canFin ? metrics.isFetching : retainers.isFetching;
    const retError = canFin ? metrics.error : retainers.error;
    const dl = deliverables.data;
    const dlRows = withDeliveries(retRows, m, dl?.deliverables ?? [], dl?.logs ?? [], { today }) as Retainer[];

    // mi día
    const dd = day.data;
    const groups: Groups = dd ? groupMyTasks(dd.tasks, today) : { overdue: [], today: [], week: [] };
    const dayTasks = [...groups.overdue.map(t => ({ ...t, when: 'overdue' })), ...groups.today.map(t => ({ ...t, when: 'today' })), ...groups.week.map(t => ({ ...t, when: 'week' }))];
    const logged = dd ? A.sum(dd.entries, (e: { minutes: number }) => e.minutes) as number : 0;
    const capacity = dd?.capacity ?? 0, expected = dd ? expectedByToday(capacity, today) as number : 0;
    const week = weekStats({ logged, capacity, expected });
    const gap = expected - logged;
    const weekHint = !capacity ? 'No tenés una capacidad semanal cargada'
      : gap > 30 && expected >= capacity ? 'Te faltan ' + fmt.hoursText(gap) + ' para completar la semana'
      : gap > 30 ? 'A esta altura de la semana tocaría tener ' + fmt.hoursText(expected) + ': te faltan ' + fmt.hoursText(gap) : 'Vas al día con la carga de horas';

    // alertas (las mismas de la campana; sin las facturas vencidas si ya las lista Cobranzas)
    const collShown = canColl && (coll.data?.rows.length ?? 0) > 0;
    const alertGroups = homeAlertGroups(alerts.groups, collShown) as typeof alerts.groups;
    const split = critSplit(alerts.critical, alertGroups, collShown) as { shown: number; inColl: number };
    const hidden = alerts.groups.length - alertGroups.length;
    const alertsNote = split.inColl ? fmt.plural(split.inColl, 'crítica más', 'críticas más') + ' en Cobranzas vencidas' : hidden ? 'Las facturas vencidas, en Cobranzas vencidas' : '';

    // primeros pasos
    const st = setup.data;
    const sample = !st?.sample ? false : st.sample.count ? 'loaded' : 'available';
    const guide = st?.counts ? setupSteps(st.counts, has, { sample, hasImport: true, hours: hoursOn, canOpen }) as {
      steps: { key: string; module: string; method: string; icon: string; title: string; hint: string; cta: string; done: boolean; optional?: boolean }[];
      done: number; total: number; pct: number; complete: boolean; next: string;
    } : null;

    let todayLabel = fmt.fmtLong(today);
    try { const s = new Intl.DateTimeFormat(locale, { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(A.dayNum(today) * 864e5); todayLabel = s[0]!.toUpperCase() + s.slice(1); } catch { /* fmtLong */ }
    let hour = 12; try { hour = Number(new Intl.DateTimeFormat('en-GB', { hour: 'numeric', hourCycle: 'h23', timeZone: cfg.TIMEZONE }).format(new Date())); } catch { /* mediodía */ }
    const first = (session.me.name || '').split(/\s+/)[0] || '';
    const greeting = (hour < 6 ? 'Buenas noches' : hour < 13 ? 'Buen día' : hour < 20 ? 'Buenas tardes' : 'Buenas noches') + (first ? ', ' + first : '');
    const total = A.dayNum(A.periodEnd(d?.month || m)) - A.dayNum(d?.month || m) + 1;
    const daysText = 'día ' + Math.min(total, Math.max(0, A.dayNum(today) - A.dayNum(d?.month || m) + 1)) + ' de ' + total;
    const showMonth = canFin || canRet;

    const monthOptions = Array.from({ length: 12 }, (_, i) => {
      const p = A.addMonths(currentMonth, -i) as string, l = fm(p, { month: 'long', year: 'numeric' });
      return { value: p, label: (i === 0 ? 'Este mes · ' : '') + l[0]!.toUpperCase() + l.slice(1) };
    });
    const utilTarget = isCurrentMonth && canOpen('time') && has('horas:view_all') ? 'time' : canOpen('team') ? 'team' : canOpen('time') ? 'time' : null;
    const utilHref = utilTarget === 'time' && has('horas:view_all') ? link('time', { act: 'openTeam', args: { range: 'last30' } }) : utilTarget ? link(utilTarget) : '';

    return {
      session, fmt, today, hoursOn, canFin, canRet, canColl, seesAll, canOpen, link, hints: kpiHints(hoursOn) as Record<string, string>,
      month: m, currentMonth, isCurrentMonth, monthName, monthOptions, showMonth, greeting,
      headSub: todayLabel + (showMonth && inProgress ? ' · ' + daysText : ''),
      prevMonthShort: fm(A.addMonths(m, -1), { month: 'short' }), fm,
      metrics, metricsError: metrics.error ? missingFeature(metrics.error, 'agency_metrics') || errorText(metrics.error) : '', d, cur, inProgress, mrrDelta: mrrDelta(d) as { diff: number; pct: number | null } | null,
      asOfLabel: !d?.as_of || d.as_of >= today ? 'hoy' : 'a fin de ' + fm(d.month, { month: 'long' }),
      windowLabel: isCurrentMonth ? 'Últimos 30 días' : 'Todo ' + monthName, windowShort: isCurrentMonth ? '30 días' : monthName,
      teamRows: teamRows(d?.team ?? []) as (NonNullable<typeof d>['team'][number] & { bw: number; nw: number; cap: number })[],
      utilTarget, utilHref,
      retRows, retLoading, retError, dlRows,
      day, groups, dayTasks, logged, capacity, week, weekHint, canLog: has('horas:own') && canOpen('time'),
      coll, collShown, alerts, alertGroups, topGroups: alertGroups.slice(0, 5), crit: split, alertsNote,
      setup, sample: st?.sample ?? null, guide, showGuide: !!guide && guide.total > 0 && !guide.complete && !st?.hidden,
    };
  }
}
