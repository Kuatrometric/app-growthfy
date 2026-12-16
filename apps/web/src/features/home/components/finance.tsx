// Finanzas del mes en Inicio (finanzas:view): los KPIs y los gráficos de MRR, margen por cliente y utilización del equipo.
// El mismo marcado que apps/app/features/home/home.html (clases de packages/ui/src/home.css); los gráficos son los de charts.js.
import { useCallback, useMemo, type ReactNode } from 'react';
import { MARGIN_CLIP } from '@growthfy/client/home/model.js';
import { UTIL_LEGEND, missingRateText, utilPace } from '@growthfy/core/agency.js';
import { figParts } from '@growthfy/core/format.js';
import { esc } from '@growthfy/core/text.js';
import { hatchLastColumn } from '@growthfy/ui/charts.js';
import { Chart } from '../../../components/chart.tsx';
import { Icon } from '../../../components/icon.tsx';
import { cfg } from '../../../lib/env.ts';
import type { ClientMargin } from '../types.ts';
import type { HomeView } from './view.ts';

const C = { mrr: 'var(--viz-c1)', pos: 'var(--viz-pos)', neg: 'var(--viz-neg)' };

/** Cifra de KPI en tres partes (moneda, número, unidad). */
function Fig({ text }: { text: string }) {
  const [cur, value, unit] = figParts(text) as string[];
  return <><span className="cur">{cur}</span><span>{value}</span><span className="unit">{unit}</span></>;
}

function Kpi({ name, hint, hintId, help, go, goLabel, children, foot, valueClass = '', asOf }: {
  name: string; hint: string; hintId: string; help: string; go?: string; goLabel?: string; children: ReactNode; foot: ReactNode; valueClass?: string; asOf?: string;
}) {
  return (
    <div className="kpi" role="listitem">
      {go && <a className="kpi-go" href={go} aria-label={goLabel} />}
      <span className="kpi-label"><span className="kpi-name">{name}</span>{asOf && <span className="muted kpi-asof">{asOf}</span>}
        <span className="kpi-help" tabIndex={0} role="button" aria-label={help} aria-describedby={hintId}>?</span>
        <span className="kpi-tip" role="tooltip" id={hintId}>{hint}</span></span>
      <span className={'kpi-value ' + valueClass}>{children}</span>
      <span className="kpi-foot">{foot}</span>
    </div>
  );
}

