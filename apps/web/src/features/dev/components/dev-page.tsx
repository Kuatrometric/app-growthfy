// Consola de desarrollo: reportes de error de los usuarios y logs de la app, de TODAS las empresas. Solo para cuentas de app_developer
// (migración 20261102000100_dev_console.sql): la base lo vuelve a validar. La misma pantalla que apps/app/features/dev/; reglas en packages/client/src/dev/model.js.
import { Fragment, useState, type CSSProperties } from 'react';
import { isSubmitShortcut } from '@growthfy/react';
import { LEVELS, LEVEL_CLASS, STATUSES, STATUS_CLASS, contextRest, devStats, errorsOf, filterLogs, filterReports, statusLabel } from '@growthfy/client/dev/model.js';
import { avatarHue, personInitials } from '@growthfy/core/brand.js';
import { prettyJson, reportText } from '@growthfy/core/text.js';
import { ConfirmDialog } from '../../../components/confirm-dialog.tsx';
import { Dialog } from '../../../components/dialog.tsx';
import { Icon } from '../../../components/icon.tsx';
import { ModulePage } from '../../../components/module-page.tsx';
import { useFormat } from '../../../lib/format.ts';
import { useCurrentSession } from '../../../lib/session-context.ts';
import { toast } from '../../../lib/toast.ts';
import { useDev } from '../api/get-dev.ts';
import { clearLogs, explain, updateReport } from '../api/dev-actions.ts';
import type { Log, Report } from '../types.ts';

type Tab = 'reports' | 'logs';
const LEVEL = LEVELS as Record<string, string>;
const statusCls = (s: string | undefined) => (STATUS_CLASS as Record<string, string>)[s ?? ''] ?? '';
const levelCls = (l: string) => (LEVEL_CLASS as Record<string, string>)[l] ?? '';
const when = (ts: string | undefined) => (ts ? new Date(ts).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '');

