// import: lo que comparten la pantalla de Alpine (apps/app/features/import/) y la de React (apps/web/src/features/import/):
// textos, qué tipos se ofrecen, las filas que van a import_rows y el proceso de importar por tandas. Sin DOM.
// Parseo y validación de la planilla: packages/core/src/import.js. Base: import_begin / import_rows / undo_import (docs/DATA-MODEL.md → «Importación»).
import * as I from '../../../core/src/import.js';

export const KIND_NOUN = { clients: 'clientes', projects: 'proyectos', time: 'horas', invoices: 'facturas' };
/** Los mismos íconos que el menú lateral. */
export const KIND_ICON = { clients: 'building', projects: 'briefcase', time: 'timer', invoices: 'receipt' };
const ENTITY_LABEL = { client: ['cliente', 'clientes'], contact: ['contacto', 'contactos'], project: ['proyecto', 'proyectos'], time_entry: ['hora cargada', 'horas cargadas'],
  invoice: ['factura', 'facturas'], payment: ['cobro', 'cobros'] };
export const MAIN_ENTITY = { clients: 'client', projects: 'project', time: 'time_entry', invoices: 'invoice' };
/** Las tablas que avisan un cambio (emitChange) después de importar o deshacer. */
export const CHANGED_TABLES = ['client', 'project', 'time_entry', 'invoice'];
export const STEPS = [['file', 'Archivo'], ['map', 'Columnas'], ['review', 'Revisión'], ['run', 'Importar']];
export const IMPORT_MIGRATION = '20261118000100_import.sql';
export const GO_LABEL = { clients: 'Ver clientes', projects: 'Ver proyectos', time: 'Ver horas', invoices: 'Ver facturación' };
/** La pantalla a la que lleva «Ver …» al terminar. */
export const GO_SCREEN = { clients: 'clients', projects: 'projects', time: 'time', invoices: 'invoices' };
export const DATE_ORDER_TEXT = { dmy: 'día/mes/año', mdy: 'mes/día/año', ymd: 'año-mes-día' };
export const DELIMITER_TEXT = { ',': 'coma', ';': 'punto y coma', '\t': 'tabulación' };

/** ¿Puede importar este tipo? Alcanza con uno de los permisos de KIND_PERMS. */
export const canImport = (kind, has) => I.KIND_PERMS[kind].some(p => has(p));

/** Cantidades → «3 clientes, 1 contacto». */
export const countsText = counts => Object.entries(counts || {}).filter(([, n]) => n > 0)
  .map(([k, n]) => `${n} ${ENTITY_LABEL[k]?.[n === 1 ? 0 : 1] || k}`).join(', ');

/** Tipos de importación que se ofrecen: sin el módulo Horas (`hours: false`) no se importan horas. */
export const importKinds = (hours = true) => (hours ? [...I.KINDS] : I.KINDS.filter(k => k !== 'time'));
/** «clientes, proyectos, horas y facturas» según los tipos que se ofrecen. */
export function kindsText(kinds, last = 'y') { const n = kinds.map(k => KIND_NOUN[k]); return n.length > 1 ? n.slice(0, -1).join(', ') + ' ' + last + ' ' + n[n.length - 1] : n[0] || ''; }

export const headText = hoursOn => 'Traé tus datos desde planillas' + (hoursOn ? ', Harvest o ClickUp' : '') + '. Revisás todo antes de importar.';
export const deniedHint = kinds => 'Hace falta poder editar ' + kindsText(kinds, 'o') + '. Pedíselo a quien administra tu agencia.';
export function kindHint(k, hoursOn) {
  return { clients: 'Nombre, CUIT, condición fiscal, moneda y un contacto.', projects: hoursOn ? 'Mensuales y puntuales, con fee o precio y horas.' : 'Mensuales y puntuales, con fee o precio.',
    time: 'Planillas propias o los exports de Harvest y ClickUp.', invoices: 'Facturas ya emitidas o cobradas, con su número original.' }[k];
}
export const deniedText = k => ({ clients: 'Necesitás poder editar clientes.', projects: 'Necesitás poder editar proyectos.', time: 'Necesitás poder cargar horas.', invoices: 'Necesitás poder emitir facturas.' }[k]);

/** Las tarjetas del paso 1. */
export const kindCards = (hoursOn, has) => importKinds(hoursOn).map(k => ({ id: k, label: I.KIND_LABELS[k], icon: KIND_ICON[k], ok: canImport(k, has), hint: kindHint(k, hoursOn), denied: deniedText(k) }));