export function Finance({ view }: { view: HomeView }) {
  const { fmt, d, cur, inProgress, hoursOn, hints, canOpen, link, metrics } = view;
  const money = (c: number | null | undefined) => (c == null ? '—' : fmt.fmtCentsShort(c, cur) as string);
  const signed = (c: number | null | undefined) => (c == null ? '' : (c > 0 ? '+' : c < 0 ? '−' : '') + fmt.fmtCentsShort(Math.abs(c), cur));
  const pctOr = (x: number | null | undefined, max = 0) => (x == null ? '—' : fmt.pctText(x, max) as string);
  const cm = (c: ClientMargin) => ({
    pct: inProgress ? (c.margin_to_date_pct ?? c.margin_pct) : c.margin_pct,
    cents: inProgress ? (c.margin_to_date_cents ?? c.margin_cents) : c.margin_cents,
    revenue: inProgress ? (c.revenue_to_date_cents ?? c.revenue_cents) : c.revenue_cents,
  });

  const marginRows = useMemo(() => (d?.clients ?? []).filter(c => cm(c).pct != null).sort((a, b) => (cm(b).pct ?? 0) - (cm(a).pct ?? 0)), [d, inProgress]);
  const mrrSpec = useMemo(() => {
    const s = d?.mrr_series ?? [];
    const compact = (x: number) => { try { return new Intl.NumberFormat(cfg.LOCALE || 'es-AR', { style: 'currency', currency: cur, notation: 'compact', maximumFractionDigits: 1 }).format(x / 100); } catch { return fmt.fmtCentsShort(x, cur); } };
    return {
      title: 'MRR de los últimos 12 meses', height: 160, labelWidth: 40,
      cats: s.map((x, i) => view.fm(x.period, { month: 'short' }) + (i === 0 || x.period.endsWith('-01-01') ? ' ' + x.period.slice(2, 4) : '')),
      series: [{ name: 'MRR', color: C.mrr, values: s.map(x => x.mrr_cents) }], y: { fmt: compact },
      tip: (i: number) => {
        const x = s[i]!, prev = s[i - 1], diff = prev ? x.mrr_cents - prev.mrr_cents : null;
        return `<strong>${esc(view.fm(x.period, { month: 'long', year: 'numeric' }) + (i === s.length - 1 && inProgress ? ' · en curso' : ''))}</strong><div><i style="background:${C.mrr}"></i>MRR <b>${esc(fmt.fmtCentsShort(x.mrr_cents, cur))}</b></div>`
          + (diff == null ? '' : `<div class="muted">${diff ? esc((diff > 0 ? '+' : '−') + fmt.fmtCentsShort(Math.abs(diff), cur) + ' vs. el mes anterior') : 'Sin cambios vs. el mes anterior'}</div>`);
      },
    };
  }, [d, cur, inProgress]);
  const hatch = useCallback((el: HTMLElement) => { if (inProgress) hatchLastColumn(el, 'home-hatch'); }, [inProgress]);
  const marginSpec = useMemo(() => ({
    title: 'Margen por cliente', pos: C.pos, neg: C.neg, fmt: (x: number) => fmt.pctText(x, 0), rowH: 28, clip: MARGIN_CLIP,
    rows: marginRows.map(c => ({ label: c.name, value: cm(c).pct, c })),
    tip: (r: { c: ClientMargin }) => {
      const c = r.c, td = inProgress ? ' a la fecha' : '';
      return `<strong>${esc(c.name)}</strong><div>Ingreso${td} <b>${esc(fmt.fmtCentsShort(cm(c).revenue, cur))}</b></div><div>Costo <b>${esc(fmt.fmtCentsShort(c.cost_cents, cur))}</b></div>
        <div class="sep">Margen${td} <b>${esc(signed(cm(c).cents))}</b></div><div class="muted">${hoursOn ? esc(fmt.hoursText(c.minutes)) + ' cargadas · ' : ''}margen ${esc(fmt.pctText(cm(c).pct, 1))}</div>`;
    },
  }), [marginRows, inProgress, cur, hoursOn]);

  if (!d) {
    return (
      <div className="home-block">
        {metrics.error && <MetricsError view={view} />}
        {metrics.isPending && <>
          <div className="home-kpis" aria-busy="true" aria-label="Cargando métricas">
            {[1, 2, 3, 4, 5, 6].map(i => <div className="kpi" key={i}><div className="skeleton line short" /><div className="skeleton h-kpi" /><div className="skeleton line" /></div>)}
          </div>
          <div className="home-charts"><div className="skeleton panel" /><div className="skeleton panel" /></div>
        </>}
      </div>
    );
  }

  const delta = view.mrrDelta;
  const deltaText = !delta ? '' : !delta.diff ? 'Igual que en ' + view.prevMonthShort : (delta.pct == null ? signed(delta.diff) : fmt.pctText(Math.abs(delta.pct), 1)) + ' vs. ' + view.prevMonthShort;
  const marginValue = inProgress ? d.margin_to_date_cents : d.margin_cents;
  const marginPct = inProgress ? d.margin_to_date_pct : d.margin_pct;
  const lossClients = d.clients.filter(c => cm(c).cents < 0).length;
  const stale = metrics.isFetching ? ' is-stale' : '';
  const clipped = marginRows.some(c => { const x = cm(c).pct ?? 0; return x < MARGIN_CLIP[0]! || x > MARGIN_CLIP[1]!; });
  const noRevenue = d.clients.filter(c => cm(c).pct == null);
  const marginText = marginValue < 0 ? signed(marginValue) : money(marginValue);

  return (
    <div className="home-block">
      {metrics.error && <MetricsError view={view} />}
      {d.missing_fx && (
        <div className="alert" data-variant="warning" role="status"><Icon name="alert" />
          <section><p>{missingRateText(d.missing_rates)}</p>
            {canOpen('agency') && <a className="link-btn" href={link('agency', { params: { tab: 'money' } })}>Cargalo en Configuración › Monedas y cambio</a>}</section>
        </div>
      )}

      <div className={'home-kpis' + stale + (hoursOn ? '' : ' no-hours')} role="list" aria-label="Métricas del mes">
        <Kpi name="MRR" hint={hints.mrr!} hintId="hint-mrr" help="Qué es el MRR" valueClass="money"
          go={canOpen('projects') ? link('projects') : undefined} goLabel="MRR: ver los proyectos mensuales en Proyectos"
          foot={<><span className={delta && delta.diff > 0 ? 'pos' : delta && delta.diff < 0 ? 'neg' : ''}>
            {!!delta?.diff && <Icon name={delta.diff > 0 ? 'trending-up' : 'trending-down'} className="i kpi-mark kpi-trend" />}<span>{deltaText}</span></span>
            <span className="muted kpi-foot-sec">{' · ' + fmt.plural(d.active_retainers, 'proyecto mensual', 'proyectos mensuales')}</span></>}>
          <Fig text={money(d.mrr_cents)} /></Kpi>
        <Kpi name="Ingresos del mes" hint={hints.revenue!} hintId="hint-rev" help="Qué son los ingresos del mes" valueClass="money"
          foot={<span><span className="kpi-foot-sec">{hoursOn ? 'Costo de entrega ' : 'Gastos '}</span><span className="kpi-foot-m">{hoursOn ? 'Costo ' : 'Gastos '}</span><span className="nowrap">{money(d.cost_cents)}</span></span>}>
          <Fig text={money(d.revenue_cents)} /></Kpi>
        <Kpi name={inProgress ? 'Margen a la fecha' : 'Margen del mes'} hint={hints.margin!} hintId="hint-margin" help="Cómo se calcula el margen" valueClass={'money' + (marginValue < 0 ? ' neg' : '')}
          foot={<><span className={lossClients > 0 ? 'kpi-foot-sec' : ''}>{marginPct == null ? 'Sin ingresos este mes' : fmt.pctText(marginPct, 1) + ' del ingreso hoy'}</span>
            {lossClients > 0 && <span className="neg kpi-foot-line"><span><Icon name="alert" className="i kpi-mark kpi-warn" /><span>{fmt.plural(lossClients, 'cliente con pérdida', 'clientes con pérdida')}</span></span></span>}</>}>
          <Fig text={marginText} /></Kpi>
        <Kpi name="Por cobrar" asOf={view.asOfLabel} hint={hints.receivable!} hintId="hint-recv" help="Qué es por cobrar y vencido" valueClass="money"
          go={canOpen('invoices') ? link('invoices') : undefined} goLabel="Por cobrar: ver las facturas"
          foot={<><span className={d.overdue_cents > 0 ? 'danger' : ''}>{d.overdue_cents > 0 && <Icon name="alert" className="i kpi-mark kpi-warn" />}<span>{d.overdue_cents > 0 ? 'Vencido ' + money(d.overdue_cents) : 'Nada vencido'}</span></span>
            <span className="muted kpi-foot-sec">{' · cobrado ' + money(d.collected_cents)}</span></>}>
          <Fig text={money(d.receivable_cents)} /></Kpi>
        {hoursOn && (
          <Kpi name="Utilización facturable" hint={hints.utilization!} hintId="hint-util" help="Qué es la utilización"
            go={view.utilHref || undefined} goLabel={'Utilización: ver ' + (view.utilTarget === 'time' ? 'Horas › Equipo' : 'el equipo')}
            foot={<><span>{d.utilization_pct == null ? view.windowLabel : fmt.pctText(d.utilization_pct, 0) + ' cargado'}</span>
              {d.utilization_pct != null && <><span className="kpi-foot-sec">{' · ' + view.windowLabel.toLowerCase()}</span><span className="kpi-foot-m">{' · ' + view.windowShort}</span></>}</>}>
            <Fig text={pctOr(d.billable_pct)} /></Kpi>
        )}
        <Kpi name="Churn del mes" hint={hints.churn!} hintId="hint-churn" help="Qué es el churn" valueClass={(d.churn_pct ?? 0) > 0 ? 'neg' : ''}
          go={canOpen('clients') ? link('clients') : undefined} goLabel="Churn: ver los clientes"
          foot={<><span>{fmt.plural(d.active_clients, 'cliente activo', 'clientes activos')}</span><span className="kpi-foot-sec">{' · ' + (view.isCurrentMonth ? 'hoy' : 'estado actual')}</span></>}>
          <Fig text={pctOr(d.churn_pct, 1)} /></Kpi>
      </div>

      <div className={'home-charts' + stale}>
        <figure className="viz-panel home-wide">
          <div className="viz-head"><div><h2>MRR de los últimos 12 meses</h2><p className="muted small">{'Fees de proyectos mensuales activos, en ' + cur + '.'}</p></div>
            {inProgress && <div className="viz-legend home-legend" aria-hidden="true"><span><i className="hatch" />Mes en curso</span></div>}</div>
          <Chart kind="columns" spec={mrrSpec} className="viz-box home-mrr" after={hatch} />
        </figure>
        <figure className={'viz-panel' + (hoursOn ? '' : ' home-wide')}>
          <div className="viz-head"><div><h2>Margen por cliente</h2>
            <p className="muted small">{inProgress ? 'A la fecha, con el ingreso fijo prorrateado.' : (hoursOn ? 'Ingreso − costo de entrega, de ' : 'Ingreso − gastos, de ') + view.monthName + '.'}</p></div></div>
          {marginRows.length > 0 ? <Chart kind="hbars" spec={marginSpec} /> : (
            <div className="empty-state compact bare"><div className="ic"><Icon name="chart" /></div><strong>Sin ingresos en el mes</strong>
              <span>Cuando haya proyectos con ingreso en el mes, acá ves qué cliente deja más margen.</span></div>
          )}
          {clipped && <p className="muted xs viz-note">Escala recortada entre −100 % y 100 %: las barras con corte siguen más allá y muestran su valor real.</p>}
          {noRevenue.length > 0 && <p className="muted xs viz-note">{'Sin ingreso en el mes (solo costo): ' + noRevenue.map(c => c.name + ' ' + signed(cm(c).cents)).join(', ')}</p>}
        </figure>
        {hoursOn && (
          <figure className="viz-panel">
            <div className="viz-head"><div><h2>Utilización del equipo</h2><p className="muted small"><span>{view.windowLabel + ' · horas ÷ capacidad.'}</span>
              {view.isCurrentMonth && view.utilTarget === 'time' && view.session.has('horas:view_all') && <> <a className="link-btn link-u" href={view.utilHref}>Detalle en Horas › Equipo</a></>}</p></div>
              <div className="viz-legend home-legend" aria-hidden="true"><span><i style={{ background: 'var(--viz-c1)' }} />Facturable</span><span><i className="nb" />No facturable</span></div></div>
            {!view.teamRows.length ? (
              <div className="empty-state compact bare"><div className="ic"><Icon name="users" /></div><strong>Sin capacidad cargada</strong><span>Cargá la capacidad semanal de cada persona en Equipo.</span></div>
            ) : <>
              <ul className="util-list">
                {view.teamRows.map(r => {
                  const label = r.name + ': ' + fmt.pctText(r.utilization_pct, 0) + ' de la capacidad, ' + fmt.pctText(r.billable_pct, 0) + ' facturable';
                  const inner = <>
                    <span className="util-name">{r.name}</span>
                    <span className="util-bar" aria-hidden="true"><span className="b" style={{ width: r.bw + '%' }} /><span className="n" style={{ width: r.nw + '%' }} /><i style={{ left: r.cap + '%' }} /></span>
                    <span className="util-val"><i className={'pace-dot ' + utilPace(r.utilization_pct)} aria-hidden="true" /> <b>{fmt.pctText(r.utilization_pct, 0)}</b> <span className="muted">{fmt.hoursText(r.logged, 0)}</span></span>
                  </>;
                  return <li key={r.member_id}>{canOpen('team')
                    ? <a className="util-row" href={link('team', { params: { person: r.member_id } })} aria-label={label}>{inner}</a>
                    : <button type="button" className="util-row" disabled aria-label={label}>{inner}</button>}</li>;
                })}
              </ul>
              <p className="muted xs viz-note">{UTIL_LEGEND}</p>
            </>}
          </figure>
        )}
      </div>
    </div>
  );
}

function MetricsError({ view }: { view: HomeView }) {
  return (
    <div className="alert" data-variant="destructive" role="alert"><Icon name="alert" />
      <section><p><strong>No se pudieron cargar las métricas.</strong> <span>{view.metricsError}</span></p>
        <button type="button" className="btn" data-variant="outline" data-size="xs" onClick={() => void view.metrics.refetch()}>Reintentar</button></section>
    </div>
  );
}
