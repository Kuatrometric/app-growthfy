// Módulo Importar datos: clientes, proyectos, horas y facturas históricas desde planillas (CSV o pegado desde Google Sheets / Excel),
// con presets para los exports de Harvest y ClickUp. Pasos: archivo → columnas → revisión → importar → resumen (con «Deshacer»).
// Parseo y validación: packages/core/src/import.js (puro, apps/app/features/import/import.test.mjs). Base: import_begin / import_rows / undo_import (docs/DATA-MODEL.md → «Importación»).
//
// Las filas se mandan en tandas (CHUNK) para mostrar el progreso; cada tanda es atómica en la base. Si una falla, se deshace el lote entero
// (undo_import), así una importación entra completa o no entra.
// Otros módulos lo abren con `instanceOf('import')?.openImport('clients' | 'projects' | 'time' | 'invoices')`, o con el evento
// `gf:import` ({ detail: { kind } }) desde un botón de su vista.
import { app, emitChange, helpers, register, instanceOf, downloadFile } from '../../js/core.js';
import * as I from '../../../../packages/core/src/import.js';
import { toCsv } from '../../../../packages/core/src/text.js';
import { api } from '../../../../packages/client/src/import/index.js';
import * as M from '../../../../packages/client/src/import/model.js';

// La lógica compartida con apps/web vive en packages/client/src/import/model.js; se reexporta lo que usan los tests.
export const { countsText, payloadOf, importKinds, kindsText } = M;
const { STEPS, KIND_NOUN, CHANGED_TABLES, IMPORT_MIGRATION } = M;
const can = kind => M.canImport(kind, p => app().has(p));
const EMPTY = () => ({ fileName: '', text: '', encoding: '', headers: [], rows: [], delimiter: ',', map: {}, preset: null, dateOrder: 'dmy', dateInfo: null,
  numberStyle: '', createClients: true, createProjects: false });