/** Lo que dice el archivo elegido antes de leerlo, o '' si sirve. */
export function fileProblem(file) {
  if (file.size > 5 * 1024 * 1024) return 'El archivo pasa de 5 MB. Partilo en dos o exportá menos columnas.';
  if (/\.(xlsx?|ods|numbers)$/i.test(file.name)) return 'Ese es un archivo de Excel. Guardalo como CSV («Archivo → Guardar como → CSV») o copiá las celdas y pegalas abajo.';
  return '';
}

/**
 * Lee la planilla para un tipo: { error } o { headers, rows, delimiter, preset, map, dateInfo }.
 * @param {(n: number, max?: number) => string} num
 */
export function readSheet(kind, text, num) {
  if (!kind) return { error: 'Elegí qué vas a importar.' };
  const t = I.readTable(text);
  if (!t.headers.length || !t.rows.length) return { error: 'No encontramos filas: la primera fila tienen que ser los encabezados y abajo los datos.' };
  if (t.rows.length > I.MAX_ROWS) return { error: `Tiene ${num(t.rows.length, 0)} filas: el máximo es ${num(I.MAX_ROWS, 0)} por archivo. Partilo en partes.` };
  const preset = I.detectPreset(t.headers, kind);
  const map = I.autoMap(t.headers, kind, preset);
  return { headers: t.headers, rows: t.rows, delimiter: t.delimiter, preset, map, dateInfo: I.dateOrderFor(kind, t.rows, map, preset) };
}

/** Cambia la columna de un dato: una columna va a un solo dato. */
export function setColumn(map, key, v) {
  const m = { ...map };
  if (v === '' || v == null) delete m[key];
  else { const i = Number(v); for (const k of Object.keys(m)) if (m[k] === i) delete m[k]; m[key] = i; }
  return m;
}

/** Hasta tres valores de ejemplo de la columna elegida para un dato. */
export function sampleOf(rows, map, key) { const i = map[key]; if (i == null || i === '') return ''; return rows.slice(0, 3).map(r => r[i]).filter(Boolean).join(' · ').slice(0, 80); }

/** Encabezados que no van a ningún dato. */
export const unmappedHeaders = (headers, map) => { const used = new Set(Object.values(map)); return headers.filter((_, i) => !used.has(i)); };

/** Horas sin columna Persona: son todas de quien importa. */
export const timeAreMine = (kind, map) => kind === 'time' && map.person == null && map.first_name == null && map.last_name == null;

export function dateHelp(info) {
  if (!info) return '';
  if (info.mixed) return 'Hay fechas en los dos formatos (dd/mm y mm/dd): revisá las filas con error.';
  if (info.ambiguous) return 'Ninguna fecha deja claro si es día/mes o mes/día (todas tienen el día ≤ 12). Confirmá el formato.';
  return '';
}

/** Las filas de la revisión: buildRows de packages/core con los datos actuales de la agencia. */
export function buildReview({ kind, headers, rows, map, ctx, session, dateOrder, numberStyle, createClients, createProjects, preset }) {
  return I.buildRows(kind, headers, rows, map, {
    clients: ctx.clients.filter(x => !x.is_internal || kind !== 'clients'), projects: ctx.projects, members: ctx.members, invoices: ctx.invoices, rates: ctx.rates,
    meId: session.me?.id, canAllTime: session.has('horas:manage_all'), base: session.settings?.currency || 'ARS', today: session.today,
    canCreateClients: session.has('clientes:manage'), canCreateProjects: session.has('proyectos:manage'),
  }, { dateOrder, numberStyle: numberStyle || undefined, createClients, createProjects, preset });
}

const matches = (filter, x) => filter === 'all' || (filter === 'creates' ? x.status === 'ok' && x.creates.length > 0 : x.status === filter);
/** Filas del grupo elegido (las primeras 300) y cuántas hay en total. */
export function reviewRows(result, filter) {
  const list = (result?.rows || []).filter(x => matches(filter, x));
  return { shown: list.slice(0, 300), total: list.length };
}

/** «2 clientes nuevos y 1 proyecto nuevo (…)», o ''. */
export function createsText(result, plural) {
  if (!result) return '';
  const parts = [];
  if (result.newClients.length) parts.push(plural(result.newClients.length, 'cliente nuevo', 'clientes nuevos'));
  if (result.newProjects.length) parts.push(plural(result.newProjects.length, 'proyecto nuevo', 'proyectos nuevos') + ' (puntuales, sin precio: completalos después)');
  return parts.join(' y ');
}

