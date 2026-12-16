// «Clientes»: clientes, churn, LTV y sobreservicio del período; la rentabilidad por cliente (ordenable, abre la ficha) y el churn por mes.
import { useMemo, useState, type KeyboardEvent } from 'react';
import * as A from '@growthfy/core/agency.js';
import { C, clientsCsv, r1, sortBy } from '@growthfy/client/reports/model.js';
import { Chart } from '../../../components/chart.tsx';
import { Icon } from '../../../components/icon.tsx';
import type { ReportClient, ReportMonth } from '../types.ts';
import { CsvButton, Fig, Help, RpKpi, SortTh, download, esc, tipRow, type Sort } from './parts.tsx';
import { lbl, type ReportsView } from './view.ts';

const col = C as Record<string, string>;
const statusVariant = (s: string) => (s === 'churned' ? 'destructive' : s === 'active' ? 'secondary' : 'outline');

export function ClientsTab({ view }: { view: ReportsView }) {
  const { d, months, money, signed, pctOr, hrs1, hoursOn, fmt, mLong, hints, liveMonth } = view;
  const [sort, setSort] = useState<Sort>({ key: 'revenue_cents', dir: -1 });
  const canClients = view.canOpen('clients');

  // El mes en curso se mide a la fecha (como el resto del reporte).
  const base = (d?.clients ?? []).map(r => {
    if (r.revenue_to_date_cents == null) return r;
    const revenue_cents = r.revenue_to_date_cents, margin_cents = r.margin_to_date_cents ?? 0;
    return { ...r, revenue_cents, margin_cents, margin_pct: revenue_cents ? r1(margin_cents / revenue_cents * 100) : null };
  });
  const maxOver = hoursOn ? Math.max(0, ...base.map(r => r.overservice_minutes || 0)) : 0;
  const key = !hoursOn && sort.key === 'overservice_minutes' ? 'revenue_cents' : sort.key;
  const rows = (sortBy(base, key, sort.dir) as ReportClient[]).map(r => ({ ...r, topOver: maxOver > 0 && r.overservice_minutes === maxOver }));

  const all = d?.clients ?? [], withLife = all.filter(r => r.months_active > 0), starts = months.filter(m => m.clients_start);
  const stats = {
    count: all.length, lost: A.sum(months, (m: ReportMonth) => m.clients_lost) as number,
    churnAvg: starts.length ? (A.sum(starts, (m: ReportMonth) => m.churn_pct || 0) as number) / starts.length : null,
    ltvAvg: withLife.length ? Math.round((A.sum(withLife, (r: ReportClient) => r.ltv_cents) as number) / withLife.length) : null,
    over: A.sum(all, (r: ReportClient) => r.overservice_minutes) as number,
    top: all.reduce<ReportClient | null>((a, r) => (r.overservice_minutes > (a?.overservice_minutes || 0) ? r : a), null),
  };

  const churnSpec = useMemo(() => ({
    title: 'Clientes perdidos y churn por mes', height: 200, labelWidth: 40, cats: view.cats(months), y: { fmt: (v: number) => fmt.num(v, 0), integer: true },
    series: [{ name: 'Clientes perdidos', color: col.churn, values: months.map(x => x.clients_lost) }],
    tip: (i: number) => { const x = months[i]!; return `<strong>${esc(mLong(x.period))}</strong>${tipRow(col.churn!, 'Perdidos', String(x.clients_lost))}<div>Activos al inicio <b>${x.clients_start}</b></div><div class="sep">Churn <b>${esc(pctOr(x.churn_pct))}</b></div>`; },
  }), [d]);   // eslint-disable-line react-hooks/exhaustive-deps

  const csv = () => { const t = clientsCsv(rows, view.cur, { hours: hoursOn, statusLabel: (s: string) => lbl('clientStatus', s) }) as { header: string[]; rows: unknown[][] }; download(view, 'reporte_clientes', t.header, t.rows); };
  const open = (id: string) => { if (canClients) location.href = view.link('clients', { open: id }); };
  const onKey = (e: KeyboardEvent, id: string) => { if (e.key === 'Enter') open(id); };
  const kpi = (n: number) => <Fig view={view} text={fmt.num(n, 0) as string} />;

  return (
    <div className={'stack-lg' + (view.rep.isFetching ? ' is-stale' : '')}>
      <div className={'rp-kpis' + (hoursOn ? '' : ' rp-kpis3')}>
        <RpKpi label="Clientes en el período" value={<span className="rp-kpi-value">{kpi(stats.count)}</span>} foot={<span className="rp-kpi-foot">con trabajo o contrato en el rango</span>} />
        <RpKpi label="Clientes perdidos" value={<span className={'rp-kpi-value' + (stats.lost > 0 ? ' neg' : '')}>{kpi(stats.lost)}</span>}
          foot={<span className="rp-kpi-foot">{stats.churnAvg == null ? 'Sin clientes al inicio' : 'Churn promedio ' + fmt.pctText(stats.churnAvg, 1) + ' por mes'}</span>} />
        <RpKpi label={<>LTV promedio <Help name="el LTV" text={hints.ltv!} /></>} value={<span className="rp-kpi-value money"><Fig view={view} text={money(stats.ltvAvg)} /></span>}
          foot={<span className="rp-kpi-foot">margen acumulado por cliente</span>} />
        {hoursOn && <RpKpi label={<>Sobreservicio <Help name="el sobreservicio" text={hints.overservice!} /></>}
          value={<span className={'rp-kpi-value' + (stats.over > 0 ? ' neg' : '')}><Fig view={view} text={hrs1(stats.over)} /></span>}
          foot={<span className="rp-kpi-foot">{stats.top ? 'Más: ' + stats.top.name : 'Nadie se pasó de las horas'}</span>} />}
      </div>

      {!rows.length && (
        <div className="empty-state"><div className="ic"><Icon name="building" /></div><strong>Sin clientes en el período</strong>
          <span>Probá con un rango más largo o cargá clientes con proyectos mensuales o puntuales.</span></div>
      )}
      {rows.length > 0 && (
        <section className="viz-panel" aria-labelledby="rp-cl-t">
          <div className="viz-head"><div><h2 id="rp-cl-t">Rentabilidad por cliente</h2>
            <p className="muted xs">Ingreso y margen del período. {liveMonth && 'El mes en curso se mide a la fecha. '}LTV y MRR promedio desde que empezó. Tocá un cliente para abrir su ficha.</p></div>
            <CsvButton onClick={csv} /></div>
          <label className="rp-msort show-sm-flex"><span className="muted xs">Ordenar por</span>
            <select className="select sm" value={sort.key + ':' + sort.dir} onChange={e => { const [k, dir] = e.target.value.split(':'); setSort({ key: k!, dir: Number(dir) }); }} aria-label="Ordenar clientes por">
              <option value="revenue_cents:-1">Más ingresos</option><option value="margin_pct:-1">Mejor margen %</option><option value="margin_pct:1">Peor margen %</option>
              <option value="ltv_cents:-1">Mayor LTV</option><option value="avg_mrr_cents:-1">Mayor MRR promedio</option>{hoursOn && <option value="overservice_minutes:-1">Más sobreservicio</option>}
              <option value="months_active:-1">Más antigüedad</option><option value="name:1">Nombre</option></select></label>
          <div className="list-wrap">
            <table className={'tbl rp-tbl' + (canClients ? '' : ' static')}>
              <thead><tr>
                <SortTh sort={sort} k="name" onSort={setSort} num={false}>Cliente</SortTh>
                <SortTh sort={sort} k="months_active" onSort={setSort}>Meses</SortTh>
                <SortTh sort={sort} k="revenue_cents" onSort={setSort}>Ingresos</SortTh>
                <SortTh sort={sort} k="margin_cents" onSort={setSort}>Margen</SortTh>
                <SortTh sort={sort} k="margin_pct" onSort={setSort}>Margen %</SortTh>
                <SortTh sort={sort} k="ltv_cents" onSort={setSort}>LTV</SortTh>
                <SortTh sort={sort} k="avg_mrr_cents" onSort={setSort}>MRR prom.</SortTh>
                {hoursOn && <SortTh sort={sort} k="overservice_minutes" onSort={setSort}>Sobreservicio</SortTh>}
              </tr></thead>
              <tbody>
                {rows.map(r => (
                  <tr key={r.client_id} className={r.topOver ? 'rp-hot' : undefined} tabIndex={canClients ? 0 : undefined} aria-label={canClients ? 'Abrir ' + r.name : undefined}
                    onClick={canClients ? () => open(r.client_id) : undefined} onKeyDown={canClients ? e => onKey(e, r.client_id) : undefined}>
                    <td className="rp-main"><div className="t-title">{r.name}</div>
                      <div className="t-sub row gap-sm wrap"><span className="badge xs" data-variant={statusVariant(r.status)}>{lbl('clientStatus', r.status)}</span>
                        {r.started_on && <span>{'desde ' + fmt.fmtShort(r.started_on, true)}</span>}</div></td>
                    <td className="num" data-label="Meses activo">{fmt.num(r.months_active, 0)}</td>
                    <td className="num money" data-label="Ingresos">{money(r.revenue_cents)}</td>
                    <td className={'num money' + (r.margin_cents < 0 ? ' neg' : '')} data-label="Margen">{r.margin_cents < 0 ? signed(r.margin_cents) : money(r.margin_cents)}</td>
                    <td className={'num' + ((r.margin_pct ?? 0) < 0 ? ' neg' : '')} data-label="Margen %">{pctOr(r.margin_pct)}</td>
                    <td className={'num money' + (r.ltv_cents < 0 ? ' neg' : '')} data-label="LTV">{money(r.ltv_cents)}</td>
                    <td className="num money" data-label="MRR promedio">{r.avg_mrr_cents ? money(r.avg_mrr_cents) : '—'}</td>
                    {hoursOn && <td className="num" data-label="Sobreservicio"><span className={'rp-over' + (r.topOver ? ' hot' : '')}>
                      {r.topOver && <Icon name="alert" className="i sm" />}<span>{r.overservice_minutes ? hrs1(r.overservice_minutes) : '—'}</span>
                      {r.topOver && <span className="sr-only">(el más sobreservido)</span>}</span></td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <figure className="viz-panel">
        <div className="viz-head"><div><h2>Churn por mes</h2><p className="muted xs">Clientes que pasaron a «Perdido» en el mes ÷ clientes activos al inicio del mes.</p></div></div>
        <Chart kind="columns" spec={churnSpec} />
      </figure>
    </div>
  );
}
