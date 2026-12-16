// «Ingresos y MRR»: KPIs del período, MRR y sus movimientos, ingresos/costo/margen, margen % y la tabla mes a mes (con CSV).
// El mes en curso va rayado en los gráficos y «a la fecha» en las cifras (el fee fijo prorrateado).
import { useCallback, useMemo } from 'react';
import * as A from '@growthfy/core/agency.js';
import { C, csvMoney, csvNum } from '@growthfy/client/reports/model.js';
import { hatchMonths } from '@growthfy/ui/charts.js';
import { Chart } from '../../../components/chart.tsx';
import { Icon } from '../../../components/icon.tsx';
import { cfg } from '../../../lib/env.ts';
import type { ReportMonth } from '../types.ts';
import { CsvButton, Fig, RpKpi, download, esc, tipRow } from './parts.tsx';
import type { ReportsView } from './view.ts';

const col = C as Record<string, string>;
const net = (x: ReportMonth) => x.mrr_new_cents + x.mrr_expansion_cents - x.mrr_contraction_cents - x.mrr_churned_cents;
const rev = (x: ReportMonth) => (x.in_progress ? x.revenue_to_date_cents : x.revenue_cents);
const mar = (x: ReportMonth) => (x.in_progress ? x.margin_to_date_cents : x.margin_cents);

/** Totales del período (el mes en curso, a la fecha). */
export function revenueTotals(ms: ReportMonth[]) {
  if (!ms.length) return null;
  const t = (k: keyof ReportMonth) => A.sum(ms, (x: ReportMonth) => x[k] as number) as number;
  const revenue = A.sum(ms, rev) as number, margin = A.sum(ms, mar) as number, first = ms[0]!, last = ms[ms.length - 1]!;
  return {
    revenue, cost: t('cost_cents'), margin, margin_pct: revenue ? (margin / revenue) * 100 : null, live: ms.some(x => x.in_progress),
    mrr_end: last.mrr_cents, mrr_start: first.mrr_cents - net(first),
    new: t('mrr_new_cents'), exp: t('mrr_expansion_cents'), con: t('mrr_contraction_cents'), churn: t('mrr_churned_cents'),
    net: t('mrr_new_cents') + t('mrr_expansion_cents') - t('mrr_contraction_cents') - t('mrr_churned_cents'),
  };
}

function LiveNote({ title, text }: { title: string; text: string }) {
  return <p className="rp-live-note" title={title}><i aria-hidden="true" /><span>{text}</span></p>;
}

