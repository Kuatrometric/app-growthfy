// Pestañas de la ficha que muestran el trabajo y la plata del cliente: resumen (con el link del portal), estrategia, proyectos con su consumo,
// rentabilidad y facturación. Proyectos, Facturación y Estrategia todavía viven en la app de Alpine: los links van ahí.
import { useState } from 'react';
import { INV_CLASS, projectBurn, projectDelivery } from '@growthfy/client/clients/model.js';
import * as A from '@growthfy/core/agency.js';
import { PACE_TEXT } from '@growthfy/core/labels.js';
import { shareUrl } from '@growthfy/core/share.js';
import { brandGuide, missingSections, strategyCompleteness } from '@growthfy/core/strategy.js';
import { telHref, waLink } from '@growthfy/core/text.js';
import { Icon } from '../../../components/icon.tsx';
import { demo } from '../../../lib/env.ts';
import { alpineHref } from '../../../lib/screens.ts';
import { toast } from '../../../lib/toast.ts';
import { usePortal, useStrategy, useWork } from '../api/get-clients.ts';
import { explain, explainPortal } from '../api/client-actions.ts';
import type { BrandGuide, Burn, ClientsData, Delivery, Invoice, Row } from '../types.ts';
import { ErrorAlert, Panel, type Common } from './people-tabs.tsx';
import { hueStyle, initials, lbl } from './view.ts';

type WithClient = Common & { hidden: boolean; current: Row };