function importPage() {
  return {
    ...helpers, I, STEPS,
    step: 'file', kind: '', paste: '', dragging: false, error: '', ...EMPTY(),
    ctx: null, ctxLoading: false, result: null, filter: 'all', busy: false,
    progress: { done: 0, total: 0, label: '' }, summary: null, batchId: null,
    history: [], historyLoading: false, members: [], undoTarget: null, undoBusy: false, undoError: '',

    init() {
      const maybeLoad = () => { if (app().view === 'app' && app().page === 'import') this.loadHistory(); };
      this.$watch('$store.app.page', maybeLoad); this.$watch('$store.app.view', maybeLoad);
      window.addEventListener('gf:context', () => { this.reset(); this.history = []; maybeLoad(); });
      maybeLoad();
    },
    /** ¿La agencia carga horas? Con el módulo Horas apagado no se ofrece importar horas. */
    get hoursOn() { void app().settings; return app().hoursOn !== false; },   // `settings` es reactivo: al guardar los módulos la vista se entera
    get offered() { return importKinds(this.hoursOn); },
    get headText() { return M.headText(this.hoursOn); },   // qué se puede traer lo dicen las tarjetas de abajo
    get deniedHint() { return M.deniedHint(this.offered); },
    get kinds() { return M.kindCards(this.hoursOn, p => app().has(p)); },
    get anyKind() { return this.offered.some(can); },
    get stepIndex() { return STEPS.findIndex(s => s[0] === this.step); },

    /** Público: abre el importador en el paso 1 con el tipo elegido. */
    openImport(kind) {
      this.reset();
      if (this.offered.includes(kind) && can(kind)) this.kind = kind;
      this.$nextTick(() => document.getElementById('imp-file-zone')?.focus());
    },
    reset() { Object.assign(this, { step: 'file', paste: '', error: '', ...EMPTY(), ctx: null, result: null, filter: 'all', busy: false, summary: null, batchId: null,
      progress: { done: 0, total: 0, label: '' } }); },
    commands() {
      return this.offered.filter(can).map(k => ({ label: 'Importar ' + KIND_NOUN[k] + ' desde una planilla', icon: 'import', run: async () => { if (await app().go('import')) this.openImport(k); } }));
    },

    // ---- paso 1: archivo
    pickKind(k) { if (this.offered.includes(k) && can(k)) { this.kind = k; this.error = ''; } },
    downloadTemplate(k = this.kind) {
      downloadFile(`plantilla-${KIND_NOUN[k]}.csv`, I.templateCsv(k));
    },
    async onFile(file) {
      if (!file) return;
      this.error = '';
      const problem = M.fileProblem(file);
      if (problem) { this.error = problem; return; }
      const { text, encoding } = I.decodeBytes(new Uint8Array(await file.arrayBuffer()));
      this.load(text, file.name, encoding);
    },
    onDrop(e) { this.dragging = false; this.onFile(e.dataTransfer?.files?.[0]); },
    usePaste() { if (!this.paste.trim()) { this.error = 'Pegá las celdas copiadas (con la fila de encabezados).'; return; } this.load(this.paste, 'Pegado', 'texto'); },
    async load(text, name, encoding) {
      const t = M.readSheet(this.kind, text, (n, max) => this.num(n, max));
      if (t.error) { this.error = t.error; return; }
      Object.assign(this, { fileName: name, text, encoding, headers: t.headers, rows: t.rows, delimiter: t.delimiter, preset: t.preset, map: t.map, dateInfo: t.dateInfo, dateOrder: t.dateInfo.order });
      this.step = 'map';
      this.loadCtx();
    },
    get delimiterText() { return M.DELIMITER_TEXT[this.delimiter] || this.delimiter; },
    async loadCtx() {
      this.ctxLoading = true;
      try { this.ctx = await api().context(this.kind); }
      catch (e) { this.error = this.msg(e); app().toast('error', 'No se pudieron leer los datos actuales', this.msg(e)); }
      this.ctxLoading = false;
    },

    // ---- paso 2: columnas
    get fields() { return I.FIELDS[this.kind] || []; },
    sample(key) { return M.sampleOf(this.rows, this.map, key); },
    setMap(key, v) {
      this.map = M.setColumn(this.map, key, v);
      const info = I.dateOrderFor(this.kind, this.rows, this.map, this.preset); this.dateInfo = info; if (!info.ambiguous) this.dateOrder = info.order;
    },
    get missing() { return I.missingRequired(this.kind, this.map); },
    /** Horas sin columna Persona: son todas de quien importa. */
    get timeAreMine() { return M.timeAreMine(this.kind, this.map); },
    get unmapped() { return M.unmappedHeaders(this.headers, this.map); },
    get canCreateClients() { return app().has('clientes:manage'); },
    get canCreateProjects() { return app().has('proyectos:manage'); },
    toReview() {
      if (this.missing.length) { this.error = 'Falta elegir la columna de: ' + this.missing.join(', ') + '.'; return; }
      if (!this.ctx) { this.error = 'Todavía estamos leyendo tus datos actuales. Probá de nuevo en un segundo.'; return; }
      this.error = ''; this.build(); this.step = 'review'; this.filter = this.result.counts.error ? 'error' : 'all';
    },
    build() {
      this.result = M.buildReview({ kind: this.kind, headers: this.headers, rows: this.rows, map: this.map, ctx: this.ctx, session: app(),
        dateOrder: this.dateOrder, numberStyle: this.numberStyle, createClients: this.createClients, createProjects: this.createProjects, preset: this.preset });
    },
    rebuild() { if (this.step === 'review') this.build(); },

    // ---- paso 3: revisión
    get shownRows() { return M.reviewRows(this.result, this.filter).shown; },
    get filteredCount() { return M.reviewRows(this.result, this.filter).total; },
    get okCount() { return this.result?.counts.ok || 0; },
    get createsText() { return M.createsText(this.result, (n, a, b) => this.plural(n, a, b)); },
    get dateHelp() { return M.dateHelp(this.dateInfo); },
    downloadErrors() {
      const rows = (this.result?.rows || []).filter(r => r.status === 'error');
      const csv = toCsv(['Fila', 'Errores', ...this.headers], rows.map(r => [r.line, r.errors.join(' · '), ...this.rows[r.line - 2]]));
      downloadFile('filas-con-error.csv', csv);
    },

    // ---- paso 4: importar
    async run() {
      if (this.busy || !this.okCount) return;
      this.busy = true; this.step = 'run'; this.error = '';
      this.summary = await M.runImport({ api: api(), kind: this.kind, result: this.result, fileName: this.fileName, today: app().today, num: (n, max) => this.num(n, max),
        onProgress: p => { this.progress = p; }, onBatch: id => { this.batchId = id; } });
      if (this.summary.ok) {
        app().toast('success', 'Importación terminada', this.plural(this.summary.imported, 'fila importada', 'filas importadas'));
        for (const t of CHANGED_TABLES) emitChange(t, 'import');
      } else {
        app().toast('error', this.summary.rolled ? 'No se importó nada' : 'La importación quedó a medias', this.summary.error);
        if (this.summary.rolled && this.summary.batch) for (const t of CHANGED_TABLES) emitChange(t, 'import');
      }
      this.busy = false;
      this.loadHistory();
    },
    get progressPct() { return this.progress.total ? Math.round((this.progress.done / this.progress.total) * 100) : 0; },
    goTo() { app().go(this.summary?.kind); },
    get goLabel() { return M.GO_LABEL[this.summary?.kind] || 'Ver'; },

    // ---- historial y deshacer
    async loadHistory() {
      if (!this.anyKind) return;
      this.historyLoading = true;
      try {
        const [list, ctx] = await Promise.all([api().batches(), this.members.length ? null : api().context('clients').catch(() => null)]);
        this.history = list; if (ctx) this.members = ctx.members;
      } catch (e) { if (!this.missingFeature(e, IMPORT_MIGRATION)) console.warn(e); this.history = []; }
      this.historyLoading = false;
    },
    who(id) { return this.members.find(m => m.id === id)?.name || ''; },
    countsText,
    askUndo(b) { this.undoTarget = b; this.undoError = ''; this.$refs.undoDialog.showModal(); },
    async confirmUndo() {
      const b = this.undoTarget; if (!b || this.undoBusy) return;
      this.undoBusy = true; this.undoError = '';
      try {
        const del = await api().undo(b.id);
        this.$refs.undoDialog.close();
        app().toast('success', 'Importación deshecha', countsText(del) ? 'Se borró: ' + countsText(del) + '.' : 'No quedaba nada para borrar.');
        if (this.summary?.batch === b.id) this.summary = { ...this.summary, undone: true };
        for (const t of CHANGED_TABLES) emitChange(t, 'import');
        this.loadHistory();
      } catch (e) {
        this.undoError = this.missingFeature(e, IMPORT_MIGRATION) || this.msg(e);
        app().toast('error', 'No se pudo deshacer', this.undoError);
      }
      this.undoBusy = false;
    },
    undoCurrent() { const b = this.history.find(x => x.id === this.summary?.batch) || { id: this.summary?.batch, kind: this.summary?.kind, counts: {} }; this.askUndo(b); },
  };
}

register({
  id: 'import', component: importPage,
  commands: () => instanceOf('import')?.commands() || [],
});
