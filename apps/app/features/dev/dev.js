// Consola de desarrollo: reportes de error de los usuarios y logs de la app, de TODAS las empresas.
// Solo aparece para las cuentas de app_developer (migración 20261102000100_dev_console.sql). La base lo vuelve a validar:
// la RLS de bug_report y app_log solo deja leer a is_app_developer(), y los cambios pasan por funciones que lo verifican.
import { app, helpers, register, guardDialog, closeGuarded } from '../../js/core.js';
import { prettyJson, reportText } from '../../../../packages/core/src/text.js';
import { api } from '../../../../packages/client/src/dev/index.js';
import { MIGRATION, STATUSES, LEVELS, STATUS_CLASS, LEVEL_CLASS, statusLabel, devStats, filterReports, filterLogs, errorsOf, contextRest } from '../../../../packages/client/src/dev/model.js';

export { STATUSES };

function devPage() {
  return {
    ...helpers, STATUSES, LEVELS,
    tab: 'reports', loaded: false, loading: false, error: '', busy: false,
    reports: [], logs: [], status: 'open', q: '', level: 'all', open: null,
    cur: null, edit: { status: 'new', note: '' }, editError: '',

    init() {
      // se carga apenas entra un desarrollador (no solo al abrir la consola) para mostrar en el menú cuántos reportes nuevos hay
      const maybeLoad = () => { if (app().view === 'app' && app().isDev && !this.loaded) this.load(); };
      this.$watch('$store.app.page', maybeLoad); this.$watch('$store.app.view', maybeLoad); this.$watch('$store.app.isDev', maybeLoad);
      window.addEventListener('gf:context', () => { this.loaded = false; this.reports = []; this.logs = []; Alpine.store('counts').devNew = null; maybeLoad(); });
      window.addEventListener('gf:bug-reported', () => { if (app().isDev) { this.loaded = false; maybeLoad(); } });
      window.addEventListener('gf:refresh', e => { if (e.detail?.page === 'dev' && this.loaded) this.load(); });   // refresco automático del shell
      maybeLoad();
    },
    async load() {
      this.loaded = true; this.loading = true; this.error = '';
      try {
        const [r, l] = await Promise.all([api().reports(), api().logs()]);
        this.reports = r; this.logs = l; this.syncBadge();
      } catch (e) { this.error = this.missingFeature(e, MIGRATION) || 'No se pudo cargar la consola: ' + this.msg(e); }
      this.loading = false;
    },
    syncBadge() { const n = this.reports.filter(r => r.status === 'new').length; Alpine.store('counts').devNew = n || null; },

    // ---- métricas
    get stats() { return devStats(this.reports, this.logs); },

    // ---- reportes
    statusLabel,
    statusClass(s) { return STATUS_CLASS[s] || ''; },
    get filteredReports() { return filterReports(this.reports, this.status, this.q); },
    openReport(r) {
      this.cur = r; this.edit = { status: r.status, note: r.dev_note || '' }; this.editError = '';
      guardDialog(this.$refs.drawer, () => this.editDirty); this.$refs.drawer.showModal();
    },
    closeReport() { return closeGuarded(this.$refs.drawer); },
    get editDirty() { return this.cur && (this.edit.status !== this.cur.status || (this.edit.note || '').trim() !== (this.cur.dev_note || '')); },
    async saveReport() {
      if (!this.cur || this.busy || !this.editDirty) return;
      this.busy = true; this.editError = '';
      try {
        const row = await api().update(this.cur.id, this.edit.status, this.edit.note.trim());
        const i = this.reports.findIndex(x => x.id === row.id); if (i >= 0) this.reports.splice(i, 1, row);
        this.cur = row; this.edit = { status: row.status, note: row.dev_note || '' }; this.syncBadge();
        app().toast('success', 'Reporte actualizado', this.statusLabel(row.status));
      } catch (e) { this.editError = this.missingFeature(e, MIGRATION) || this.msg(e); app().toast('error', 'No se pudo actualizar el reporte', this.editError); }
      this.busy = false;
    },
    async quickStatus(r, status) { this.cur = r; this.edit = { status, note: r.dev_note || '' }; await this.saveReport(); },
    errorsOf, contextRest,
    json: prettyJson,
    copyReport(r) {
      const txt = reportText(r);
      navigator.clipboard?.writeText(txt).then(() => app().toast('success', 'Copiado', 'El reporte quedó en el portapapeles.'), () => app().toast('error', 'No se pudo copiar'));
    },

    // ---- logs
    get filteredLogs() { return filterLogs(this.logs, this.level, this.q); },
    levelClass(l) { return LEVEL_CLASS[l] || ''; },
    toggleLog(l) { this.open = this.open === l.id ? null : l.id; },
    async clearLogs(days) {
      const msg = days ? `¿Borrar los logs de hace más de ${days} días?` : '¿Borrar TODOS los logs? No se puede deshacer.';
      if (!confirm(msg)) return;
      this.busy = true;
      try {
        const n = await api().clearLogs(days ? new Date(Date.now() - days * 864e5).toISOString() : null);
        app().toast('success', n ? this.plural(n, 'log borrado', 'logs borrados') : 'No había logs para borrar');
        this.logs = await api().logs();
      } catch (e) { app().toast('error', 'No se pudieron borrar los logs', this.missingFeature(e, MIGRATION) || this.msg(e)); }
      this.busy = false;
    },
    when(ts) { return ts ? new Date(ts).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : ''; },
    commands() { return []; },
  };
}

register({
  id: 'dev', component: devPage,
  commands: () => app().isDev ? [{ label: 'Consola de desarrollo: reportes nuevos', icon: 'bug', run: () => app().go('dev') }] : [],
});
