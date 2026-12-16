// «KPIs de performance»: cliente y canal, totales del rango, gráficos de inversión, resultados y ROAS, y la tabla mes a mes por canal.
// Con clientes:manage se cargan, editan y eliminan (kpi-drawer.tsx); la tecla C abre la carga.
import { useMemo, useState } from 'react';
import * as A from '@growthfy/core/agency.js';
import { shortcutBlocked, useShortcuts } from '@growthfy/react';
import { C, KPI_CHANNELS, emptyDraft, kpiColumns, kpiCsv, kpiOrigin, kpiTotalText } from '@growthfy/client/reports/model.js';
import { Chart } from '../../../components/chart.tsx';
import { ConfirmDialog } from '../../../components/confirm-dialog.tsx';
import { Icon } from '../../../components/icon.tsx';
import { toast } from '../../../lib/toast.ts';
import { useDeleteKpi } from '../api/save-kpi.ts';
import type { KpiDraft, KpiRow } from '../types.ts';
import { KpiDrawer } from './kpi-drawer.tsx';
import { CsvButton, ErrorAlert, Fig, RpKpi, download, esc, tipRow } from './parts.tsx';
import { lbl, type ReportsView } from './view.ts';

const col = C as Record<string, string>;

export function KpisTab({ view }: { view: ReportsView }) {
  const { fmt, kr, kpiCur, kpiClient, kpiClientId, clients, canKpiManage, mLong, kpis, kpiClients } = view;
  const [draft, setDraft] = useState<KpiDraft | null>(null);
  const [toDelete, setToDelete] = useState<KpiRow | null>(null);
  const remove = useDeleteKpi();
  const rows = kpis.data ?? [];

  const kMoney = (c: number | null | undefined, cur?: string) => (c == null ? '—' : fmt.fmtCentsShort(c, cur || kpiCur) as string);
  const kMoney2 = (c: number | null | undefined, cur?: string) => (c == null ? '—' : fmt.fmtCents(Math.round(c), cur || kpiCur) as string);
  const kNum = (v: number | null | undefined) => (v == null ? '—' : fmt.num(v, 0) as string);
  const kRoas = (v: number | null | undefined) => (v == null ? '—' : fmt.num(v, 2) + '×');
  const originTip = (k: KpiRow) => { const o = kpiOrigin(k) as { label: string; synced_at: string | null } | null; return o ? 'Sincronizado desde ' + o.label + (o.synced_at ? '. Última sincronización: ' + fmt.when(o.synced_at) : '') : ''; };
  const cols = kpiColumns(kr.periods.flatMap(p => p.rows)) as Record<string, boolean>;
  const colspan = 2 + Object.values(cols).filter(Boolean).length + (canKpiManage ? 1 : 0);
  const hasRoas = kr.series.some(x => x.roas != null), hasResults = kr.series.some(x => x.leads || x.conversions);

  const openCreate = () => {
    if (!canKpiManage || !kpiClientId) return;
    const d = emptyDraft(kpiClientId, kpiCur, view.today) as KpiDraft, used = new Set(rows.filter(k => k.period === d.month + '-01').map(k => k.channel));
    const mine = (KPI_CHANNELS as string[]).filter(c => rows.some(k => k.channel === c));
    d.channel = [...mine, ...(KPI_CHANNELS as string[])].find(c => !used.has(c)) || d.channel;   // un canal que todavía no tenga datos ese mes
    setDraft(d);
  };
  const openEdit = (k: KpiRow) => setDraft({
    id: k.id, client_id: k.client_id, month: k.period.slice(0, 7), channel: k.channel, currency: k.currency, spend: A.centsToInput(k.spend_cents) as string,
    impressions: k.impressions ?? '', clicks: k.clicks ?? '', sessions: k.sessions ?? '', leads: k.leads ?? '', conversions: k.conversions ?? '', revenue: A.centsToInput(k.revenue_cents) as string, notes: k.notes || '',
  });
  useShortcuts(e => {
    if (e.key === 'c' && !shortcutBlocked(e) && !draft && !toDelete) { e.preventDefault(); openCreate(); }
  }, canKpiManage);

  const confirmDelete = () => {
    const k = toDelete; if (!k) return;
    remove.mutate(k.id, {
      onSuccess: () => { setToDelete(null); setDraft(null); toast('success', 'KPIs eliminados', lbl('kpiChannel', k.channel) + ' · ' + mLong(k.period)); },
      onError: e => { setToDelete(null); toast('error', 'No se pudo eliminar', String((e as Error).message || e)); },
    });
  };
  const csv = () => {
    const name = (kpiClient?.name || 'cliente').toLowerCase().normalize('NFD').replace(/[^\w]+/g, '_');
    const t = kpiCsv(kr.periods.flatMap(p => p.rows), { channelLabel: (c: string) => lbl('kpiChannel', c) }) as { header: string[]; rows: unknown[][] };
    download(view, 'kpis_' + name, t.header, t.rows);
  };

  const specs = useMemo(() => {
    const s = kr.series, cur = kpiCur, roas = s.filter(x => x.roas != null);
    return {
      spend: {
        title: 'Inversión por mes', height: 210, labelWidth: 34, cats: view.cats(s, false), y: { fmt: (v: number) => view.compact(v, cur) },
        series: [{ name: 'Inversión', color: col.spend, values: s.map(x => x.spend_cents || 0) }],
        line: s.some(x => x.revenue_cents) ? { name: 'Ventas atribuidas', color: col.roas, values: s.map(x => x.revenue_cents || 0) } : undefined,
        tip: (i: number) => { const x = s[i]!; return `<strong>${esc(mLong(x.period))}</strong>${tipRow(col.spend!, 'Inversión', kMoney(x.spend_cents, cur))}${x.revenue_cents != null ? tipRow(col.roas!, 'Ventas', kMoney(x.revenue_cents, cur)) : ''}<div class="sep">ROAS <b>${esc(kRoas(x.roas))}</b></div>`; },
      },
      results: {
        title: 'Leads y conversiones por mes', height: 210, labelWidth: 34, cats: view.cats(s, false), y: { fmt: (v: number) => fmt.num(v, 0), integer: true },
        series: [{ name: 'Leads', color: col.leads, values: s.map(x => x.leads || 0) }, { name: 'Conversiones', color: col.conv, values: s.map(x => x.conversions || 0) }],
        tip: (i: number) => { const x = s[i]!; return `<strong>${esc(mLong(x.period))}</strong>${tipRow(col.leads!, 'Leads', kNum(x.leads))}${tipRow(col.conv!, 'Conversiones', kNum(x.conversions))}<div class="sep">CPL <b>${esc(kMoney2(x.cpl_cents, cur))}</b></div><div>CPA <b>${esc(kMoney2(x.cpa_cents, cur))}</b></div>`; },
      },
      roas: {
        title: 'ROAS por mes', height: 210, x: view.curveX(), y: { fmt: (v: number) => fmt.num(v, 1) + '×' }, legend: false,
        series: [{ name: 'ROAS', color: col.roas, points: roas.map(x => [A.dayNum(x.period), x.roas]) }],
        tip: (xv: number) => { const x = roas.find(m => A.dayNum(m.period) === xv); return x ? `<strong>${esc(mLong(x.period))}</strong>${tipRow(col.roas!, 'ROAS', kRoas(x.roas))}` : ''; },
      },
    };
  }, [kpis.data, view.kpiChannel, view.range.from, view.range.to, kpiCur]);   // eslint-disable-line react-hooks/exhaustive-deps

  const loading = (kpis.isPending && !!kpiClientId) || kpiClients.isPending;
  const error = kpis.error || kpiClients.error;
  const t = kr.total;
  const kfig = (text: string) => <span className="rp-kpi-value"><Fig view={view} text={text} /></span>;

  return (
    <div className="stack-lg">
      <div className="toolbar rp-kbar">
        <label className="rp-client field-icon"><span className="sr-only">Cliente</span><Icon name="building" />
          <select className="select sm" value={kpiClientId} onChange={e => view.setKpiClient(e.target.value)} aria-label="Cliente" disabled={!clients.length}>
            {!clients.length && <option value="">Sin clientes</option>}
            {clients.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select></label>
        {kr.channels.length > 1 && (
          <div className="segmented rp-chan" role="group" aria-label="Canal">
            <button type="button" aria-pressed={!view.kpiChannel} onClick={() => view.setKpiChannel('')}>Todos</button>
            {kr.channels.map(ch => <button key={ch} type="button" aria-pressed={view.kpiChannel === ch} onClick={() => view.setKpiChannel(ch)}>{lbl('kpiChannel', ch)}</button>)}
          </div>
        )}
        <span className="grow" />
        <CsvButton onClick={csv} disabled={!kr.periods.length} />
        {canKpiManage && <button type="button" className="btn" data-size="sm" onClick={openCreate} disabled={!kpiClientId}><Icon name="plus" />Cargar KPIs<kbd className="kbd ml-xs hide-sm">C</kbd></button>}
      </div>
      <div className="alert" role="note"><Icon name="megaphone" />
        <section><p><strong>Carga manual y conexiones:</strong> Search Console y Google Analytics se traen solos desde Conexiones. El resto de los canales se carga cada mes: inversión, resultados y ventas atribuidas. En el total, las conversiones y ventas de «Sitio web» no se suman a las de los canales, porque ya las incluyen.</p></section></div>
      {error && <ErrorAlert title="No se pudieron cargar los KPIs." text={String((error as Error).message || error)} onRetry={() => { void kpiClients.refetch(); void kpis.refetch(); }} />}
      {kr.missing_fx && (
        <div className="alert" data-variant="warning" role="status"><Icon name="alert" />
          <section><p>Hay KPIs en otra moneda sin tipo de cambio cargado: esos montos no se suman en los totales en {kpiCur}.</p></section></div>
      )}

      {loading && !rows.length && (
        <div className="stack-lg" aria-busy="true" aria-label="Cargando KPIs">
          <div className="rp-kpis">{[1, 2, 3, 4].map(i => <div className="rp-kpi" key={i}><div className="skeleton line short" /><div className="skeleton rp-h-kpi" /></div>)}</div>
          <div className="skeleton panel" />
        </div>
      )}
      {!loading && !clients.length && !error && (
        <div className="empty-state"><div className="ic"><Icon name="building" /></div><strong>Todavía no hay clientes</strong>
          <span>Creá un cliente en Clientes y después cargá acá sus KPIs mensuales.</span></div>
      )}
      {!loading && !!kpiClientId && !kr.periods.length && !error && (
        <div className="empty-state"><div className="ic"><Icon name="target" /></div>
          <strong>{'Sin KPIs de ' + (kpiClient?.name || 'este cliente') + ' en el período'}</strong>
          <span>{canKpiManage ? 'Cargá la inversión, los clics, los leads y las ventas de cada canal para ver CPL, CPA y ROAS.' : 'Cuando alguien del equipo cargue sus KPIs, los vas a ver acá. Probá con un rango más largo.'}</span>
          {canKpiManage && <button type="button" className="btn mt-sm" data-size="sm" onClick={openCreate}><Icon name="plus" />Cargar KPIs</button>}
        </div>
      )}

      {kr.periods.length > 0 && (
        <div className={'stack-lg' + (kpis.isFetching ? ' is-stale' : '')}>
          <div className={'rp-kpis' + (t.sessions != null ? ' rp-kpis5' : '')}>
            <RpKpi label="Inversión" value={<span className="rp-kpi-value money"><Fig view={view} text={kMoney(t.spend_cents)} /></span>}
              foot={<span className="rp-kpi-foot">{'CPC ' + kMoney2(t.cpc_cents) + ' · CTR ' + (t.ctr_pct == null ? '—' : fmt.pctText(t.ctr_pct, 2))}</span>} />
            <RpKpi label="Leads" value={kfig(kNum(t.leads))} foot={<span className="rp-kpi-foot">{'CPL ' + kMoney2(t.cpl_cents)}</span>} />
            <RpKpi label="Conversiones" value={kfig(kNum(t.conversions))} foot={<span className="rp-kpi-foot">{'CPA ' + kMoney2(t.cpa_cents)}</span>} />
            <RpKpi label="ROAS" value={kfig(kRoas(t.roas))} foot={<span className="rp-kpi-foot">{'Ventas atribuidas ' + kMoney(t.revenue_cents)}</span>} />
            {t.sessions != null && <RpKpi label="Sesiones" value={kfig(kNum(t.sessions))} foot={<span className="rp-kpi-foot">Visitas al sitio web</span>} />}
          </div>

          <div className="rp-grid3">
            <figure className="viz-panel"><div className="viz-head"><h2>{hasRoas ? 'Inversión y ventas' : 'Inversión'}</h2></div><Chart kind="columns" spec={specs.spend} /></figure>
            <figure className="viz-panel"><div className="viz-head"><h2>Leads y conversiones</h2></div>
              {hasResults ? <Chart kind="columns" spec={specs.results} /> : <p className="viz-empty">Sin leads ni conversiones cargadas.</p>}</figure>
            <figure className="viz-panel"><div className="viz-head"><h2>ROAS</h2></div>
              {hasRoas ? <Chart kind="curve" spec={specs.roas} /> : <p className="viz-empty">Cargá inversión y ventas atribuidas para ver el ROAS.</p>}</figure>
          </div>

          <section className="viz-panel" aria-labelledby="rp-k-t">
            <div className="viz-head"><div><h2 id="rp-k-t">Mes a mes por canal</h2><p className="muted xs">CTR = clics ÷ impresiones · CPC, CPL y CPA = inversión ÷ clics, leads o conversiones · ROAS = ventas ÷ inversión.{cols.sessions && ' Sesiones = visitas al sitio web.'}</p></div></div>
            {!cols.conversions && <p className="muted xs">Sin conversiones cargadas en este rango.</p>}
            <div className="list-wrap">
              <table className={'tbl rp-tbl rp-ktbl' + (canKpiManage ? '' : ' static')}>
                <thead><tr><th scope="col">Canal</th><th scope="col" className="num">Inversión</th>
                  {cols.impressions && <th scope="col" className="num">Impr.</th>}{cols.clicks && <th scope="col" className="num">Clics</th>}{cols.ctr && <th scope="col" className="num">CTR</th>}
                  {cols.cpc && <th scope="col" className="num">CPC</th>}{cols.sessions && <th scope="col" className="num">Sesiones</th>}{cols.leads && <th scope="col" className="num">Leads</th>}
                  {cols.cpl && <th scope="col" className="num">CPL</th>}{cols.conversions && <th scope="col" className="num">Conv.</th>}{cols.cpa && <th scope="col" className="num">CPA</th>}
                  {cols.revenue && <th scope="col" className="num">Ventas</th>}{cols.roas && <th scope="col" className="num">ROAS</th>}
                  {canKpiManage && <th scope="col" className="actions"><span className="sr-only">Acciones</span></th>}</tr></thead>
                {kr.periods.map(p => (
                  <tbody key={p.period}>
                    <tr className="group-row rp-period"><th scope="rowgroup" colSpan={colspan}>
                      <span className="rp-period-name">{mLong(p.period)}</span>
                      {p.rows.length > 1 && <span className="rp-period-sum muted">{'Total: ' + kpiTotalText(p.total, { money: (c: number) => kMoney(c), num: (v: number) => kNum(v), roas: (v: number) => kRoas(v) })}</span>}
                    </th></tr>
                    {p.rows.map(k => {
                      const o = kpiOrigin(k) as { label: string } | null;
                      return (
                        <tr key={k.id} tabIndex={canKpiManage ? 0 : undefined} onClick={canKpiManage ? () => openEdit(k) : undefined} onKeyDown={canKpiManage ? e => { if (e.key === 'Enter') openEdit(k); } : undefined}>
                          <td className="rp-main"><span className="rp-chip" data-ch={k.channel}>{lbl('kpiChannel', k.channel)}</span>
                            {k.currency !== kpiCur && <span className="badge" data-variant="outline">{k.currency}</span>}
                            {o && <span className="badge rp-origin" data-variant="secondary" title={originTip(k)} aria-label={originTip(k)}><Icon name="refresh" /><span>{o.label}</span></span>}
                            {k.notes && <span className="t-sub rp-knote">{k.notes}</span>}</td>
                          <td className="num money" data-label="Inversión">{kMoney(k.spend_cents, k.currency)}</td>
                          {cols.impressions && <td className="num" data-label="Impresiones">{kNum(k.impressions)}</td>}
                          {cols.clicks && <td className="num" data-label="Clics">{kNum(k.clicks)}</td>}
                          {cols.ctr && <td className="num" data-label="CTR">{k.ctr_pct == null ? '—' : fmt.pctText(k.ctr_pct, 2)}</td>}
                          {cols.cpc && <td className="num money" data-label="CPC">{kMoney2(k.cpc_cents, k.currency)}</td>}
                          {cols.sessions && <td className="num" data-label="Sesiones">{kNum(k.sessions)}</td>}
                          {cols.leads && <td className="num" data-label="Leads">{kNum(k.leads)}</td>}
                          {cols.cpl && <td className="num money" data-label="CPL">{kMoney2(k.cpl_cents, k.currency)}</td>}
                          {cols.conversions && <td className="num" data-label="Conversiones">{kNum(k.conversions)}</td>}
                          {cols.cpa && <td className="num money" data-label="CPA">{kMoney2(k.cpa_cents, k.currency)}</td>}
                          {cols.revenue && <td className="num money" data-label="Ventas">{kMoney(k.revenue_cents, k.currency)}</td>}
                          {cols.roas && <td className="num" data-label="ROAS">{kRoas(k.roas)}</td>}
                          {canKpiManage && <td className="actions"><span className="row-actions">
                            <button type="button" className="btn" data-variant="ghost" data-size="icon-xs" aria-label={'Editar ' + lbl('kpiChannel', k.channel) + ' de ' + mLong(k.period)} title="Editar" onClick={e => { e.stopPropagation(); openEdit(k); }}><Icon name="pencil" /></button>
                            <button type="button" className="btn" data-variant="ghost" data-size="icon-xs" aria-label={'Eliminar ' + lbl('kpiChannel', k.channel) + ' de ' + mLong(k.period)} title="Eliminar" onClick={e => { e.stopPropagation(); setToDelete(k); }}><Icon name="trash" /></button>
                          </span></td>}
                        </tr>
                      );
                    })}
                  </tbody>
                ))}
              </table>
            </div>
          </section>
        </div>
      )}

      {draft && <KpiDrawer key={draft.id ?? 'new'} view={view} initial={draft} rows={rows} onClose={() => setDraft(null)} onDelete={k => setToDelete(k)} kMoney2={kMoney2} kRoas={kRoas} />}
      <ConfirmDialog id="rp-del" open={!!toDelete} title="¿Eliminar estos KPIs?" destructive busy={remove.isPending} busyText="Eliminando…" confirm="Eliminar"
        onConfirm={confirmDelete} onCancel={() => setToDelete(null)}>
        {toDelete ? lbl('kpiChannel', toDelete.channel) + ' · ' + mLong(toDelete.period) + ' de ' + (kpiClient?.name || '') + '. No se puede deshacer.' : ''}
      </ConfirmDialog>
    </div>
  );
}