export function RevenueTab({ view }: { view: ReportsView }) {
  const { months: s, cur, money, signed, signed0, sign, pctOr, mLong, mName, mMonthCap, mMed, liveMonth, hoursOn, fmt } = view;
  const totals = revenueTotals(s)!;
  const prev = s.length ? A.addMonths(s[0]!.period, -1) as string : null;
  const catsLive = view.cats(s).map((c, i) => (s[i]!.in_progress ? c + '*' : c));
  const live = s.map((x, i) => (x.in_progress ? i : -1)).filter(i => i >= 0);
  const hatch = useCallback((el: HTMLElement) => hatchMonths(el, live, s.length), [live.join(','), s.length]);   // eslint-disable-line react-hooks/exhaustive-deps
  const hasArsFx = cur !== (cfg.CURRENCY || 'ARS') && s.some(m => m.mrr_contraction_cents > 0);
  const closed = s.filter(x => x.margin_pct != null && !x.in_progress);

  const specs = useMemo(() => ({
    mrr: {
      title: 'MRR por mes', height: 240, labelWidth: 40, legend: false, cats: catsLive,
      series: [{ name: 'MRR', color: col.mrr, values: s.map(x => x.mrr_cents) }], y: { fmt: (v: number) => view.compact(v, cur) },
      tip: (i: number) => { const x = s[i]!; return `<strong>${esc(mLong(x.period))}${x.in_progress ? ' · en curso' : ''}</strong>${tipRow(col.mrr!, 'MRR', money(x.mrr_cents))}`; },
    },
    movements: {
      title: 'Movimientos de MRR por mes', height: 240, labelWidth: 30, cats: catsLive, fmt: (v: number) => view.compact(v),
      pos: [{ name: 'Nuevo', color: col.new, values: s.map(x => x.mrr_new_cents) }, { name: 'Expansión', color: col.exp, values: s.map(x => x.mrr_expansion_cents) }],
      neg: [{ name: 'Contracción', color: col.con, values: s.map(x => x.mrr_contraction_cents) }, { name: 'Churned', color: col.churn, values: s.map(x => x.mrr_churned_cents) }],
      line: { name: 'Neto', color: col.margin, values: s.map(net) },
      tip: (i: number) => {
        const x = s[i]!;
        return `<strong>${esc(mLong(x.period))}</strong>${tipRow(col.new!, 'Nuevo', signed(x.mrr_new_cents))}${tipRow(col.exp!, 'Expansión', signed(x.mrr_expansion_cents))}`
          + `${tipRow(col.con!, 'Contracción', signed(-x.mrr_contraction_cents))}${tipRow(col.churn!, 'Churned', signed(-x.mrr_churned_cents))}<div class="sep">Neto <b>${esc(signed(net(x)))}</b></div>`;
      },
    },
    revenue: {
      title: 'Ingresos y costo por mes', height: 240, labelWidth: 40, cats: catsLive, y: { fmt: (v: number) => view.compact(v, cur) },
      series: [{ name: 'Ingresos', color: col.rev, values: s.map(rev) }, { name: 'Costo', color: col.cost, values: s.map(x => x.cost_cents) }],
      line: { name: 'Margen', color: col.margin, values: s.map(mar) },
      tip: (i: number) => {
        const x = s[i]!, lv = x.in_progress;
        return `<strong>${esc(mLong(x.period))}${lv ? ' · en curso, a la fecha' : ''}</strong>${tipRow(col.rev!, lv ? 'Ingresos a la fecha' : 'Ingresos', money(rev(x)))}${tipRow(col.cost!, 'Costo', money(x.cost_cents))}`
          + `<div class="sep">Margen${lv ? ' a la fecha' : ''} <b>${esc(signed(mar(x)))}</b></div><div class="muted">Margen ${esc(pctOr(lv ? x.margin_to_date_pct : x.margin_pct))}${lv ? ' a la fecha' : ''}</div>`
          + (lv ? `<div class="muted">Mes completo: ingresos ${esc(money(x.revenue_cents))}</div>` : '');
      },
    },
    pct: {
      title: 'Margen % por mes (meses cerrados)', height: 240, labelWidth: 40, legend: false, cats: view.cats(closed), series: [], y: { fmt: (v: number) => fmt.num(v, 0) + ' %' },
      line: { name: 'Margen %', color: col.pct, values: closed.map(x => x.margin_pct) },
      tip: (i: number) => { const x = closed[i]!; return `<strong>${esc(mLong(x.period))}</strong>${tipRow(col.pct!, 'Margen', pctOr(x.margin_pct))}`; },
    },
  }), [view.d, cur]);   // eslint-disable-line react-hooks/exhaustive-deps

  const csv = () => {
    const c = cur;
    download(view, 'reporte_ingresos', ['Mes', `MRR (${c})`, 'MRR nuevo', 'Expansión', 'Contracción', 'Churned', `Ingresos (${c})`, 'Costo', 'Margen', 'Margen %', 'En curso (a la fecha)'],
      s.map(m => [m.period.slice(0, 7), csvMoney(m.mrr_cents), csvMoney(m.mrr_new_cents), csvMoney(m.mrr_expansion_cents), csvMoney(-m.mrr_contraction_cents), csvMoney(-m.mrr_churned_cents),
        csvMoney(rev(m)), csvMoney(m.cost_cents), csvMoney(mar(m)), csvNum(m.in_progress ? m.margin_to_date_pct : m.margin_pct), m.in_progress ? 'sí' : '']));
  };
  const liveTitle = liveMonth && totals.live ? mName(liveMonth.period) + ' está en curso: cuenta hasta hoy' : undefined;
  const mov = (label: string, v: number, cls = '') => <td className={'num money rp-mov ' + cls} data-label={label}>{v ? <span>{signed(v)}</span> : <span className="nil">—</span>}</td>;

  return (
    <div className={'stack-lg' + (view.rep.isFetching ? ' is-stale' : '')}>
      <div className="rp-kpis">
        <RpKpi label="MRR al cierre" value={<span className="rp-kpi-value money"><Fig view={view} text={money(totals.mrr_end)} /></span>}
          foot={<span className="rp-kpi-foot" title={'Contra ' + money(totals.mrr_start) + ', el cierre del mes anterior al período'}>{'desde ' + money(totals.mrr_start) + (prev ? ' en\u00a0' + view.mMonth(prev) : '')}</span>} />
        <RpKpi label="Ingresos del período" value={<span className="rp-kpi-value money"><Fig view={view} text={money(totals.revenue)} /></span>}
          foot={<span className="rp-kpi-foot" title={liveTitle}>{'Costo ' + money(totals.cost) + (totals.live ? ' · a la fecha' : '')}</span>} />
        <RpKpi label="Margen del período" value={<span className={'rp-kpi-value money' + (totals.margin < 0 ? ' neg' : '')}><span>{totals.margin < 0 ? sign(totals.margin) : ''}</span><Fig view={view} text={money(Math.abs(totals.margin))} /></span>}
          foot={<span className="rp-kpi-foot" title={liveTitle}>{totals.margin_pct == null ? 'Sin ingresos en el período' : fmt.pctText(totals.margin_pct, 1) + ' del ingreso' + (totals.live ? ' · a la fecha' : '')}</span>} />
        <RpKpi label={<span title="Movimiento neto del MRR en el período: nuevo + expansión − contracción − churn">Variación del MRR</span>}
          value={<span className={'rp-kpi-value money' + (totals.net < 0 ? ' neg' : '')}><span>{sign(totals.net)}</span><Fig view={view} text={money(Math.abs(totals.net))} /></span>}
          foot={<span className="rp-kpi-foot" title={'Nuevo ' + money(totals.new) + ' · Expansión ' + money(totals.exp) + ' · Contracción ' + money(totals.con) + ' · Churned ' + money(totals.churn)}
            aria-description={'Altas: nuevo ' + money(totals.new) + ' y expansión ' + money(totals.exp) + '. Bajas: contracción ' + money(totals.con) + ' y churned ' + money(totals.churn) + '.'}>
            {'+' + money(totals.new + totals.exp) + ' · −' + money(totals.con + totals.churn)}</span>} />
      </div>

      <div className="rp-grid2">
        <figure className="viz-panel">
          <div className="viz-head"><div><h2>MRR por mes</h2><p className="muted xs">Fees mensuales de los proyectos mensuales que cuentan en cada mes, en {cur}.</p></div></div>
          <Chart kind="columns" spec={specs.mrr} className="viz-box rp-nolegend" after={hatch} />
          {liveMonth && <LiveNote title={mLong(liveMonth.period) + ' está en curso (barra rayada): el MRR es el de hoy y puede cambiar antes del cierre.'} text={'* ' + mMonthCap(liveMonth.period) + ' en curso: MRR a hoy'} />}
        </figure>
        <figure className="viz-panel">
          <div className="viz-head"><div><h2>Movimientos de MRR</h2><p className="muted xs">{view.hints.movements}</p></div></div>
          <Chart kind="stackColumns" spec={specs.movements} after={hatch} />
          {liveMonth && <LiveNote title={mLong(liveMonth.period) + ' está en curso (barras rayadas): los movimientos son los de hoy contra el cierre del mes anterior.'} text={'* ' + mMonthCap(liveMonth.period) + ' en curso: movimientos a hoy'} />}
        </figure>
        {hasArsFx && (
          <div className="alert rp-fx-note" role="note"><Icon name="info" />
            <section><p>Los fees en {cfg.CURRENCY || 'ARS'} se pasan a {cur} con la cotización del cierre de cada mes:
              cuando el dólar sube, su MRR en {cur} baja y aparece como <strong>contracción</strong> aunque el fee en pesos no haya cambiado.</p></section></div>
        )}
      </div>
      <div className="rp-grid2">
        <figure className="viz-panel">
          <div className="viz-head"><div><h2>Ingresos, costo y margen</h2><p className="muted xs">{hoursOn ? 'Ingreso reconocido y costo de entrega (horas × costo + gastos que no se pagan por cuenta del cliente).' : 'Ingreso reconocido y costo de entrega (los gastos que no se pagan por cuenta del cliente).'}</p></div></div>
          <Chart kind="columns" spec={specs.revenue} after={hatch} />
          {liveMonth && <LiveNote title={mLong(liveMonth.period) + ' está en curso (barras rayadas): ingreso y margen son a la fecha, con el fee prorrateado por los días transcurridos.'} text={'* ' + mMonthCap(liveMonth.period) + ' en curso: a la fecha, fee prorrateado'} />}
        </figure>
        <figure className="viz-panel">
          <div className="viz-head"><div><h2>Margen %</h2><p className="muted xs">Margen ÷ ingreso de cada mes cerrado.</p></div></div>
          <Chart kind="columns" spec={specs.pct} className="viz-box rp-nolegend rp-pct" />
          {liveMonth && <LiveNote title={mLong(liveMonth.period) + (hoursOn ? ' no se grafica: faltan horas y gastos por cargar, no es comparable con los meses cerrados.' : ' no se grafica: faltan gastos por cargar, no es comparable con los meses cerrados.')}
            text={'* ' + mMonthCap(liveMonth.period) + ' en curso: ' + pctOr(liveMonth.margin_to_date_pct) + ' a la fecha, sin graficar'} />}
        </figure>
      </div>

      <section className="viz-panel" aria-labelledby="rp-rev-t">
        <div className="viz-head"><h2 id="rp-rev-t">Mes a mes</h2><CsvButton onClick={csv} /></div>
        <div className="list-wrap">
          <table className="tbl static rp-tbl">
            <thead><tr><th scope="col">Mes</th><th scope="col" className="num">MRR</th><th scope="col" className="num">Nuevo</th><th scope="col" className="num">Expansión</th><th scope="col" className="num">Contracción</th>
              <th scope="col" className="num">Churned</th><th scope="col" className="num">Ingresos</th><th scope="col" className="num">Costo</th><th scope="col" className="num">Margen</th><th scope="col" className="num">Margen %</th></tr></thead>
            <tbody>
              {s.map(m => (
                <tr key={m.period} className={m.in_progress ? 'rp-live' : undefined}>
                  <th scope="row" className="rp-main" title={mLong(m.period)}><span>{mMed(m.period)}</span>{m.in_progress && <span className="rp-sub" title="Ingreso y margen a la fecha">en curso</span>}</th>
                  <td className="num money rp-key" data-label="MRR">{money(m.mrr_cents)}</td>
                  {mov('Nuevo', m.mrr_new_cents, m.mrr_new_cents ? 'pos' : '')}
                  {mov('Expansión', m.mrr_expansion_cents, m.mrr_expansion_cents ? 'pos' : '')}
                  {mov('Contracción', -m.mrr_contraction_cents)}
                  {mov('Churned', -m.mrr_churned_cents, m.mrr_churned_cents ? 'neg' : '')}
                  <td className="num money rp-key" data-label="Ingresos"><span>{money(rev(m))}</span>{m.in_progress && <span className="rp-sub">a la fecha</span>}</td>
                  <td className="num money rp-ctx" data-label="Costo">{money(m.cost_cents)}</td>
                  <td className={'num money rp-key' + (mar(m) < 0 ? ' neg' : '')} data-label="Margen"><span>{signed0(mar(m))}</span>{m.in_progress && <span className="rp-sub">a la fecha</span>}</td>
                  <td className="num rp-ctx" data-label="Margen %"><span>{pctOr(m.in_progress ? m.margin_to_date_pct : m.margin_pct)}</span>{m.in_progress && <span className="rp-sub">a la fecha</span>}</td>
                </tr>
              ))}
            </tbody>
            <tfoot><tr className="rp-total">
              <th scope="row" className="rp-main" title="Total del período">Total</th>
              <td className="num money" data-label="MRR al cierre"><span>{money(totals.mrr_end)}</span><span className="rp-sub">al cierre</span></td>
              <td className="num money" data-label="Nuevo">{signed(totals.new)}</td>
              <td className="num money" data-label="Expansión">{signed(totals.exp)}</td>
              <td className="num money" data-label="Contracción">{signed(-totals.con)}</td>
              <td className="num money" data-label="Churned">{signed(-totals.churn)}</td>
              <td className="num money" data-label="Ingresos">{money(totals.revenue)}</td>
              <td className="num money" data-label="Costo">{money(totals.cost)}</td>
              <td className="num money" data-label="Margen">{money(totals.margin)}</td>
              <td className="num" data-label="Margen %">{pctOr(totals.margin_pct)}</td>
            </tr></tfoot>
          </table>
        </div>
      </section>
    </div>
  );
}