export function DevPage() {
  const session = useCurrentSession();
  const isDev = !!session.isDev;
  const { fmt } = useFormat();
  const query = useDev(isDev);
  const [tab, setTab] = useState<Tab>('reports');
  const [status, setStatus] = useState('open');
  const [level, setLevel] = useState('all');
  const [q, setQ] = useState('');
  const [openLog, setOpenLog] = useState<Log['id'] | null>(null);
  const [cur, setCur] = useState<string | null>(null);
  const [clear, setClear] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);

  if (!isDev) {
    return (
      <ModulePage id="dev">
        <div className="empty-state" data-kind="denied"><span className="ic"><Icon name="lock" /></span><strong>La consola es solo para cuentas de desarrollo</strong>
          <span className="muted small">Si necesitás reportar un error, usá tu menú → «Reportar un error».</span></div>
      </ModulePage>
    );
  }
  const data = query.data;
  const reports = data?.reports ?? [], logs = data?.logs ?? [];
  const stats = devStats(reports, logs) as { new: number; in_progress: number; resolved: number; errors24: number; users24: number };
  const shownReports = filterReports(reports, status, q) as Report[];
  const shownLogs = filterLogs(logs, level, q) as Log[];
  const error = query.error ? explain(query.error) : '';
  const current = cur ? reports.find(r => r.id === cur) ?? null : null;
  const go = (t: Tab, patch: () => void) => { setTab(t); patch(); };

  const doClear = async () => {
    if (clear == null) return;
    setBusy(true);
    try { const n = await clearLogs(clear); toast('success', n ? fmt.plural(n, 'log borrado', 'logs borrados') : 'No había logs para borrar'); }
    catch (e) { toast('error', 'No se pudieron borrar los logs', explain(e)); }
    setBusy(false); setClear(null);
  };

  return (
    <ModulePage id="dev">
      <div className="page-head"><div><h1>Consola de desarrollo</h1><p className="muted small">Reportes y errores de todas las empresas. Solo para cuentas de desarrollo.</p></div></div>
      {error && <div className="alert" data-variant="destructive" role="alert"><Icon name="alert" /><section><p>{'No se pudo cargar la consola: ' + error}</p>
        <button type="button" className="btn mt-sm" data-variant="outline" data-size="sm" onClick={() => void query.refetch()}>Reintentar</button></section></div>}

      {data && (
        <div className="stats">
          <button type="button" className="stat" aria-pressed={tab === 'reports' && status === 'new'} onClick={() => go('reports', () => setStatus('new'))}>
            <span className="stat-label"><Icon name="bug" className="i sm warning" />Nuevos</span><span className="stat-value">{stats.new}</span></button>
          <button type="button" className="stat" aria-pressed={tab === 'reports' && status === 'in_progress'} onClick={() => go('reports', () => setStatus('in_progress'))}>
            <span className="stat-label"><Icon name="st-in_progress" className="i sm st-in_progress" />En curso</span><span className="stat-value">{stats.in_progress}</span></button>
          <button type="button" className="stat" aria-pressed={tab === 'reports' && status === 'resolved'} onClick={() => go('reports', () => setStatus('resolved'))}>
            <span className="stat-label"><Icon name="st-done" className="i sm st-done" />Resueltos</span><span className="stat-value">{stats.resolved}</span></button>
          <button type="button" className="stat" aria-pressed={tab === 'logs' && level === 'error'} onClick={() => go('logs', () => setLevel('error'))}>
            <span className="stat-label"><Icon name="alert" className="i sm danger" />Errores 24 h</span><span className="stat-value">{stats.errors24}</span>
            <span className="stat-foot">{fmt.plural(stats.users24, 'usuario afectado', 'usuarios afectados')}</span></button>
        </div>
      )}

      <div className="cl-tabs page-tabs" role="tablist" aria-label="Secciones de la consola">
        <button type="button" role="tab" aria-selected={tab === 'reports'} onClick={() => setTab('reports')}>Reportes {data && reports.length > 0 && <span className="tab-count">{reports.length}</span>}</button>
        <button type="button" role="tab" aria-selected={tab === 'logs'} onClick={() => setTab('logs')}>Logs {data && logs.length > 0 && <span className="tab-count">{logs.length}</span>}</button>
      </div>

      {query.isPending && <div className="grid-cards" aria-busy="true" aria-label="Cargando la consola">{[1, 2, 3].map(k => <div key={k} className="skeleton h4" />)}</div>}

      {data && tab === 'reports' && (
        <div className="stack">
          <div className="toolbar">
            <label className="search-field"><span className="sr-only">Buscar reporte</span><Icon name="search" />
              <input className="input" type="search" placeholder="Texto, persona o empresa…" value={q} onChange={e => setQ(e.target.value)} onKeyDown={e => { if (e.key === 'Escape') { setQ(''); e.currentTarget.blur(); } }} /></label>
            <select className="select sm" aria-label="Estado" value={status} onChange={e => setStatus(e.target.value)}>
              <option value="open">Abiertos</option>{(STATUSES as [string, string][]).map(([id, label]) => <option key={id} value={id}>{label}</option>)}<option value="all">Todos</option></select>
            <span className="grow" /><span className="muted xs">{fmt.num(shownReports.length, 0) + ' de ' + fmt.plural(reports.length, 'reporte', 'reportes')}</span>
          </div>
          {shownReports.length > 0 ? (
            <div className="list-wrap">
              <table className="tbl" aria-label="Reportes">
                <thead><tr><th>Reporte</th><th className="hide-sm">Quién</th><th>Estado</th><th className="hide-sm">Cuándo</th></tr></thead>
                <tbody>
                  {shownReports.map(r => {
                    const errs = errorsOf(r) as unknown[];
                    return (
                      <tr key={r.id} tabIndex={0} onClick={() => setCur(r.id)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); setCur(r.id); } }}>
                        <td><div className="t-title clamp-2">{r.message}</div>
                          <div className="t-sub"><span>{r.context?.module || r.page || 'sin pantalla'}</span>{errs.length > 0 && <span>{' · ' + fmt.plural(errs.length, 'error adjunto', 'errores adjuntos')}</span>}</div></td>
                        <td className="hide-sm"><div>{r.reporter_name || r.reporter_email || '—'}</div><div className="t-sub">{r.tenant_name || 'sin empresa'}</div></td>
                        <td><span className={'badge ' + statusCls(r.status)} data-variant="outline">{statusLabel(r.status)}</span></td>
                        <td className="hide-sm muted nowrap" title={when(r.created_at)}>{fmt.relTime(r.created_at)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="empty-state"><span className="ic"><Icon name="inbox" /></span><strong>{reports.length ? 'No hay reportes con este filtro' : 'Todavía no llegó ningún reporte'}</strong>
              {!reports.length && <span className="muted small">Los usuarios reportan desde su menú → «Reportar un error».</span>}</div>
          )}
        </div>
      )}

      {data && tab === 'logs' && (
        <div className="stack">
          <div className="toolbar">
            <label className="search-field"><span className="sr-only">Buscar en los logs</span><Icon name="search" />
              <input className="input" type="search" placeholder="Mensaje, pantalla, persona…" value={q} onChange={e => setQ(e.target.value)} onKeyDown={e => { if (e.key === 'Escape') { setQ(''); e.currentTarget.blur(); } }} /></label>
            <div className="segmented" role="group" aria-label="Nivel">
              {([['all', 'Todo', undefined], ['error', 'Errores', 'danger'], ['warn', 'Avisos', 'warning'], ['info', 'Info', 'info']] as const).map(([id, label, tone]) => (
                <button key={id} type="button" data-tone={tone} aria-pressed={level === id} onClick={() => setLevel(id)}>{label}</button>
              ))}
            </div>
            <span className="grow" />
            <button type="button" className="btn" data-variant="outline" data-size="sm" disabled={busy || !logs.length} onClick={() => setClear(7)}>Borrar &gt; 7 días</button>
            <button type="button" className="btn" data-variant="ghost" data-size="sm" disabled={busy || !logs.length} onClick={() => setClear(0)}><Icon name="trash" />Vaciar</button>
          </div>
          <p className="muted xs">Se registran solos los errores de JavaScript y los mensajes de error que ve el usuario. Se guardan 30 días; acá se muestran los últimos 300.</p>
          {shownLogs.length > 0 ? (
            <div className="list-wrap">
              <table className="tbl" aria-label="Logs">
                <thead><tr><th className="nowrap">Cuándo</th><th>Nivel</th><th>Mensaje</th><th className="hide-sm">Quién</th></tr></thead>
                <tbody>
                  {shownLogs.map(l => (
                    <Fragment key={l.id}>
                      <tr tabIndex={0} aria-expanded={openLog === l.id} onClick={() => setOpenLog(openLog === l.id ? null : l.id)}
                        onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); setOpenLog(openLog === l.id ? null : l.id); } }}>
                        <td className="muted nowrap mono xs" title={new Date(l.created_at).toLocaleString()}>{when(l.created_at)}</td>
                        <td><span className={'badge ' + levelCls(l.level)} data-variant="outline">{LEVEL[l.level] || l.level}</span></td>
                        <td><div className={'mono xs break' + (openLog === l.id ? '' : ' clamp-2')}>{l.message}</div>
                          <div className="t-sub"><span>{l.source}</span>{l.page && <span>{' · ' + l.page}</span>}</div></td>
                        <td className="hide-sm"><div>{l.user_name || '—'}</div><div className="t-sub">{l.tenant_name || ''}</div></td>
                      </tr>
                      {openLog === l.id && <tr className="log-detail"><td colSpan={4}><pre className="code-block">{prettyJson(l.detail)}</pre></td></tr>}
                    </Fragment>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="empty-state"><span className="ic"><Icon name="terminal" /></span><strong>{logs.length ? 'No hay logs con este filtro' : 'No hay logs registrados'}</strong></div>
          )}
        </div>
      )}

      {current && <ReportDrawer key={current.id + ':' + current.status + ':' + (current.dev_note ?? '')} report={current} onClose={() => setCur(null)} />}
      <ConfirmDialog id="dev-clear" open={clear != null} destructive busy={busy} busyText="Borrando…" confirm={clear ? 'Borrar' : 'Vaciar'} onCancel={() => setClear(null)} onConfirm={() => void doClear()}
        title={clear ? `¿Borrar los logs de hace más de ${clear} días?` : '¿Borrar TODOS los logs?'}>No se puede deshacer.</ConfirmDialog>
    </ModulePage>
  );
}

