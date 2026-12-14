// clients: implementación de la demo (?demo) sobre la base en memoria. Devuelve y falla igual que ./real.js.
import * as A from '../../../core/src/agency.js';
import { CLIENT_ADMIN, FEES, MANAGE, PORTAL, clientErrors, deleteImpactText, validateAccess, validateActivity, validateContact, validateItemTitle } from './model.js';
import { ONBOARDING_TEMPLATE, delay, demoHas, demoMeId, demoSettings, fail, nowIso, requirePerm, table, vfail } from '../demo/db.js';
import { cfg } from '../../../ui/src/core.js';
import { confirmsName } from '../../../core/src/delete.js';
import { newToken } from '../../../core/src/share.js';
import { saveDemoLinks } from '../demo/links.js';

const NO_EDIT = 'No tenés permiso para editar clientes.';

const NO_ARCHIVE = 'Solo la dirección de la agencia puede archivar o restaurar clientes.';

const NO_DELETE = 'Solo la dirección de la agencia puede eliminar clientes.';

/** El primer error de la fila (o null). */
export const validateClient = c => clientErrors(c)[0] || null;

/** Rentabilidad de los últimos 3 meses cerrados + el mes en curso, y el total de los 3 cerrados. */
export function profitRows(projects, today, currency, ctx) {
  const cur = A.periodOf(today), periods = [-3, -2, -1, 0].map(n => A.addMonths(cur, n));
  const months = periods.map(period => ({ period, ...A.profitabilityToDate(projects, period, currency, { ...ctx, today }) }));
  return A.profitWindow({ currency, months });
}

/**
 * Qué pasa si se borra el cliente, con la misma forma que public.client_delete_preview: lo que lo impide (facturas en cualquier estado, horas
 * y gastos: historia económica que no se borra), lo que se va con él y lo que queda sin cliente. rows: { tabla: filas } (nombres de la base).
 */
export function deleteImpact(client, rows = {}) {
  const of = t => rows[t] || [], id = client.id, mine = x => x.client_id === id;
  const proj = new Set(of('project').filter(mine).map(p => p.id)), inProj = x => proj.has(x.project_id);
  const invLines = new Set(of('invoice_line').filter(inProj).map(l => l.invoice_id));
  const blockers = { invoices: of('invoice').filter(i => mine(i) || invLines.has(i.id)).length, time_entries: of('time_entry').filter(inProj).length,
    expenses: of('expense').filter(e => mine(e) || inProj(e)).length };
  const n = t => of(t).filter(mine).length;
  return { client: { id, name: client.name, archived: !!client.archived_at }, can_delete: !Object.values(blockers).some(Boolean), blockers,
    deletes: { projects: proj.size, tasks: of('task').filter(t => mine(t) || inProj(t)).length, content_items: n('content_item'), contacts: n('contact'), accesses: n('client_access'),
      onboarding_items: n('onboarding_item'), activities: n('activity'), kpi_snapshots: n('kpi_snapshot'), share_links: n('share_link'), strategy: n('client_strategy') },
    unlinks: { deals: n('deal'), proposals: n('proposal') } };
}

/** Mensaje de por qué no se puede borrar (el mismo texto que delete_client). */
export const deleteBlockedText = imp => 'No se puede eliminar a «' + imp.client.name + '»: tiene ' + deleteImpactText(imp).blockers.join(', ') + '. Archivalo para sacarlo de las listas sin perder ese historial.';

// ---------------------------------------------------------------- API de la demo (mismas reglas y mensajes)
const own = (t, id) => { const r = table(t).get(id); if (!r) fail('No existe o no tenés acceso.', 'P0002'); return r; };

const editable = cid => { const c = own('client', cid); if (c.archived_at) fail('El cliente está archivado: restauralo para editarlo.'); return c; };

const IMPACT_TABLES = ['project', 'invoice', 'invoice_line', 'time_entry', 'expense', 'task', 'content_item', 'contact', 'client_access', 'onboarding_item', 'activity',
  'kpi_snapshot', 'share_link', 'client_strategy', 'deal', 'proposal'];

function demoImpact(id) {
  const c = own('client', id); if (c.is_internal) fail('El cliente interno de la agencia no se puede eliminar.');
  return deleteImpact(c, Object.fromEntries(IMPACT_TABLES.map(t => [t, table(t).list()])));
}