// ---------------------------------------------------------------- resumen y portal
export function SummaryTab({ view, actions, detail, canEdit, ask, hidden, current, onEdit }: WithClient & { onEdit: () => void }) {
  const { fmt } = view;
  const tid = (view.session.tenant as { id: string }).id;
  const portal = usePortal(tid, current.id, view.canPortal);
  const link = portal.data ?? null;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const contacts = (detail?.contacts ?? []).slice().sort((a, b) => Number(b.is_primary) - Number(a.is_primary));
  const primary = contacts.find(x => x.is_primary) ?? null;
  const items = detail?.items ?? [];
  const done = items.filter(i => i.done_at).length;
  const agency = (view.session.tenant as { name?: string }).name || 'la agencia';
  const url = link ? shareUrl(link.token, { demo }) as string : '';
  const message = `Hola${primary ? ' ' + primary.name.split(/\s+/)[0] : ''}! Te comparto el portal de ${current.name} con ${agency}: ahí ves el trabajo del mes, los contenidos para aprobar, las facturas y los resultados. ${url}`;
  const wa = ((primary?.whatsapp && waLink(primary.phone)) || 'https://wa.me/') + '?text=' + encodeURIComponent(message);
  const mail = 'mailto:' + encodeURIComponent(primary?.email || '') + '?subject=' + encodeURIComponent('Tu portal con ' + agency) + '&body=' + encodeURIComponent(message);
  const portalError = error || (portal.error ? explainPortal(portal.error) : '');

  const portalRun = async (fn: () => Promise<unknown>, ok: string, okDetail = '') => {
    if (busy) return;
    setBusy(true); setError('');
    try { await fn(); toast('success', ok, okDetail); } catch (e) { setError(explainPortal(e)); }
    setBusy(false);
  };
  const copy = async () => {
    try { await navigator.clipboard.writeText(url); toast('success', 'Link copiado', 'Pegalo en WhatsApp o en un mail.'); }
    catch { (document.getElementById('cl-portal-url') as HTMLInputElement | null)?.select(); toast('info', 'Copialo a mano', 'Quedó seleccionado: usá Ctrl+C (o ⌘C).'); }
  };

  return (
    <Panel id="resumen" hidden={hidden} className="stack-lg">
      <div className="stack-md">
        <div className="drawer-stats cl-dstats">
          {view.canFees && <div><b className="money">{current.fees.length ? view.moneyText(current.fees) : '—'}</b><span>Fee mensual</span></div>}
          {view.canBilling && <div className={current.bal.overdueCount ? 'danger' : undefined}><b className="money">{current.bal.open.length ? view.moneyText(current.bal.open) : 'Al día'}</b>
            <span>{current.bal.overdueCount ? 'Saldo · ' + fmt.plural(current.bal.overdueCount, 'vencida', 'vencidas') : 'Saldo abierto'}</span></div>}
          <div><b>{detail ? (items.length ? done + '/' + items.length : '—') : '…'}</b><span>Onboarding</span></div>
        </div>
        {primary && (
          <div className="mini-list">
            <div className="mini-row cl-primary">
              <span className="av" style={hueStyle(primary.id)} aria-hidden="true">{initials(primary.name)}</span>
              <div className="grow cl-min0"><div className="small"><strong>{primary.name}</strong> <span className="muted">{primary.role ? '· ' + primary.role : ''}</span></div>
                <div className="muted xs">Contacto principal</div></div>
              {primary.email && <a className="btn" data-variant="ghost" data-size="icon-sm" href={'mailto:' + primary.email} aria-label={'Escribir a ' + primary.email} title={primary.email}><Icon name="mail" /></a>}
              {primary.phone && <a className="btn" data-variant="ghost" data-size="icon-sm" href={telHref(primary.phone)} aria-label={'Llamar al ' + primary.phone} title={primary.phone}><Icon name="phone" /></a>}
              {primary.whatsapp && waLink(primary.phone) && <a className="btn" data-variant="ghost" data-size="icon-sm" href={waLink(primary.phone)} target="_blank" rel="noopener noreferrer" aria-label={'WhatsApp a ' + primary.name} title="WhatsApp"><Icon name="message" /></a>}
            </div>
          </div>
        )}
        <div className="stack-xs">
          <div className="row small"><strong className="grow">Ficha</strong>
            <button type="button" className="btn" data-variant="ghost" data-size="sm" onClick={onEdit}>{canEdit && <Icon name="pencil" className="i sm" />}<span>{canEdit ? 'Editar datos' : 'Ver todos los datos'}</span></button></div>
          <dl className="cl-doc cl-doc-sm">
            <div><dt>Razón social</dt><dd>{current.legal_name || '—'}</dd></div>
            <div><dt>CUIT</dt><dd className="tnum">{current.cuit ? A.fmtCuit(current.cuit) : '—'}</dd></div>
            <div><dt>Condición fiscal</dt><dd>{lbl('taxCondition', current.tax_condition)}</dd></div>
            <div><dt>Responsable</dt><dd>{view.memberName(current.owner_id) || 'Sin asignar'}</dd></div>
            <div><dt>Cliente desde</dt><dd>{current.started_on ? fmt.fmtLong(current.started_on) : '—'}</dd></div>
            <div><dt>{view.canFees || view.canBilling ? 'Facturación en' : 'Moneda'}</dt><dd>{current.currency}</dd></div>
          </dl>
        </div>
        {view.canPortal && (
          <div className="mini-list form-box cl-portal">
            <div className="row small"><Icon name="share" /><strong className="grow">Portal del cliente</strong>
              {link && <span className="muted xs">{link.view_count ? fmt.plural(link.view_count, 'visita', 'visitas') + (link.last_viewed_at ? ' · última ' + fmt.relTime(link.last_viewed_at) : '') : 'Todavía no lo abrió'}</span>}</div>
            <p className="muted xs">Un link privado, sin usuario ni contraseña: ve el trabajo del mes, los contenidos para aprobar, sus facturas y los resultados. Nunca costos ni horas por persona.</p>
            {portal.isPending && !portalError && <div className="stack-xs"><div className="skeleton row" /></div>}
            {portal.isSuccess && !link && !portalError && (
              <div className="row gap-sm wrap">
                <button type="button" className="btn" data-variant="outline" data-size="sm" disabled={busy || !!current.archived_at}
                  onClick={() => void portalRun(() => actions.createPortal(current.id, 'Portal de ' + current.name), 'Link del portal creado', 'Copialo y mandáselo al cliente.')}>
                  <Icon name="link" /><span>{busy ? 'Creando…' : 'Crear link del portal'}</span></button>
                {current.archived_at && <span className="muted xs">Restauralo para crear el portal.</span>}
              </div>
            )}
            {link && (
              <div className="stack-sm">
                <div className="row gap-sm"><input className="input grow mono xs" id="cl-portal-url" readOnly value={url} aria-label="Link del portal del cliente" onFocus={e => e.target.select()} />
                  <button type="button" className="btn" data-variant="outline" data-size="icon" aria-label="Copiar el link" title="Copiar" onClick={() => void copy()}><Icon name="copy" /></button></div>
                <div className="row wrap gap-sm">
                  <a className="btn" data-variant="outline" data-size="sm" href={url} target="_blank" rel="noopener noreferrer"><Icon name="eye" />Abrir como lo ve el cliente</a>
                  <a className="btn" data-variant="ghost" data-size="sm" href={wa} target="_blank" rel="noopener noreferrer"><Icon name="message" />WhatsApp</a>
                  <a className="btn" data-variant="ghost" data-size="sm" href={mail}><Icon name="mail" />Email</a>
                </div>
                {canEdit && (
                  <div className="row wrap gap-sm">
                    <button type="button" className="btn" data-variant="ghost" data-size="sm" disabled={busy}
                      onClick={() => ask({ title: '¿Generar un link nuevo?', desc: 'El link actual deja de funcionar. Vas a tener que mandarle el nuevo al cliente.', label: 'Generar link nuevo',
                        run: () => portalRun(() => actions.regeneratePortal(current.id, 'Portal de ' + current.name, link.id), 'Link nuevo generado', 'El anterior ya no funciona.') })}><Icon name="refresh" />Generar link nuevo</button>
                    <button type="button" className="btn" data-variant="ghost" data-size="sm" disabled={busy}
                      onClick={() => ask({ title: '¿Desactivar el link del portal?', desc: 'El cliente ya no va a poder entrar con este link. Podés crear uno nuevo cuando quieras.', label: 'Desactivar',
                        run: () => portalRun(() => actions.revokePortal(link.id), 'Link desactivado') })}><Icon name="lock" />Desactivar</button>
                  </div>
                )}
              </div>
            )}
            <ErrorAlert text={portalError} />
          </div>
        )}
        {view.canReports && <div><a className="btn" data-variant="outline" data-size="sm" href={view.link('reports', { params: { tab: 'kpis', client: current.id } })}><Icon name="bar-chart" />KPIs de performance</a></div>}
      </div>
    </Panel>
  );
}

