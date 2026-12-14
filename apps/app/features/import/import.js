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

const KIND_NOUN = { clients: 'clientes', projects: 'proyectos', time: 'horas', invoices: 'facturas' };
const KIND_ICON = { clients: 'building', projects: 'briefcase', time: 'timer', invoices: 'receipt' };   // los mismos íconos que el menú lateral
const ENTITY_LABEL = { client: ['cliente', 'clientes'], contact: ['contacto', 'contactos'], project: ['proyecto', 'proyectos'], time_entry: ['hora cargada', 'horas cargadas'],
  invoice: ['factura', 'facturas'], payment: ['cobro', 'cobros'] };
const MAIN_ENTITY = { clients: 'client', projects: 'project', time: 'time_entry', invoices: 'invoice' };
const can = kind => I.KIND_PERMS[kind].some(p => app().has(p));
/** Cantidades → «3 clientes, 1 contacto». */
export const countsText = counts => Object.entries(counts || {}).filter(([, n]) => n > 0)
  .map(([k, n]) => `${n} ${ENTITY_LABEL[k]?.[n === 1 ? 0 : 1] || k}`).join(', ');

/** Fila de vista previa → objeto que va a import_rows (sin las referencias internas). */
export function payloadOf(kind, r, ids) {
  const d = r.data, line = r.line;
  if (kind === 'clients') { const { contact, ...rest } = d; return { _line: line, ...rest, ...(contact ? { contact } : {}) }; }
  if (kind === 'projects') { const { client_key, ...rest } = d; return { _line: line, ...rest, client_id: d.client_id || ids.clients[client_key] }; }
  if (kind === 'time') { const { project_key, ...rest } = d; return { _line: line, ...rest, project_id: d.project_id || ids.projects[project_key] }; }
  const { client_key, ...rest } = d; return { _line: line, ...rest, client_id: d.client_id || ids.clients[client_key] };
}

// ================================================================ componente
const STEPS = [['file', 'Archivo'], ['map', 'Columnas'], ['review', 'Revisión'], ['run', 'Importar']];
const EMPTY = () => ({ fileName: '', text: '', encoding: '', headers: [], rows: [], delimiter: ',', map: {}, preset: null, dateOrder: 'dmy', dateInfo: null,
  numberStyle: '', createClients: true, createProjects: false });