function ReportDrawer({ report: r, onClose }: { report: Report; onClose: () => void }) {
  const [edit, setEdit] = useState({ status: r.status, note: r.dev_note || '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [discard, setDiscard] = useState(false);
  const dirty = edit.status !== r.status || edit.note.trim() !== (r.dev_note || '');
  const requestClose = () => { if (busy) return; if (dirty) setDiscard(true); else onClose(); };
  const save = async () => {
    if (busy || !dirty) return;
    setBusy(true); setError('');
    try { const row = await updateReport(r.id, edit.status, edit.note.trim()); toast('success', 'Reporte actualizado', statusLabel(row.status)); }
    catch (e) { const t = explain(e); setError(t); toast('error', 'No se pudo actualizar el reporte', t); }
    setBusy(false);
  };
  const copy = () => { void navigator.clipboard?.writeText(reportText(r)).then(() => toast('success', 'Copiado', 'El reporte quedó en el portapapeles.'), () => toast('error', 'No se pudo copiar')); };
  const errs = errorsOf(r) as { level: string; message: string; page?: string; at?: string }[];
  const who = r.reporter_name || r.reporter_email || '';
  return (
    <>
      <Dialog open onRequestClose={requestClose} className="drawer" side="right" labelledBy="dev-drawer-title">
        <article>
          <header>
            <div className="row xs muted">
              <Icon name="bug" className="i sm" /><span id="dev-drawer-title">Reporte</span>
              <span className={'badge ' + statusCls(r.status)} data-variant="outline">{statusLabel(r.status)}</span>
              <span className="grow" />
              <button type="button" className="btn" data-variant="ghost" data-size="icon-sm" aria-label="Copiar reporte" title="Copiar reporte" onClick={copy}><Icon name="file" /></button>
              <button type="button" className="btn" data-variant="ghost" data-size="icon-sm" aria-label="Cerrar" onClick={requestClose}><Icon name="x" /></button>
            </div>
          </header>
          <section className="drawer-body">
            <div className="stack-lg">
              <div className="stack-sm">
                <p className="pre-wrap">{r.message}</p>
                <div className="row xs muted">
                  <span className="av lg" style={{ '--h': avatarHue(r.auth_user_id || r.reporter_email) } as CSSProperties} aria-hidden="true">{personInitials(who)}</span>
                  <div><div><strong>{r.reporter_name || '—'}</strong> · <span>{r.reporter_email}</span></div>
                    <div>{(r.tenant_name || 'sin empresa') + ' · ' + when(r.created_at) + (r.context?.module ? ' · en ' + r.context.module : '')}</div></div>
                </div>
              </div>
              <form className="stack-sm form-box" onSubmit={e => { e.preventDefault(); void save(); }}>
                <div className="field"><label className="label" htmlFor="dev-status">Estado</label>
                  <select className="select" id="dev-status" value={edit.status} onChange={e => setEdit({ ...edit, status: e.target.value })}>
                    {(STATUSES as [string, string][]).map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></div>
                <div className="field"><label className="label" htmlFor="dev-note">Nota interna</label>
                  <textarea className="textarea" id="dev-note" rows={3} maxLength={4000} placeholder="Qué encontraste, qué falta, en qué commit se arregló…" value={edit.note}
                    onChange={e => setEdit({ ...edit, note: e.target.value })} onKeyDown={e => { if (isSubmitShortcut(e)) { e.preventDefault(); void save(); } }} /></div>
                <div className="row end"><span className={'form-summary' + (error ? '' : ' muted')} role={error ? 'alert' : undefined}>{error || (dirty ? 'Hay cambios sin guardar' : 'Sin cambios')}</span>
                  <button type="submit" className="btn" data-size="sm" disabled={busy || !dirty}>{busy ? 'Guardando…' : 'Guardar'}</button></div>
              </form>
              {errs.length > 0 && (
                <div className="stack-sm"><strong className="small">Últimos errores antes del reporte</strong>
                  <div className="mini-list">
                    {errs.map((e, i) => (
                      <div key={i} className="mini-row">
                        <span className={'badge ' + levelCls(e.level)} data-variant="outline">{LEVEL[e.level] || e.level}</span>
                        <span className="grow mono xs break">{e.message}</span>
                        <span className="muted xs nowrap">{(e.page ? e.page + ' · ' : '') + when(e.at)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              <div className="stack-sm"><strong className="small">Contexto</strong><pre className="code-block">{prettyJson(contextRest(r))}</pre></div>
              <p className="muted xs mono">{'id ' + r.id}</p>
            </div>
          </section>
        </article>
      </Dialog>
      <ConfirmDialog id="dev-discard" open={discard} title="¿Descartar los cambios?" confirm="Descartar cambios" cancel="Seguir editando" destructive
        onConfirm={onClose} onCancel={() => setDiscard(false)}>El estado y la nota que cambiaste se pierden.</ConfirmDialog>
    </>
  );
}
