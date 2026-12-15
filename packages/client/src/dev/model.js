// dev: estados, filtros y métricas de la consola de desarrollo. Los usan la pantalla de Alpine (apps/app/features/dev/) y la de React. Sin red.
export const MIGRATION = '20261102000100_dev_console.sql';
export const STATUSES = [['new', 'Nuevo'], ['in_progress', 'En curso'], ['resolved', 'Resuelto'], ['discarded', 'Descartado']];
export const LEVELS = { error: 'Error', warn: 'Aviso', info: 'Info' };
export const STATUS_CLASS = { new: 'warn', in_progress: '', resolved: 'ok', discarded: 'muted' };
export const LEVEL_CLASS = { error: 'bad', warn: 'warn', info: '' };

export const statusLabel = s => (STATUSES.find(x => x[0] === s) || [s, s])[1];

/** Reportes por estado y errores de las últimas 24 h (con cuántas personas se vieron afectadas). */
export function devStats(reports, logs, now = Date.now()) {
  const day = now - 864e5, by = s => reports.filter(r => r.status === s).length;
  return { new: by('new'), in_progress: by('in_progress'), resolved: by('resolved'),
    errors24: logs.filter(l => l.level === 'error' && new Date(l.created_at).getTime() > day).length,
    users24: new Set(logs.filter(l => new Date(l.created_at).getTime() > day).map(l => l.auth_user_id || l.user_name)).size };
}

/** Reportes del estado elegido ('open' = nuevos y en curso; 'all' = todos) que coinciden con la búsqueda. */
export function filterReports(reports, status, q) {
  q = String(q || '').trim().toLowerCase();
  return reports.filter(r => (status === 'all' || (status === 'open' ? ['new', 'in_progress'].includes(r.status) : r.status === status))
    && (!q || [r.message, r.reporter_name, r.reporter_email, r.tenant_name, r.page, r.dev_note].some(v => (v || '').toLowerCase().includes(q))));
}

/** Logs del nivel elegido ('all' = todos) que coinciden con la búsqueda. */
export function filterLogs(logs, level, q) {
  q = String(q || '').trim().toLowerCase();
  return logs.filter(l => (level === 'all' || l.level === level) && (!q || [l.message, l.source, l.page, l.user_name, l.tenant_name].some(v => (v || '').toLowerCase().includes(q))));
}

/** Los errores que la app adjuntó al reporte (los últimos antes de enviarlo). */
export const errorsOf = r => (Array.isArray(r?.context?.errors) ? r.context.errors : []);
/** El resto del contexto del reporte (sin los errores). */
export const contextRest = r => { const { errors, ...rest } = r?.context || {}; return rest; };
