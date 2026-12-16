// «Comercial»: pipeline, ponderado, ganadas y win rate; ganadas y perdidas por mes, motivos de pérdida, origen y la tabla por origen (con CSV).
// Mensual y puntual nunca se suman: cada monto va en dos cifras.
import { useMemo } from 'react';
import { C, csvMoney, csvNum } from '@growthfy/client/reports/model.js';
import { Chart } from '../../../components/chart.tsx';
import { Icon } from '../../../components/icon.tsx';
import { CsvButton, ErrorAlert, Fig, RpKpi, download, esc, tipRow } from './parts.tsx';
import { lbl, type ReportsView } from './view.ts';

const col = C as Record<string, string>;

export function SalesTab({ view }: { view: ReportsView }) {
  const { d, money, pctOr, fmt, mLong, dealData: dd, deals, closedRangeLabel } = view;
  const pipe = d?.pipeline ?? null;
  /** «US$ 1.500/mes + US$ 900 por única vez». */
  const kindMoney = (monthly: number, oneOff: number) => [monthly ? money(monthly) + '/mes' : '', oneOff ? money(oneOff) + ' por única vez' : ''].filter(Boolean).join(' + ') || '—';
  const pair = (monthly: number | undefined, oneOff: number | undefined) => <>
    <span className="rp-kpi-value sm money-pair"><span className="money"><Fig view={view} text={money(monthly)} /></span><small>por mes</small></span>
    <span className="rp-kpi-value sm money-pair"><span className="money"><Fig view={view} text={money(oneOff)} /></span><small>por única vez</small></span>
  </>;

  const specs = useMemo(() => ({
    wonLost: {
      title: 'Oportunidades ganadas y perdidas por mes', height: 220, labelWidth: 40, cats: view.cats(dd.months), y: { fmt: (v: number) => fmt.num(v, 0), integer: true },
      series: [{ name: 'Ganadas', color: col.won, values: dd.months.map(x => x.won_count) }, { name: 'Perdidas', color: col.lost, values: dd.months.map(x => x.lost_count) }],
      tip: (i: number) => { const x = dd.months[i]!; return `<strong>${esc(mLong(x.period))}</strong>${tipRow(col.won!, 'Ganadas', x.won_count + ' · ' + kindMoney(x.won_monthly_cents, x.won_one_off_cents))}${tipRow(col.lost!, 'Perdidas', x.lost_count + ' · ' + kindMoney(x.lost_monthly_cents, x.lost_one_off_cents))}`; },
    },
    reasons: {
      title: 'Motivos de pérdida', integer: true, pos: col.lost, neg: col.lost, fmt: (v: number) => (Number.isInteger(v) ? fmt.num(v, 0) : ''), rowH: 28,
      rows: dd.reasons.map(r => ({ label: lbl('lostReason', r.reason), value: r.count, r })),
      tip: (x: { r: (typeof dd.reasons)[number] }) => `<strong>${esc(lbl('lostReason', x.r.reason))}</strong><div>Oportunidades <b>${x.r.count}</b></div><div>Valor <b>${esc(kindMoney(x.r.monthly_cents, x.r.one_off_cents))}</b></div>`,
    },
    sources: {
      title: 'Origen de las oportunidades', integer: true, pos: col.mrr, neg: col.mrr, fmt: (v: number) => (Number.isInteger(v) ? fmt.num(v, 0) : ''), rowH: 28,
      rows: dd.sources.map(r => ({ label: lbl('dealSource', r.source), value: r.count, r })),
      tip: (x: { r: (typeof dd.sources)[number] }) => `<strong>${esc(lbl('dealSource', x.r.source))}</strong><div>Oportunidades <b>${x.r.count}</b></div><div>Ganadas <b>${x.r.won_count} · ${esc(kindMoney(x.r.won_monthly_cents, x.r.won_one_off_cents))}</b></div><div>Perdidas <b>${x.r.lost_count}</b></div><div class="sep">Win rate <b>${esc(pctOr(x.r.win_rate_pct, 0))}</b></div>`,
    },
  }), [deals.data, d, view.range.from, view.range.to]);   // eslint-disable-line react-hooks/exhaustive-deps

  const csv = () => {
    const c = view.cur;
    download(view, 'reporte_comercial', ['Tipo', 'Mes / categoría', 'Cantidad', `Valor mensual (${c}/mes)`, `Valor puntual (${c})`, 'Perdidas', 'Win rate %'], [
      ...dd.months.flatMap(m => [['Ganadas', m.period.slice(0, 7), m.won_count, csvMoney(m.won_monthly_cents), csvMoney(m.won_one_off_cents), '', ''],
        ['Perdidas', m.period.slice(0, 7), m.lost_count, csvMoney(m.lost_monthly_cents), csvMoney(m.lost_one_off_cents), '', '']]),
      ...dd.reasons.map(r => ['Motivo de pérdida', lbl('lostReason', r.reason), r.count, csvMoney(r.monthly_cents), csvMoney(r.one_off_cents), '', '']),
      ...dd.sources.map(s => ['Origen', lbl('dealSource', s.source), s.count, csvMoney(s.won_monthly_cents), csvMoney(s.won_one_off_cents), s.lost_count, csvNum(s.win_rate_pct)]),
    ]);
  };
  const loadingDeals = deals.isPending;

  return (
    <div className={'stack-lg' + (view.rep.isFetching || deals.isFetching ? ' is-stale' : '')}>
      {deals.error && <ErrorAlert title="No se pudieron cargar las oportunidades." text={String((deals.error as Error).message || deals.error)} onRetry={() => void deals.refetch()} />}
      {pipe && (
        <div className="rp-kpis">
          <RpKpi label="Pipeline abierto" value={pair(pipe.open_monthly_cents, pipe.open_one_off_cents)}
            foot={<span className="rp-kpi-foot">{fmt.plural(pipe.open_count || 0, 'oportunidad abierta', 'oportunidades abiertas') + ' · hoy'}</span>} />
          <RpKpi label="Ponderado" value={pair(pipe.weighted_monthly_cents, pipe.weighted_one_off_cents)} foot={<span className="rp-kpi-foot">valor × probabilidad de cada etapa</span>} />
          <RpKpi label="Ganadas en el período" value={pair(pipe.won_monthly_cents, pipe.won_one_off_cents)}
            foot={<span className="rp-kpi-foot">{fmt.plural(pipe.won_count || 0, 'ganada', 'ganadas') + ' · ' + fmt.plural(pipe.lost_count || 0, 'perdida', 'perdidas') + ' · ' + closedRangeLabel}</span>} />
          <RpKpi label="Win rate" value={<span className="rp-kpi-value"><Fig view={view} text={pctOr(pipe.win_rate_pct, 0)} /></span>}
            foot={<>
              <span className="rp-kpi-foot">{pipe.win_rate_pct == null ? 'Sin cierres en ' + closedRangeLabel : 'ganadas ÷ (ganadas + perdidas) · ' + closedRangeLabel + ' · incluye archivadas'}</span>
              {pipe.avg_days_to_close != null && <span className="rp-kpi-foot">{fmt.plural(pipe.avg_days_to_close, 'día', 'días') + ' promedio para cerrar'}</span>}
            </>} />
        </div>
      )}

      {loadingDeals && <div className="rp-grid2"><div className="skeleton panel" /><div className="skeleton panel" /></div>}
      {!loadingDeals && (
        <div className="stack-lg">
          <figure className="viz-panel">
            <div className="viz-head"><div><h2>Ganadas y perdidas por mes</h2><p className="muted xs">Según la fecha de cierre de cada oportunidad.</p></div><CsvButton onClick={csv} /></div>
            <Chart kind="columns" spec={specs.wonLost} />
          </figure>
          <div className="rp-grid2">
            <figure className="viz-panel">
              <div className="viz-head"><div><h2>Motivos de pérdida</h2><p className="muted xs">Oportunidades perdidas en el período.</p></div></div>
              {dd.reasons.length ? <Chart kind="hbars" spec={specs.reasons} /> : (
                <div className="empty-state compact bare"><div className="ic"><Icon name="circle-check" /></div><strong>No se perdió ninguna</strong><span>Cuando marques una oportunidad como perdida, acá ves por qué.</span></div>
              )}
            </figure>
            <figure className="viz-panel">
              <div className="viz-head"><div><h2>Origen</h2><p className="muted xs">Oportunidades creadas o cerradas en el período, por canal de origen.</p></div></div>
              {dd.sources.length ? <Chart kind="hbars" spec={specs.sources} /> : (
                <div className="empty-state compact bare"><div className="ic"><Icon name="funnel" /></div><strong>Sin oportunidades en el período</strong><span>Cargalas en Comercial para ver de dónde llegan los clientes.</span></div>
              )}
            </figure>
          </div>
          {dd.sources.length > 0 && (
            <section className="viz-panel" aria-labelledby="rp-src-t">
              <div className="viz-head"><h2 id="rp-src-t">Por origen</h2></div>
              <div className="list-wrap">
                <table className="tbl static rp-tbl">
                  <thead><tr><th scope="col">Origen</th><th scope="col" className="num">Oportunidades</th><th scope="col" className="num">Ganadas</th><th scope="col" className="num">Perdidas</th>
                    <th scope="col" className="num">Valor ganado</th><th scope="col" className="num">Win rate</th></tr></thead>
                  <tbody>
                    {dd.sources.map(s => (
                      <tr key={s.source}><th scope="row" className="rp-main">{lbl('dealSource', s.source)}</th>
                        <td className="num" data-label="Oportunidades">{s.count}</td><td className="num" data-label="Ganadas">{s.won_count}</td>
                        <td className="num" data-label="Perdidas">{s.lost_count}</td><td className="num money" data-label="Valor ganado">{kindMoney(s.won_monthly_cents, s.won_one_off_cents)}</td>
                        <td className="num" data-label="Win rate">{pctOr(s.win_rate_pct, 0)}</td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