// ---------------------------------------------------------------- estrategia (resumen; se edita en Estrategia)
const STRAT_LABEL: Record<string, string> = { draft: 'Borrador', in_review: 'Enviada al cliente', approved: 'Aprobada' };
const STRAT_CLASS: Record<string, string> = { in_review: 'warn', approved: 'ok' };

export function StrategyTab({ view, hidden, current }: WithClient) {
  const { fmt } = view;
  const tid = (view.session.tenant as { id: string }).id;
  const q = useStrategy(tid, current.id, true);
  const s = q.data ?? null;
  const error = q.error ? (explain(q.error, '20261106000100_strategy')) : '';
  const loaded = q.isSuccess || !!q.error;
  const guide = brandGuide(s) as BrandGuide | null;
  const pct = s ? strategyCompleteness(s) as number : 0;
  const missing = missingSections(s) as string[];
  return (
    <Panel id="estrategia" hidden={hidden}>
      <div className="mini-list form-box cl-strat">
        <div className="row small"><Icon name="target" /><strong className="grow">Estrategia</strong>
          {loaded && !error && <span className={'badge ' + (STRAT_CLASS[s?.status ?? ''] ?? '')} data-variant="outline">{STRAT_LABEL[s?.status ?? ''] ?? 'Sin estrategia'}</span>}</div>
        {!loaded && <div className="stack-xs"><div className="skeleton line" /></div>}
        {loaded && s && (
          <div className="stack-xs">
            <div className="row gap-sm xs"><div className="progress grow cl-strat-bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label="Completitud de la estrategia"><span style={{ width: pct + '%' }} /></div>
              <span className="tnum">{pct + ' %'}</span></div>
            <span className="muted xs">{(missing.length ? 'Falta: ' + missing.join(', ') : 'Todas las secciones completas') + ' · versión ' + s.version + ' · ' + fmt.relTime(s.updated_at)}</span>
          </div>
        )}
        {loaded && !s && !error && <p className="muted xs">Todavía no tiene estrategia: el tono, la identidad visual y los pilares con los que trabaja el equipo de contenidos.</p>}
        {error && <p className="xs danger">{error}</p>}
        <div className="row wrap gap-sm">
          {(s || (!current.archived_at && view.canStrategyEdit)) && (
            <a className="btn" data-variant="outline" data-size="sm" href={alpineHref('estrategia/' + encodeURIComponent(current.id) + '?from=clients', view.persona)}><Icon name="target" /><span>{s ? 'Abrir estrategia' : 'Crear estrategia'}</span></a>
          )}
          <a className="link-btn link-u xs" href={alpineHref('estrategia', view.persona)}>Ver las estrategias de todos los clientes</a>
        </div>
      </div>
      {loaded && guide && !guide.empty && (
        <dl className="cl-guide">
          {guide.tone && <div><dt>Tono</dt><dd>{guide.tone}</dd></div>}
          {guide.colors.length > 0 && <div><dt>Colores</dt><dd className="cl-guide-colors">
            {guide.colors.map(c => <span key={c.hex + c.name} className="cl-guide-color"><i style={{ background: c.hex }} aria-hidden="true" /><span className="mono xs">{c.hex}</span>{c.name && <span className="muted xs">{c.name}</span>}</span>)}</dd></div>}
          {guide.fonts.length > 0 && <div><dt>Tipografías</dt><dd>{guide.fonts.map(f => f.name + (f.usage ? ' (' + f.usage + ')' : '')).join(' · ')}</dd></div>}
          {guide.pillars.length > 0 && <div><dt>Pilares de contenido</dt><dd>{guide.pillars.map(p => p.name + (p.share_pct ? ' ' + p.share_pct + ' %' : '')).join(' · ')}</dd></div>}
          {guide.dos.length > 0 && <div><dt>Qué sí</dt><dd><ul className="cl-guide-list">{guide.dos.slice(0, 4).map(x => <li key={x}>{x}</li>)}</ul></dd></div>}
          {guide.donts.length > 0 && <div><dt>Qué no</dt><dd><ul className="cl-guide-list">{guide.donts.slice(0, 4).map(x => <li key={x}>{x}</li>)}</ul></dd></div>}
        </dl>
      )}
    </Panel>
  );
}