export const demoApi = {
  async list() { await delay(); requirePerm('clientes:view', 'No tenés permiso para ver clientes.'); return table('client').list(c => !c.is_internal); },
  async members() {
    await delay(60);
    return table('member').list(m => m.kind !== 'ai').map(({ id, name, email, title, active }) => ({ id, name, email, title, active })).sort((a, b) => a.name.localeCompare(b.name, 'es'));
  },
  async projects() { await delay(60); return demoHas('proyectos:view') ? table('project').list().map(p => (demoHas(FEES) ? p : A.stripMoney(p))) : []; },
  async fees() { return demoHas(FEES) ? table('project_fee').list() : []; },
  async invoices() { await delay(60); return demoHas('facturacion:view') ? table('invoice').list() : []; },
  async create(_, row) {
    await delay(); requirePerm(MANAGE, NO_EDIT); vfail(validateClient(row));
    const c = table('client').insert({ ...row, is_internal: false, archived_at: null });
    // En la base lo hace un trigger: copia la plantilla de la agencia (o la de fábrica) como checklist de onboarding.
    (demoSettings()?.onboarding_template || ONBOARDING_TEMPLATE).forEach((title, position) =>
      table('onboarding_item').insert({ client_id: c.id, title, position, done_at: null, done_by: null }));
    return c;
  },
  async update(_, id, row) { await delay(); requirePerm(MANAGE, NO_EDIT); editable(id); vfail(validateClient(row)); return table('client').update(id, row); },
  async setArchived(_, id, archived) {
    await delay(150); requirePerm(MANAGE, NO_EDIT); CLIENT_ADMIN.forEach(p => requirePerm(p, NO_ARCHIVE)); own('client', id);
    return table('client').update(id, { archived_at: archived ? nowIso() : null });
  },
  async deletePreview(_, id) { await delay(120); CLIENT_ADMIN.forEach(p => requirePerm(p, NO_DELETE)); return demoImpact(id); },
  async remove(_, id, confirmName) {
    await delay(150); CLIENT_ADMIN.forEach(p => requirePerm(p, NO_DELETE));
    const imp = demoImpact(id), c = imp.client;
    if (!confirmsName(confirmName, c.name)) fail('Para eliminarlo, escribí el nombre del cliente tal cual: «' + c.name + '».', '22023');
    if (!imp.can_delete) fail(deleteBlockedText(imp), '23503');
    // Lo mismo que hacen las FK de la base: los proyectos con lo suyo, lo del cliente, y las oportunidades y propuestas quedan sin cliente.
    const drop = (t, pred) => table(t).list(pred).forEach(x => table(t).remove(x.id));
    const proj = new Set(table('project').list(p => p.client_id === id).map(p => p.id)), inProj = x => proj.has(x.project_id);
    const tasks = new Set(table('task').list(t => t.client_id === id || inProj(t)).map(t => t.id)), items = new Set(table('content_item').list(x => x.client_id === id).map(x => x.id));
    drop('task_comment', x => tasks.has(x.task_id)); drop('task_ai_run', x => tasks.has(x.task_id)); drop('content_comment', x => items.has(x.content_item_id));
    ['project_fee', 'project_deliverable', 'allocation'].forEach(t => drop(t, inProj));
    drop('task', t => tasks.has(t.id)); drop('project', p => proj.has(p.id));
    ['content_item', 'contact', 'client_access', 'onboarding_item', 'activity', 'kpi_snapshot', 'share_link', 'client_strategy'].forEach(t => drop(t, x => x.client_id === id));
    ['deal', 'proposal', 'connection_account'].forEach(t => table(t).list(x => x.client_id === id).forEach(x => table(t).update(x.id, { client_id: null })));
    table('client').remove(id);
    return { ...imp, deleted: true };
  },
  async detail(_, cid) {
    await delay(160); requirePerm('clientes:view', 'No tenés permiso para ver clientes.');
    return { contacts: table('contact').list(x => x.client_id === cid), access: table('client_access').list(x => x.client_id === cid),
      items: table('onboarding_item').list(x => x.client_id === cid).sort((a, b) => a.position - b.position),
      activity: table('activity').list(x => x.client_id === cid).sort((a, b) => b.happened_at.localeCompare(a.happened_at)) };
  },
  async saveContact(_, row) {
    await delay(); requirePerm(MANAGE, NO_EDIT); editable(row.client_id); vfail(validateContact(row));
    const { id, ...data } = row;
    if (data.is_primary) for (const x of table('contact').rows()) if (x.client_id === data.client_id && x.id !== id) x.is_primary = false;
    return id ? (own('contact', id), table('contact').update(id, data)) : table('contact').insert(data);
  },
  async removeContact(_, id) { await delay(); requirePerm(MANAGE, NO_EDIT); editable(own('contact', id).client_id); table('contact').remove(id); },
  async saveAccess(_, row) {
    await delay(); requirePerm(MANAGE, NO_EDIT); editable(row.client_id); vfail(validateAccess(row));
    const { id, ...data } = row;
    return id ? (own('client_access', id), table('client_access').update(id, data)) : table('client_access').insert(data);
  },
  async grantAccess(_, id, today) { await delay(150); requirePerm(MANAGE, NO_EDIT); editable(own('client_access', id).client_id); return table('client_access').update(id, { status: 'granted', granted_on: today }); },
  async removeAccess(_, id) { await delay(); requirePerm(MANAGE, NO_EDIT); editable(own('client_access', id).client_id); table('client_access').remove(id); },
  async addItem(_, cid, title, position) {
    await delay(150); requirePerm(MANAGE, NO_EDIT); editable(cid); vfail(validateItemTitle(title));
    return table('onboarding_item').insert({ client_id: cid, title: title.trim(), position, done_at: null, done_by: null });
  },
  async setItemDone(_, id, done) {
    await delay(100); requirePerm(MANAGE, NO_EDIT); editable(own('onboarding_item', id).client_id);
    return table('onboarding_item').update(id, done ? { done_at: nowIso(), done_by: demoMeId() } : { done_at: null, done_by: null });
  },
  async renameItem(_, id, title) { await delay(120); requirePerm(MANAGE, NO_EDIT); editable(own('onboarding_item', id).client_id); vfail(validateItemTitle(title)); return table('onboarding_item').update(id, { title: title.trim() }); },
  async removeItem(_, id) { await delay(120); requirePerm(MANAGE, NO_EDIT); editable(own('onboarding_item', id).client_id); table('onboarding_item').remove(id); },
  async swapItems(_, a, b) {
    await delay(100); requirePerm(MANAGE, NO_EDIT); editable(own('onboarding_item', a.id).client_id);
    table('onboarding_item').update(a.id, { position: b.position }); table('onboarding_item').update(b.id, { position: a.position });
  },
  async addActivity(_, row) {
    await delay(); requirePerm(MANAGE, NO_EDIT); editable(row.client_id); vfail(validateActivity(row));
    return table('activity').insert({ ...row, author_id: demoMeId() });
  },
  async deliverables(_, projectIds) {
    await delay(60); const ids = new Set(projectIds);
    if (!demoHas('proyectos:view')) return { deliverables: [], logs: [] };
    try {
      const deliverables = table('project_deliverable').list(d => ids.has(d.project_id)), dl = new Set(deliverables.map(d => d.id));
      return { deliverables, logs: table('deliverable_log').list(l => dl.has(l.deliverable_id)) };
    } catch (_) { return { deliverables: [], logs: [] }; }
  },
  async work(_, cid, { ids, from, ranges, finance, today }) {
    await delay(140);
    const fin = finance && demoHas('finanzas:view');
    // Conservar el día del snapshot y el redondeo por carga. Nunca copiar los costos a una sesión sin finanzas.
    const entries = ranges.flatMap(({ p_from, p_to, p_project_ids }) => {
      const selected = new Set(p_project_ids);
      return table('time_entry').list(e => selected.has(e.project_id) && e.date >= p_from && e.date <= p_to)
        .map(e => ({ project_id: e.project_id, date: e.date, minutes: e.minutes, billable: e.billable,
          rate_currency: e.rate_currency, labor_cents: fin ? A.entryCost(e) : null }));
    });
    const expenses = fin ? table('expense').list(x => x.date >= from && (x.client_id === cid || ids.includes(x.project_id))) : [];
    const rates = fin ? table('fx_rate').list() : [];
    const settings = demoSettings();
    // Como la RPC, la rentabilidad no depende de las horas visibles en la ficha ni de sus páginas de consumo.
    const profit = fin ? profitRows(table('project').list(p => p.client_id === cid), today, cfg.REPORT_CURRENCY || settings.report_currency,
      { entries: table('time_entry').rows(), expenses: table('expense').rows(), rates, base: settings.currency, fees: table('project_fee').rows() }) : null;
    return { entries, expenses: demoHas('gastos:view') ? expenses : [], rates, profit };
  },
  async portalLink(_, cid) {
    await delay(80); if (!demoHas(MANAGE)) requirePerm(PORTAL, NO_EDIT);
    return table('share_link').list(l => l.client_id === cid && l.kind === 'portal' && !l.revoked_at).sort((a, b) => b.created_at.localeCompare(a.created_at))[0] || null;
  },
  async createPortalLink(_, cid, label) {
    await delay(150);
    if (!demoHas(MANAGE)) {   // clientes:portal: si ya hay uno activo lo devuelve (como create_share_link); rotar o revocar, no
      requirePerm(PORTAL, NO_EDIT); own('client', cid);
      const cur = table('share_link').list(l => l.client_id === cid && l.kind === 'portal' && !l.revoked_at && (!l.expires_at || l.expires_at > nowIso()))[0];
      if (cur) return cur;
    } else editable(cid);
    const l = table('share_link').insert({ kind: 'portal', client_id: cid, proposal_id: null, token: newToken(), label, expires_at: null, revoked_at: null,
      last_viewed_at: null, view_count: 0, created_by: demoMeId() });
    saveDemoLinks(table('share_link').rows()); return l;
  },
  async revokeLink(_, id) {
    await delay(120); requirePerm(MANAGE, NO_EDIT);
    const l = own('share_link', id); if (l.kind !== 'portal') fail('No tenés permiso para hacer esto.', '42501');
    table('share_link').update(id, { revoked_at: nowIso() }); saveDemoLinks(table('share_link').rows());
  },
  async strategy(_, cid) { await delay(80); return table('client_strategy').find(x => x.client_id === cid); },
};