/** Estado de una fila en la revisión: texto y variante del badge. */
export const rowBadge = r => (r.status === 'error' ? ['Con error', 'destructive'] : r.status === 'skip' ? ['Se saltea', 'outline'] : [r.creates.length ? 'Crea nuevo' : 'Lista', 'secondary']);

/** Fila de vista previa → objeto que va a import_rows (sin las referencias internas). */
export function payloadOf(kind, r, ids) {
  const d = r.data, line = r.line;
  if (kind === 'clients') { const { contact, ...rest } = d; return { _line: line, ...rest, ...(contact ? { contact } : {}) }; }
  if (kind === 'projects') { const { client_key, ...rest } = d; return { _line: line, ...rest, client_id: d.client_id || ids.clients[client_key] }; }
  if (kind === 'time') { const { project_key, ...rest } = d; return { _line: line, ...rest, project_id: d.project_id || ids.projects[project_key] }; }
  const { client_key, ...rest } = d; return { _line: line, ...rest, client_id: d.client_id || ids.clients[client_key] };
}

/**
 * Importa lo revisado: crea clientes y proyectos nuevos y manda las filas en tandas (cada tanda es atómica en la base).
 * Si algo falla, deshace el lote entero (undo_import), así una importación entra completa o no entra.
 * Devuelve el resumen: { ok: true, batch, kind, imported, skipped, errors, newClients, newProjects, file } o { ok: false, error, rolled, batch }.
 * @param {{ api: any, kind: string, result: any, fileName: string, today: string, num: (n: number, max?: number) => string,
 *   onProgress: (p: { done: number, total: number, label: string }) => void, onBatch?: (id: string) => void }} o
 */
export async function runImport({ api, kind, result, fileName, today, num, onProgress, onBatch }) {
  const rows = result.rows.filter(x => x.status === 'ok');
  const total = result.newClients.length + result.newProjects.length + rows.length;
  const progress = { done: 0, total, label: 'Preparando…' };
  const report = () => onProgress({ ...progress });
  report();
  const ids = { clients: {}, projects: {} }, entity = MAIN_ENTITY[kind];
  let batch = null;
  try {
    batch = await api.begin(kind, fileName);
    onBatch?.(batch);
    for (const part of I.chunks(result.newClients)) {
      progress.label = 'Creando clientes nuevos…'; report();
      const got = await api.rows(batch, 'client', part.map(c => ({ _line: null, name: c.name, currency: c.currency, status: 'active', tax_condition: 'CF' })));
      part.forEach((c, i) => { ids.clients[c.key] = got[i]; });
      progress.done += part.length; report();
    }
    for (const part of I.chunks(result.newProjects)) {
      progress.label = 'Creando proyectos nuevos…'; report();
      const firstDate = key => rows.filter(x => x.data.project_key === key).map(x => x.data.date).sort()[0] || today;
      const got = await api.rows(batch, 'project', part.map(p => ({ _line: null, client_id: p.client_id || ids.clients[p.client_key], name: p.name, kind: 'one_off',
        pricing: 'fixed', fee_cents: 0, currency: p.currency, start_on: firstDate(p.key) })));
      part.forEach((p, i) => { ids.projects[p.key] = got[i]; });
      progress.done += part.length; report();
    }
    for (const part of I.chunks(rows)) {
      progress.label = `Importando ${KIND_NOUN[kind]}… (${num(progress.done, 0)} de ${num(total, 0)})`; report();
      await api.rows(batch, entity, part.map(x => payloadOf(kind, x, ids)));
      progress.done += part.length; report();
    }
    progress.label = 'Listo'; report();
    return { ok: true, batch, kind, imported: rows.length, skipped: result.counts.skip, errors: result.counts.error,
      newClients: result.newClients.length, newProjects: result.newProjects.length, file: fileName };
  } catch (e) {
    let rolled = !batch;
    if (batch) { try { await api.undo(batch); rolled = true; } catch (_) { rolled = false; } }
    return { ok: false, error: e?.message || String(e), rolled, batch };
  }
}

/** El texto de la confirmación de deshacer. */
export const undoText = (counts, hoursOn) => 'Se borra solo lo que creó: ' + (countsText(counts) || 'lo importado') + '. No se puede volver atrás; si algo ya se usó (' + (hoursOn ? 'horas facturadas, ' : '') + 'cobros nuevos, datos cargados después), no se deshace nada.';