// ---------------------------------------------------------------- proyectos y consumo
type WorkProps = WithClient & { wanted: boolean; data: ClientsData };
const ORDER: Record<string, number> = { active: 0, paused: 1, done: 2, cancelled: 3 };

export function ProjectsTab({ view, hidden, current, wanted, data }: WorkProps) {
  const { fmt, today, hoursOn, alertCfg } = view;
  const work = useWork(view.session, current.id, data.projects, wanted);
  const w = work.data;
  const workError = work.error ? explain(work.error) : '';
  const isMonthly = (p: { kind: string }) => p.kind === 'retainer';
  const burns = data.projects.filter(p => p.client_id === current.id && !p.archived_at)
    .sort((a, b) => (Number(b.kind === 'retainer') - Number(a.kind === 'retainer')) || (ORDER[a.status] ?? 9) - (ORDER[b.status] ?? 9) || a.name.localeCompare(b.name, 'es'))
    .map(p => ({ ...p,
      burn: hoursOn && w && ['active', 'paused'].includes(p.status) ? projectBurn(p, w.entries, data.fees, today, { warnPct: alertCfg.burn_warn_pct ?? 80, critPct: alertCfg.burn_crit_pct ?? 100 }) as Burn | null : null,
      dl: !hoursOn && w && ['active', 'paused'].includes(p.status) ? projectDelivery(p, w.deliverables, w.logs, today) as Delivery | null : null,
      fee: p.kind === 'retainer' ? A.feeFor(p, view.period, data.fees) as number : Number(p.fee_cents) || 0 }));
  const width = (b: Burn) => (Number.isFinite(b.pct) ? Math.min(100, Math.max(0, b.pct)) : 100);
  const burnText = (b: Burn) => (!b.total ? (b.used ? fmt.fmtHours(b.used) + ' h cargadas, sin horas incluidas' : 'Sin presupuesto de horas')
    : fmt.fmtHours(b.used) + ' de ' + fmt.fmtHours(b.total) + ' h · ' + fmt.pctText(b.pct, 0));

  return (
    <Panel id="proyectos" hidden={hidden}>
      <div className="row small"><strong className="grow">Proyectos mensuales y puntuales</strong>
        {view.canNewProject && !current.archived_at && <a className="btn" data-variant="outline" data-size="sm" href={view.link('projects', { act: 'openCreate', args: { client_id: current.id } })}><Icon name="plus" />Nuevo proyecto</a>}</div>
      {workError && (
        <div className="alert" data-variant="destructive" role="alert"><Icon name="alert" />
          <section><p><span>{(hoursOn ? 'No se pudieron cargar las horas: ' : 'No se pudo cargar el avance de los proyectos: ') + workError}</span> <button type="button" className="link-btn link-u" onClick={() => void work.refetch()}>Reintentar</button></p></section></div>
      )}
      {burns.length > 0 && (
        <div className="stack-sm">
          {burns.map(p => (
            <a key={p.id} className="cl-proj" href={view.link('projects', { open: p.id })} aria-label={'Abrir el proyecto ' + p.name}>
              <div className="row gap-sm">
                <Icon name={p.kind === 'retainer' ? 'repeat' : 'briefcase'} className="i muted" />
                <strong className="grow small cl-ellipsis">{p.name}</strong>
                <span className={'badge' + (p.status !== 'active' ? ' muted' : '')} data-variant="outline">{p.status === 'active' ? lbl('projectKind', p.kind) : lbl('projectStatus', p.status)}</span>
              </div>
              <div className="row xs muted gap-sm wrap">
                {!!p.fee && view.canFees && <span className="money">{fmt.fmtCentsShort(p.fee, p.currency) + (isMonthly(p) ? ' por mes' : ' en total')}</span>}
                {p.kind === 'one_off' && p.pricing !== 'fixed' && <span>{lbl('pricing', p.pricing)}</span>}
                {p.end_on && <span>{(isMonthly(p) ? 'Contrato hasta ' : 'Entrega ') + fmt.fmtShort(p.end_on)}</span>}
              </div>
              {p.burn && (
                <div className={'stack-2xs pace-' + p.burn.pace}>
                  <div className="burn" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(width(p.burn))} aria-label={(isMonthly(p) ? 'Consumo del mes' : 'Consumo del presupuesto') + ' de ' + p.name}>
                    <span style={{ width: width(p.burn) + '%' }} />{p.burn.elapsed != null && <i style={{ left: p.burn.elapsed + '%' }} title={(isMonthly(p) ? 'Mes transcurrido: ' : 'Plazo transcurrido: ') + fmt.pctText(p.burn.elapsed, 0)} />}</div>
                  <div className="row xs gap-sm"><span className="pace-dot" aria-hidden="true" /><span className="pace-text">{(PACE_TEXT as Record<string, string>)[p.burn.pace] ?? ''}</span>
                    <span className="muted grow">{burnText(p.burn)}</span>
                    {!!p.burn.rollover && <span className="muted">{'+' + fmt.fmtHours(p.burn.rollover) + ' h de arrastre'}</span>}</div>
                </div>
              )}
              {p.dl && p.dl.planned > 0 && (
                <div className={'stack-2xs pace-' + p.dl.tone}>
                  <div className="burn" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(p.dl.pct)} aria-label={(isMonthly(p) ? 'Entregables del mes' : 'Entregables') + ' de ' + p.name}>
                    <span style={{ width: p.dl.pct + '%' }} />{p.dl.elapsed != null && <i style={{ left: (p.dl.elapsed || 0) + '%' }} title={(isMonthly(p) ? 'Mes transcurrido: ' : 'Plazo transcurrido: ') + fmt.pctText(p.dl.elapsed || 0, 0)} />}</div>
                  <div className="row xs gap-sm"><span className="pace-dot" aria-hidden="true" /><span className="pace-text">{p.dl.label}</span>
                    <span className="muted grow">{p.dl.done + ' de ' + fmt.plural(p.dl.planned, 'entregable', 'entregables') + (isMonthly(p) ? ' este mes' : '') + ' · ' + fmt.pctText(p.dl.pct, 0)}</span></div>
                </div>
              )}
              {p.dl && !p.dl.planned && <span className="muted xs">Sin entregables definidos</span>}
              {!p.burn && !p.dl && work.isFetching && ['active', 'paused'].includes(p.status) && <div className="skeleton line" />}
            </a>
          ))}
        </div>
      )}
      {burns.some(p => p.kind === 'retainer' && p.burn) && <p className="muted xs">La barra es el consumo de horas del mes; la marca vertical, cuánto del mes pasó.</p>}
      {burns.some(p => p.kind === 'retainer' && p.dl?.planned) && <p className="muted xs">La barra es lo entregado del mes sobre lo pactado; la marca vertical, cuánto del mes pasó.</p>}
      {!burns.length && (
        <div className="empty-state compact"><span className="ic"><Icon name="briefcase" /></span><strong>Sin proyectos todavía</strong>
          {view.canNewProject && <span>{hoursOn ? 'Creá un proyecto mensual o uno puntual para empezar a cargar horas.' : 'Creá un proyecto mensual o uno puntual para seguir su fee y sus entregables.'}</span>}</div>
      )}
    </Panel>
  );
}

