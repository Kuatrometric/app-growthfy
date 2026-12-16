// Reportes en React: rango (presets o personalizado), pestañas según permisos (Ingresos y MRR, Clientes, Equipo, Comercial, KPIs de performance)
// y los avisos comunes. El mismo marcado que apps/app/features/reports/reports.html (clases de packages/ui/src/reports.css).
import type { KeyboardEvent } from 'react';
import { Icon } from '../../../components/icon.tsx';
import { missingRateText } from '@growthfy/core/agency.js';
import { ClientsTab } from './clients-tab.tsx';
import { KpisTab } from './kpis-tab.tsx';
import { ErrorAlert } from './parts.tsx';
import { RevenueTab } from './revenue-tab.tsx';
import { SalesTab } from './sales-tab.tsx';
import { TeamTab } from './team-tab.tsx';
import { useReportsView } from './view.ts';

interface Props { tab?: string; kpiClient?: string }

export function ReportsPage({ tab, kpiClient }: Props) {
  const view = useReportsView({ tab, kpiClient });
  const { tabs, activeTab, d, rep, months, canFin, cur } = view;
  const ids = tabs.map(t => t.id);
  const onTabKey = (e: KeyboardEvent, i: number) => {
    const n = ids.length, to = e.key === 'ArrowRight' ? ids[(i + 1) % n] : e.key === 'ArrowLeft' ? ids[(i - 1 + n) % n] : e.key === 'Home' ? ids[0] : e.key === 'End' ? ids[n - 1] : null;
    if (!to) return;
    e.preventDefault(); view.setTab(to);
    requestAnimationFrame(() => document.getElementById('rp-tab-' + to)?.focus());
  };
  const fin = activeTab !== 'kpis';

  return (
    <section className="page rp">
      <div className="page-head">
        <div><h1>Reportes</h1>
          <p className="muted small"><span>{view.rangeLabel}</span>{canFin && fin && <span>{' · en ' + cur + ', sin clientes internos'}</span>}</p></div>
        <div className="rp-range" role="group" aria-label="Período del reporte">
          <div className="segmented rp-presets" role="group" aria-label="Rango">
            {view.presets.map(p => <button key={p.id} type="button" aria-pressed={view.preset === p.id} onClick={() => view.setPreset(p.id)}>{p.label}</button>)}
          </div>
          {view.preset === 'custom' && (
            <div className="rp-custom">
              <label className="sr-only" htmlFor="rp-from">Desde</label>
              <input className="input sm" id="rp-from" type="month" max={view.maxMonth} value={view.range.from.slice(0, 7)} onChange={e => view.setCustom('from', e.target.value)} aria-label="Desde" />
              <span className="muted xs" aria-hidden="true">a</span>
              <label className="sr-only" htmlFor="rp-to">Hasta</label>
              <input className="input sm" id="rp-to" type="month" max={view.maxMonth} value={view.range.to.slice(0, 7)} onChange={e => view.setCustom('to', e.target.value)} aria-label="Hasta" />
            </div>
          )}
        </div>
      </div>

      {tabs.length > 1 && (
        <div className="tabbar rp-tabbar">
          <div className="cl-tabs rp-tabs" role="tablist" aria-label="Secciones del reporte">
            {tabs.map((t, i) => (
              <button key={t.id} type="button" role="tab" id={'rp-tab-' + t.id} aria-selected={activeTab === t.id} tabIndex={activeTab === t.id ? 0 : -1}
                aria-controls="rp-panel" onClick={() => view.setTab(t.id)} onKeyDown={e => onTabKey(e, i)}><Icon name={t.icon} /><span>{t.label}</span></button>
            ))}
          </div>
        </div>
      )}

      <div id="rp-panel" role="tabpanel" aria-labelledby={'rp-tab-' + activeTab} className="rp-panel">
        {!tabs.length && (
          <div className="empty-state"><div className="ic"><Icon name="lock" /></div><strong>No tenés acceso a los reportes</strong>
            <span>Pedile a quien administra la agencia el permiso de finanzas o de reportes.</span></div>
        )}
        {fin && view.repError && <ErrorAlert title="No se pudo cargar el reporte." text={view.repError} onRetry={() => void rep.refetch()} />}
        {fin && d?.missing_fx && (
          <div className="alert" data-variant="warning" role="status"><Icon name="alert" />
            <section><p><span>{missingRateText(months.flatMap(m => m.missing_rates || [])) as string}</span></p>
              {view.canOpen('agency') && <a className="link-btn" href={view.link('agency')}>Cargalo en Agencia</a>}</section></div>
        )}
        {fin && canFin && rep.isPending && (
          <div className="stack-lg" aria-busy="true" aria-label="Cargando el reporte">
            <div className="rp-kpis">{[1, 2, 3, 4].map(i => <div className="rp-kpi" key={i}><div className="skeleton line short" /><div className="skeleton rp-h-kpi" /><div className="skeleton line" /></div>)}</div>
            <div className="rp-grid2"><div className="skeleton panel" /><div className="skeleton panel" /></div>
            <div className="skeleton panel" />
          </div>
        )}
        {activeTab === 'revenue' && d && months.length > 0 && <RevenueTab view={view} />}
        {activeTab === 'clients' && d && <ClientsTab view={view} />}
        {activeTab === 'team' && d && <TeamTab view={view} />}
        {activeTab === 'sales' && d && <SalesTab view={view} />}
        {activeTab === 'kpis' && <KpisTab view={view} />}
      </div>
    </section>
  );
}