/** Tipos de importación que se ofrecen: sin el módulo Horas (`hours: false`) no se importan horas. */
export const importKinds = (hours = true) => (hours ? [...I.KINDS] : I.KINDS.filter(k => k !== 'time'));
/** «clientes, proyectos, horas y facturas» según los tipos que se ofrecen. */
export function kindsText(kinds, last = 'y') { const n = kinds.map(k => KIND_NOUN[k]); return n.length > 1 ? n.slice(0, -1).join(', ') + ' ' + last + ' ' + n[n.length - 1] : n[0] || ''; }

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
    get headText() { return 'Traé tus datos desde planillas' + (this.hoursOn ? ', Harvest o ClickUp' : '') + '. Revisás todo antes de importar.'; },   // qué se puede traer lo dicen las tarjetas de abajo
    get deniedHint() { return 'Hace falta poder editar ' + kindsText(this.offered, 'o') + '. Pedíselo a quien administra tu agencia.'; },
    get kinds() { return this.offered.map(k => ({ id: k, label: I.KIND_LABELS[k], icon: KIND_ICON[k], ok: can(k), hint: this.kindHint(k), denied: this.deniedText(k) })); },
    kindHint(k) {
      return { clients: 'Nombre, CUIT, condición fiscal, moneda y un contacto.', projects: this.hoursOn ? 'Mensuales y puntuales, con fee o precio y horas.' : 'Mensuales y puntuales, con fee o precio.',
        time: 'Planillas propias o los exports de Harvest y ClickUp.', invoices: 'Facturas ya emitidas o cobradas, con su número original.' }[k];
    },
    deniedText(k) { return { clients: 'Necesitás poder editar clientes.', projects: 'Necesitás poder editar proyectos.', time: 'Necesitás poder cargar horas.', invoices: 'Necesitás poder emitir facturas.' }[k]; },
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
      if (file.size > 5 * 1024 * 1024) { this.error = 'El archivo pasa de 5 MB. Partilo en dos o exportá menos columnas.'; return; }
      if (/\.(xlsx?|ods|numbers)$/i.test(file.name)) { this.error = 'Ese es un archivo de Excel. Guardalo como CSV («Archivo → Guardar como → CSV») o copiá las celdas y pegalas abajo.'; return; }
      const { text, encoding } = I.decodeBytes(new Uint8Array(await file.arrayBuffer()));
      this.load(text, file.name, encoding);
    },
    onDrop(e) { this.dragging = false; this.onFile(e.dataTransfer?.files?.[0]); },
    usePaste() { if (!this.paste.trim()) { this.error = 'Pegá las celdas copiadas (con la fila de encabezados).'; return; } this.load(this.paste, 'Pegado', 'texto'); },
    async load(text, name, encoding) {
      if (!this.kind) { this.error = 'Elegí qué vas a importar.'; return; }
      const t = I.readTable(text);
      if (!t.headers.length || !t.rows.length) { this.error = 'No encontramos filas: la primera fila tienen que ser los encabezados y abajo los datos.'; return; }
      if (t.rows.length > I.MAX_ROWS) { this.error = `Tiene ${this.num(t.rows.length, 0)} filas: el máximo es ${this.num(I.MAX_ROWS, 0)} por archivo. Partilo en partes.`; return; }
      const preset = I.detectPreset(t.headers, this.kind);
      Object.assign(this, { fileName: name, text, encoding, headers: t.headers, rows: t.rows, delimiter: t.delimiter, preset, map: I.autoMap(t.headers, this.kind, preset) });
      const info = I.dateOrderFor(this.kind, t.rows, this.map, preset);
      this.dateInfo = info; this.dateOrder = info.order;
      this.step = 'map';
      this.loadCtx();
    },
    get delimiterText() { return { ',': 'coma', ';': 'punto y coma', '\t': 'tabulación' }[this.delimiter] || this.delimiter; },
    async loadCtx() {
      this.ctxLoading = true;
      try { this.ctx = await api().context(this.kind); }
      catch (e) { this.error = this.msg(e); app().toast('error', 'No se pudieron leer los datos actuales', this.msg(e)); }
      this.ctxLoading = false;
    },

    // ---- paso 2: columnas
    get fields() { return I.FIELDS[this.kind] || []; },
    sample(key) { const i = this.map[key]; if (i == null || i === '') return ''; return this.rows.slice(0, 3).map(r => r[i]).filter(Boolean).join(' · ').slice(0, 80); },
    setMap(key, v) {
      const m = { ...this.map };
      if (v === '' || v == null) delete m[key];
      else { const i = Number(v); for (const k of Object.keys(m)) if (m[k] === i) delete m[k]; m[key] = i; }
      this.map = m;
      const info = I.dateOrderFor(this.kind, this.rows, this.map, this.preset); this.dateInfo = info; if (!info.ambiguous) this.dateOrder = info.order;
    },
    get missing() { return I.missingRequired(this.kind, this.map); },
    /** Horas sin columna Persona: son todas de quien importa. */
    get timeAreMine() { return this.kind === 'time' && this.map.person == null && this.map.first_name == null && this.map.last_name == null; },
    get unmapped() { const used = new Set(Object.values(this.map)); return this.headers.filter((_, i) => !used.has(i)); },
    get canCreateClients() { return app().has('clientes:manage'); },
    get canCreateProjects() { return app().has('proyectos:manage'); },
    toReview() {
      if (this.missing.length) { this.error = 'Falta elegir la columna de: ' + this.missing.join(', ') + '.'; return; }
      if (!this.ctx) { this.error = 'Todavía estamos leyendo tus datos actuales. Probá de nuevo en un segundo.'; return; }
      this.error = ''; this.build(); this.step = 'review'; this.filter = this.result.counts.error ? 'error' : 'all';
    },
    build() {
      const c = this.ctx, me = app().me?.id;
      this.result = I.buildRows(this.kind, this.headers, this.rows, this.map, {
        clients: c.clients.filter(x => !x.is_internal || this.kind !== 'clients'), projects: c.projects, members: c.members, invoices: c.invoices, rates: c.rates,
        meId: me, canAllTime: app().has('horas:manage_all'), base: app().settings?.currency || 'ARS', today: app().today,
        canCreateClients: this.canCreateClients, canCreateProjects: this.canCreateProjects,
      }, { dateOrder: this.dateOrder, numberStyle: this.numberStyle || undefined, createClients: this.createClients, createProjects: this.createProjects, preset: this.preset });
    },
    rebuild() { if (this.step === 'review') this.build(); },

    // ---- paso 3: revisión
    get shownRows() {
      const r = this.result?.rows || [];
      const list = this.filter === 'all' ? r : this.filter === 'creates' ? r.filter(x => x.status === 'ok' && x.creates.length) : r.filter(x => x.status === this.filter);
      return list.slice(0, 300);
    },
    get filteredCount() {
      const r = this.result?.rows || [];
      return this.filter === 'all' ? r.length : this.filter === 'creates' ? r.filter(x => x.status === 'ok' && x.creates.length).length : r.filter(x => x.status === this.filter).length;
    },
    get okCount() { return this.result?.counts.ok || 0; },
    get createsText() {
      const r = this.result; if (!r) return '';
      const parts = [];
      if (r.newClients.length) parts.push(this.plural(r.newClients.length, 'cliente nuevo', 'clientes nuevos'));
      if (r.newProjects.length) parts.push(this.plural(r.newProjects.length, 'proyecto nuevo', 'proyectos nuevos') + ' (puntuales, sin precio: completalos después)');
      return parts.join(' y ');
    },
    get dateHelp() {
      if (!this.dateInfo) return '';
      if (this.dateInfo.mixed) return 'Hay fechas en los dos formatos (dd/mm y mm/dd): revisá las filas con error.';
      if (this.dateInfo.ambiguous) return 'Ninguna fecha deja claro si es día/mes o mes/día (todas tienen el día ≤ 12). Confirmá el formato.';
      return '';
    },
    downloadErrors() {
      const rows = (this.result?.rows || []).filter(r => r.status === 'error');
      const csv = toCsv(['Fila', 'Errores', ...this.headers], rows.map(r => [r.line, r.errors.join(' · '), ...this.rows[r.line - 2]]));
      downloadFile('filas-con-error.csv', csv);
    },

    // ---- paso 4: importar
    async run() {
      if (this.busy || !this.okCount) return;
      this.busy = true; this.step = 'run'; this.error = '';
      const r = this.result, rows = r.rows.filter(x => x.status === 'ok');
      const total = r.newClients.length + r.newProjects.length + rows.length;
      this.progress = { done: 0, total, label: 'Preparando…' };
      const ids = { clients: {}, projects: {} }, entity = MAIN_ENTITY[this.kind];
      let batch = null;
      try {
        batch = await api().begin(this.kind, this.fileName);
        this.batchId = batch;
        for (const part of I.chunks(r.newClients)) {
          this.progress.label = 'Creando clientes nuevos…';
          const got = await api().rows(batch, 'client', part.map(c => ({ _line: null, name: c.name, currency: c.currency, status: 'active', tax_condition: 'CF' })));
          part.forEach((c, i) => { ids.clients[c.key] = got[i]; });
          this.progress.done += part.length;
        }
        for (const part of I.chunks(r.newProjects)) {
          this.progress.label = 'Creando proyectos nuevos…';
          const firstDate = key => rows.filter(x => x.data.project_key === key).map(x => x.data.date).sort()[0] || app().today;
          const got = await api().rows(batch, 'project', part.map(p => ({ _line: null, client_id: p.client_id || ids.clients[p.client_key], name: p.name, kind: 'one_off',
            pricing: 'fixed', fee_cents: 0, currency: p.currency, start_on: firstDate(p.key) })));
          part.forEach((p, i) => { ids.projects[p.key] = got[i]; });
          this.progress.done += part.length;
        }
        for (const part of I.chunks(rows)) {
          this.progress.label = `Importando ${KIND_NOUN[this.kind]}… (${this.num(this.progress.done, 0)} de ${this.num(total, 0)})`;
          await api().rows(batch, entity, part.map(x => payloadOf(this.kind, x, ids)));
          this.progress.done += part.length;
        }
        this.progress.label = 'Listo';
        this.summary = { ok: true, batch, kind: this.kind, imported: rows.length, skipped: r.counts.skip, errors: r.counts.error,
          newClients: r.newClients.length, newProjects: r.newProjects.length, file: this.fileName };
        app().toast('success', 'Importación terminada', this.plural(rows.length, 'fila importada', 'filas importadas'));
        for (const t of ['client', 'project', 'time_entry', 'invoice']) emitChange(t, 'import');
      } catch (e) {
        let rolled = !batch;
        if (batch) { try { await api().undo(batch); rolled = true; } catch (_) { rolled = false; } }
        this.summary = { ok: false, error: this.msg(e), rolled, batch };
        app().toast('error', rolled ? 'No se importó nada' : 'La importación quedó a medias', this.msg(e));
        if (rolled && batch) for (const t of ['client', 'project', 'time_entry', 'invoice']) emitChange(t, 'import');
      }
      this.busy = false;
      this.loadHistory();
    },
    get progressPct() { return this.progress.total ? Math.round((this.progress.done / this.progress.total) * 100) : 0; },
    goTo() { app().go(this.summary?.kind); },
    get goLabel() { return { clients: 'Ver clientes', projects: 'Ver proyectos', time: 'Ver horas', invoices: 'Ver facturación' }[this.summary?.kind] || 'Ver'; },

    // ---- historial y deshacer
    async loadHistory() {
      if (!this.anyKind) return;
      this.historyLoading = true;
      try {
        const [list, ctx] = await Promise.all([api().batches(), this.members.length ? null : api().context('clients').catch(() => null)]);
        this.history = list; if (ctx) this.members = ctx.members;
      } catch (e) { if (!this.missingFeature(e, '20261118000100_import.sql')) console.warn(e); this.history = []; }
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
        for (const t of ['client', 'project', 'time_entry', 'invoice']) emitChange(t, 'import');
        this.loadHistory();
      } catch (e) {
        this.undoError = this.missingFeature(e, '20261118000100_import.sql') || this.msg(e);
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