// ---------------------------------------------------------------- rentabilidad
export function ProfitTab({ view, hidden, current, wanted, data }: WorkProps) {
  const { fmt, hoursOn } = view;
  const work = useWork(view.session, current.id, data.projects, wanted);
  const profit = work.data?.profit ?? null;
  const error = work.error ? explain(work.error) : work.data?.financeError ? explain(work.data.financeError) : '';
  const ap = profit?.converted ? '≈ ' : '';
  const cur = profit?.currency ?? '';
  const pctOrDash = (v: number | null | undefined) => (v == null ? '—' : fmt.pctText(v, 0));
  const rateText = (c: number | null | undefined) => (c == null ? '—' : fmt.fmtCentsShort(c, cur) + '/h');
  const monthName = (p: string) => {
    try { const t = new Intl.DateTimeFormat(fmt.locale, { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(A.dayNum(p) * 864e5).replace(' de ', ' '); return t.charAt(0).toUpperCase() + t.slice(1); }
    catch { return p.slice(0, 7); }
  };
  return (
    <Panel id="rentabilidad" hidden={hidden}>
      {work.isFetching && !profit && <div className="stack-xs"><div className="skeleton h5" /><div className="skeleton row" /><div className="skeleton row" /></div>}
      {error && (
        <div className="alert" data-variant="destructive" role="alert"><Icon name="alert" />
          <section><p><span>{'No se pudo calcular la rentabilidad. ' + error}</span> <button type="button" className="link-btn link-u" onClick={() => void work.refetch()}>Reintentar</button></p></section></div>
      )}
      {profit && (
        <div className="stack-md">
          {profit.missing.length > 0 && (
            <div className="alert" data-variant="warning" role="alert"><Icon name="alert" />
              <section><p>{A.missingRateText(profit.missing) as string}</p><p>Cargá las cotizaciones en Configuración → Tipos de cambio.</p></section></div>
          )}
          <div className="stack-xs">
            <strong className="small">Últimos 3 meses cerrados <span className="muted">{'· en ' + (cur === 'USD' ? 'dólares (US$)' : cur)}</span></strong>
            <div className={'drawer-stats ' + (hoursOn ? 'cl-dstats4' : 'cl-dstats')}>
              <div><b className="money">{ap + fmt.fmtCentsShort(profit.closed.revenue, cur)}</b><span>Ingreso</span></div>
              <div><b className="money">{ap + fmt.fmtCentsShort(profit.closed.cost, cur)}</b><span>Costo</span></div>
              <div className={profit.closed.margin < 0 ? 'danger' : undefined}><b>{pctOrDash(profit.closed.margin_pct)}</b><span>{'Margen · ' + ap + fmt.fmtCentsShort(profit.closed.margin, cur)}</span></div>
              {hoursOn && <div><b className="money">{ap + rateText(profit.closed.effective_rate)}</b><span>{'Tarifa efectiva · ' + fmt.hoursText(profit.closed.minutes, 0)}</span></div>}
            </div>
          </div>
          <div className="list-wrap">
            <table className="tbl static cl-profit">
              <thead><tr><th>Mes</th><th className="num">Ingreso</th><th className="num hide-sm">Costo</th><th className="num">Margen</th><th className="num">%</th>{hoursOn && <th className="num hide-sm">Tarifa ef.</th>}</tr></thead>
              <tbody>
                {profit.rows.map(r => (
                  <tr key={r.period} className={r.current ? 'cl-partial' : undefined}>
                    <td><span className="cl-month">{monthName(r.period)}</span> {r.current && <span className="badge" data-variant="outline" title="El mes todavía no terminó: se mide a la fecha">a la fecha</span>}
                      <div className="muted xs show-sm">{'Costo ' + fmt.fmtCentsShort(r.cost, cur)}</div></td>
                    <td className="num money">{ap + fmt.fmtCentsShort(r.current ? r.revenue_to_date : r.revenue, cur)}</td>
                    <td className="num money hide-sm" title={hoursOn ? 'Horas: ' + fmt.fmtCentsShort(r.labor, cur) + ' · Gastos: ' + fmt.fmtCentsShort(r.expenses, cur) : undefined}>{ap + fmt.fmtCentsShort(r.cost, cur)}</td>
                    <td className={'num money' + (r.current ? '' : r.margin < 0 ? ' neg' : r.margin > 0 ? ' pos' : '')}>{ap + fmt.fmtCentsShort(r.current ? r.margin_to_date : r.margin, cur)}</td>
                    <td className={'num' + (!r.current && r.margin_pct != null && r.margin_pct < 0 ? ' neg' : '')}>{pctOrDash(r.current ? r.margin_to_date_pct : r.margin_pct)}</td>
                    {hoursOn && <td className="num money hide-sm">{ap + rateText(r.current ? r.rate_to_date : r.effective_rate)}</td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {profit.rows.some(r => r.current) && (
            <p className="muted xs">El mes en curso se mide «a la fecha»: prorratea el fee por lo que pasó del mes y no es comparable con los meses cerrados.
              {profit.converted && <> Los montos con «≈» están convertidos a {cur} con la cotización de cada carga o gasto y la del cierre para el ingreso (<a className="link-u" href={view.link('agency')}>Tipos de cambio</a>).</>}</p>
          )}
          <p className="muted xs">{'Ingreso: fee de los proyectos mensuales y la parte del mes de los puntuales. Costo: ' + (hoursOn ? 'horas cargadas × costo por hora de cada persona, más gastos del cliente' : 'los gastos del cliente y el costo de las horas que ya estaban registradas') + ' (sin la pauta que se le re-factura).'}</p>
          {!profit.any && <div className="empty-state compact"><span className="ic"><Icon name="chart" /></span><strong>Sin ingresos ni costos en estos meses</strong></div>}
        </div>
      )}
    </Panel>
  );
}

// ---------------------------------------------------------------- facturación
export function BillingTab({ view, hidden, current, invoices }: WithClient & { invoices: Invoice[] }) {
  const { fmt, today, grace } = view;
  const list = invoices.filter(i => i.client_id === current.id).map(i => ({ ...i, shown: A.invoiceDisplayStatus(i, today, grace) as string, balance: A.balanceOf(i) as number }))
    .sort((a, b) => String(b.issue_date || b.created_at || '').localeCompare(String(a.issue_date || a.created_at || '')));
  return (
    <Panel id="facturacion" hidden={hidden}>
      <div className="drawer-stats cl-dstats">
        <div><b className="money">{current.bal.open.length ? view.moneyText(current.bal.open) : '$ 0'}</b><span>{current.bal.openCount ? 'Saldo abierto · ' + fmt.plural(current.bal.openCount, 'factura', 'facturas') : 'Sin saldo abierto'}</span></div>
        <div className={current.bal.overdueCount ? 'danger' : undefined}><b className="money">{current.bal.overdue.length ? view.moneyText(current.bal.overdue) : 'Nada vencido'}</b>
          <span>{current.bal.overdueCount ? 'Vencido · ' + fmt.plural(current.bal.overdueCount, 'factura', 'facturas') : 'Al día'}</span></div>
        <div><b>{fmt.num(list.filter(i => i.status !== 'void' && i.status !== 'draft').length, 0)}</b><span>Emitidas</span></div>
      </div>
      <div className="row small"><strong className="grow">{list.length > 8 ? 'Últimas facturas · 8 de ' + list.length : 'Últimas facturas'}</strong>
        {list.length > 0 && <a className="btn" data-variant="ghost" data-size="sm" href={view.link('invoices')}>Ver todas <Icon name="arrow-right" className="i sm" /></a>}
        {view.canInvoice && <a className="btn" data-variant="outline" data-size="sm" href={view.link('invoices', { act: 'openCreate', args: { client_id: current.id } })}><Icon name="plus" />Nueva factura</a>}</div>
      {list.length > 0 && (
        <div className="mini-list">
          {list.slice(0, 8).map(i => (
            <a key={i.id} className="mini-row cl-inv" href={view.link('invoices', { open: i.id })} aria-label={'Abrir la factura ' + (i.number ? 'número ' + i.number : 'en borrador')}>
              <Icon name="receipt" className="i muted" />
              <div className="grow cl-min0"><div className="small"><strong>{i.number ? 'N.º ' + i.number : 'Borrador'}</strong></div>
                <div className="muted xs">{i.issue_date ? 'Emitida ' + fmt.fmtShort(i.issue_date) + (i.due_date ? ' · vence ' + fmt.fmtShort(i.due_date) : '') : 'Sin emitir'}</div></div>
              <div className="cl-inv-amt"><div className="money small">{fmt.fmtCents(i.total_cents, i.currency)}</div>
                {!!i.balance && i.status === 'issued' && i.balance !== i.total_cents && <div className="xs muted money">{'Debe ' + fmt.fmtCentsShort(i.balance, i.currency)}</div>}</div>
              <span className={'badge ' + (INV_CLASS[i.shown] ?? '')} data-variant="outline">{lbl('invoiceStatus', i.shown)}</span>
            </a>
          ))}
        </div>
      )}
      {!list.length && (
        <div className="empty-state compact"><span className="ic"><Icon name="receipt" /></span><strong>Todavía no hay facturas</strong>
          {view.canInvoice && <span>Creá la primera desde acá o desde el proyecto mensual.</span>}</div>
      )}
    </Panel>
  );
}
