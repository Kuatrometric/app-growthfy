// «Equipo»: horas cargadas, facturable, realización y costo del período; realización por mes y la tabla por persona (con CSV).
import { useMemo, useState, type CSSProperties } from 'react';
import * as A from '@growthfy/core/agency.js';
import { avatarHue, initials } from '@growthfy/core/brand.js';
import { C, csvHours, csvMoney, csvNum, sortBy } from '@growthfy/client/reports/model.js';
import { Chart } from '../../../components/chart.tsx';
import { Icon } from '../../../components/icon.tsx';
import type { ReportMember, ReportMonth } from '../types.ts';
import { CsvButton, Fig, Help, RpKpi, SortTh, download, esc, tipRow, type Sort } from './parts.tsx';
import type { ReportsView } from './view.ts';

const col = C as Record<string, string>;
/** Realización fuera de lo razonable (< 20 % o > 200 %): casi siempre pocas horas facturables o tarifa de referencia desactualizada. */
const realOut = (v: number | null | undefined) => v != null && (v > 200 || v < 20);
type Row = ReportMember & { billable_pct: number | null; realization_pct: number | null };

export function TeamTab({ view }: { view: ReportsView }) {
  const { d, months, money, pctOr, hrs, fmt, mLong, hints, today } = view;
  const [sort, setSort] = useState<Sort>({ key: 'logged_minutes', dir: -1 });
  const realTip = (v: number) => 'Realización de ' + fmt.pctText(v, 0) + ': fuera de lo esperado (entre 20 % y 200 %). Revisá las horas facturables y la tarifa de referencia de la persona.';

  const rows = sortBy((d?.members ?? []).map(r => ({ ...r, billable_pct: r.logged_minutes ? (r.billable_minutes / r.logged_minutes) * 100 : null,
    realization_pct: r.realized_cents != null && r.billable_value_cents ? (r.realized_cents / r.billable_value_cents) * 100 : null })), sort.key, sort.dir) as Row[];
  // Meses cerrados (el en curso infla la realización: el fee entero ya cuenta y las horas se siguen cargando), salvo que el rango sea solo este mes.
  const cur = A.periodOf(today), closed = months.filter(m => m.period < cur), realMonths = closed.length ? closed : months;
  const skipsCurrent = realMonths.length < months.length;
  const members = d?.members ?? [], logged = A.sum(members, (r: ReportMember) => r.logged_minutes) as number, billable = A.sum(members, (r: ReportMember) => r.billable_minutes) as number;
  let rev = 0, std = 0; for (const m of realMonths) if (m.realization_pct) { rev += m.revenue_cents; std += m.revenue_cents / (m.realization_pct / 100); }
  const stats = { logged, billable, billable_pct: logged ? (billable / logged) * 100 : null, cost: A.sum(members, (r: ReportMember) => r.cost_cents) as number,
    value: A.sum(members, (r: ReportMember) => r.billable_value_cents) as number, realization: std ? (rev / std) * 100 : null };
  const realText = realOut(stats.realization) ? 'revisar' : pctOr(stats.realization, 0);

  const spec = useMemo(() => {
    const s = realMonths.filter(x => x.realization_pct != null);
    return {
      title: 'Realización por mes', height: 220, x: view.curveX(), y: { fmt: (v: number) => fmt.num(v, 0) + ' %' }, legend: false,
      series: [{ name: 'Realización', color: col.pct, points: s.map(x => [A.dayNum(x.period), x.realization_pct]) }, { name: '100 %', color: 'var(--viz-std)', dash: true, width: 1, points: s.map(x => [A.dayNum(x.period), 100]) }],
      tip: (xv: number) => { const x = s.find((m: ReportMonth) => A.dayNum(m.period) === xv); return x ? `<strong>${esc(mLong(x.period))}</strong>${tipRow(col.pct!, 'Realización', pctOr(x.realization_pct))}<div>Horas en clientes <b>${esc(hrs(x.logged_minutes))}</b></div><div>Facturables <b>${esc(hrs(x.billable_minutes))}</b></div>` : ''; },
    };
  }, [d]);   // eslint-disable-line react-hooks/exhaustive-deps

  const csv = () => {
    const c = view.cur;
    download(view, 'reporte_equipo', ['Persona', 'Horas cargadas', 'Horas facturables', '% facturable', `Costo (${c})`, 'Valor facturable', 'Ingreso realizado', 'Realización %'],
      rows.map(r => [r.name, csvHours(r.logged_minutes), csvHours(r.billable_minutes), csvNum(r.billable_pct), csvMoney(r.cost_cents), csvMoney(r.billable_value_cents), csvMoney(r.realized_cents), csvNum(r.realization_pct)]));
  };
  const canUtil = view.canOpen('time') && view.session.has('horas:view_all');

  return (
    <div className={'stack-lg' + (view.rep.isFetching ? ' is-stale' : '')}>
      <div className="rp-kpis">
        <RpKpi label="Horas cargadas" value={<span className="rp-kpi-value"><Fig view={view} text={hrs(stats.logged)} /></span>} foot={<span className="rp-kpi-foot">incluye las horas internas</span>} />
        <RpKpi label="Facturable de lo cargado" value={<span className="rp-kpi-value"><Fig view={view} text={pctOr(stats.billable_pct, 0)} /></span>}
          foot={<span className="rp-kpi-foot">{hrs(stats.billable) + ' facturables ÷ horas cargadas'}</span>} />
        <RpKpi label={<>Realización <Help name="la realización" text={hints.realization!} /></>}
          value={<span className={'rp-kpi-value' + (stats.realization != null && stats.realization < 100 ? ' neg' : '') + (realOut(stats.realization) ? ' rp-revisar' : '')}
            title={realOut(stats.realization) ? realTip(stats.realization!) : undefined}><Fig view={view} text={realText} /></span>}
          foot={<span className="rp-kpi-foot">{skipsCurrent ? 'meses cerrados del período' : 'ingreso ÷ valor estándar de las horas'}</span>} />
        <RpKpi label="Costo del equipo" value={<span className="rp-kpi-value money"><Fig view={view} text={money(stats.cost)} /></span>}
          foot={<span className="rp-kpi-foot">{'Valor facturable ' + money(stats.value)}</span>} />
      </div>

      {canUtil && <p className="xs muted rp-util-note">Acá se mide cuánto de lo cargado es facturable y cuánto se cobra. La utilización (horas cargadas ÷ capacidad) está en{' '}
        <a className="link-u" href={view.link('time', { act: 'openTeam', args: { range: 'last30' } })}>Horas › Equipo</a>.</p>}
      <figure className="viz-panel">
        <div className="viz-head"><div><h2>Realización por mes</h2><p className="muted xs">{hints.realization + (skipsCurrent ? ' El mes en curso no se cuenta: el fee entero ya está y las horas se siguen cargando.' : '')}</p></div></div>
        <Chart kind="curve" spec={spec} />
      </figure>

      {!rows.length && (
        <div className="empty-state"><div className="ic"><Icon name="clock" /></div><strong>Nadie cargó horas en el período</strong>
          <span>Las horas se cargan en Horas: cuando haya, acá ves cuánto es facturable y cuánto se realiza.</span></div>
      )}
      {rows.length > 0 && (
        <section className="viz-panel" aria-labelledby="rp-tm-t">
          <div className="viz-head"><div><h2 id="rp-tm-t">Por persona</h2><p className="muted xs">Realización por persona = ingreso de los proyectos repartido según su valor estándar ÷ valor de sus horas facturables.</p></div>
            <CsvButton onClick={csv} /></div>
          <label className="rp-msort show-sm-flex"><span className="muted xs">Ordenar por</span>
            <select className="select sm" value={sort.key + ':' + sort.dir} onChange={e => { const [k, dir] = e.target.value.split(':'); setSort({ key: k!, dir: Number(dir) }); }} aria-label="Ordenar personas por">
              <option value="logged_minutes:-1">Más horas</option><option value="billable_pct:-1">Más % facturable</option><option value="realization_pct:-1">Mayor realización</option>
              <option value="realization_pct:1">Menor realización</option><option value="cost_cents:-1">Mayor costo</option><option value="name:1">Nombre</option></select></label>
          <div className="list-wrap">
            <table className="tbl static rp-tbl">
              <thead><tr>
                <SortTh sort={sort} k="name" onSort={setSort} num={false}>Persona</SortTh>
                <SortTh sort={sort} k="logged_minutes" onSort={setSort}>Cargadas</SortTh>
                <SortTh sort={sort} k="billable_minutes" onSort={setSort}>Facturables</SortTh>
                <SortTh sort={sort} k="billable_pct" onSort={setSort}>% fact.</SortTh>
                <SortTh sort={sort} k="cost_cents" onSort={setSort}>Costo</SortTh>
                <SortTh sort={sort} k="billable_value_cents" onSort={setSort}>Valor fact.</SortTh>
                <SortTh sort={sort} k="realization_pct" onSort={setSort}>Realización</SortTh>
              </tr></thead>
              <tbody>
                {rows.map(r => (
                  <tr key={r.member_id}>
                    <td className="rp-main"><span className="row gap-sm"><span className="av xs" style={{ '--h': avatarHue(r.member_id) } as CSSProperties} aria-hidden="true">{initials(r.name)}</span><span className="t-title">{r.name}</span></span></td>
                    <td className="num" data-label="Cargadas">{hrs(r.logged_minutes)}</td>
                    <td className="num" data-label="Facturables">{hrs(r.billable_minutes)}</td>
                    <td className="num" data-label="% facturable">{pctOr(r.billable_pct, 0)}</td>
                    <td className="num money" data-label="Costo">{money(r.cost_cents)}</td>
                    <td className="num money" data-label="Valor facturable">{r.billable_value_cents ? money(r.billable_value_cents) : '—'}</td>
                    <td className={'num' + (r.realization_pct != null && r.realization_pct < 100 ? ' neg' : '') + (realOut(r.realization_pct) ? ' rp-revisar' : '')} data-label="Realización"
                      title={realOut(r.realization_pct) ? realTip(r.realization_pct!) : undefined}>{realOut(r.realization_pct) ? 'revisar' : pctOr(r.realization_pct, 0)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
