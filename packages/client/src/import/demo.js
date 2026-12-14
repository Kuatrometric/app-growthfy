// import: implementación de la demo (?demo) sobre la base en memoria. Devuelve y falla igual que ./real.js.
import * as A from '../../../core/src/agency.js';
import * as I from '../../../core/src/import.js';
import { ONBOARDING_TEMPLATE, delay, demoDb, demoHas, demoMeId, demoSettings, deny, fail, nowIso, table, uid } from '../demo/db.js';
import { app } from '../../../ui/src/core.js';

// ================================================================ API de la demo (mismas reglas y mensajes que la base)
const demoBatches = [], demoRows = [];   // import_batch / import_row en memoria (hasta recargar)

const NO_PERM = { clients: 'clientes', projects: 'proyectos', time: 'horas', invoices: 'facturas' };

const kindOk = kind => I.KIND_PERMS[kind].some(p => demoHas(p));

const manageOk = kind => (kind === 'time' ? demoHas('horas:manage_all') : kindOk(kind));

const rowErr = (line, msg) => fail(`Fila ${line ?? '?'}: ${msg}`, '23514');

const ownBatch = id => {
  const b = demoBatches.find(x => x.id === id);
  if (!b || b.created_by !== demoMeId()) fail('La importación no existe o no es tuya.', 'P0002');
  if (b.undone_at) fail('Esta importación ya se deshizo.');
  return b;
};

const track = (b, entity, ids) => { for (const id of ids) demoRows.push({ batch_id: b.id, entity, entity_id: id }); if (ids.length) b.counts = { ...b.counts, [entity]: (b.counts[entity] || 0) + ids.length }; };

const idsOf = (b, entity) => demoRows.filter(r => r.batch_id === b.id && r.entity === entity).map(r => r.entity_id).filter(id => table(entity).get(id));

const range = (line, name) => rowErr(line, `hay un dato fuera de rango (${name}).`);

/** Valida una fila como la base y devuelve la función que la escribe (así una tanda entra completa o no entra). */
function demoPlan(entity, r, ctx) {
  const line = r._line, base = demoSettings().currency;
  if (entity === 'client') {
    if (!demoHas('clientes:manage')) rowErr(line, 'no tenés permiso para crear este registro.');
    const name = String(r.name || '').trim();
    if (name.length < 1 || name.length > 160) range(line, 'client_name_len');
    if (r.cuit && !A.validCuit(r.cuit)) rowErr(line, 'El CUIT no es válido: revisá los 11 dígitos.');
    if ((r.status || 'active') === 'churned' && !r.churned_on) rowErr(line, 'Para dar de baja un cliente indicá la fecha de baja.');
    if (!/^[A-Z]{3}$/.test(r.currency || base)) range(line, 'client_currency_check');
    return () => {
      const c = table('client').insert({ name, legal_name: r.legal_name || null, cuit: r.cuit || null, tax_condition: r.tax_condition || 'CF', country: 'AR',
        currency: r.currency || base, status: r.status || 'active', health: 'good', owner_id: r.owner_id || null, industry: r.industry || null, website: r.website || null,
        notes: r.notes || null, started_on: r.started_on || null, churned_on: r.churned_on || null, archived_at: null, is_internal: false });
      (demoSettings()?.onboarding_template || ONBOARDING_TEMPLATE).forEach((title, position) => table('onboarding_item').insert({ client_id: c.id, title, position, done_at: null, done_by: null }));
      let contact = null;
      if (r.contact) contact = table('contact').insert({ client_id: c.id, name: String(r.contact.name || name).trim(), role: null, email: r.contact.email || null, phone: r.contact.phone || null,
        whatsapp: false, is_primary: true, notes: null }).id;
      return { id: c.id, contact };
    };
  }
  if (entity === 'project') {
    if (!demoHas('proyectos:manage')) rowErr(line, 'no tenés permiso para crear este registro.');
    const c = table('client').get(r.client_id); if (!c) rowErr(line, 'una referencia no existe (cliente, proyecto o persona).');
    const name = String(r.name || '').trim(); if (name.length < 1 || name.length > 160) range(line, 'project_name_len');
    if (!['retainer', 'one_off'].includes(r.kind)) range(line, 'project_kind_check');
    if ((r.fee_cents ?? 0) < 0) range(line, 'project_fee_check');
    const pricing = r.kind === 'retainer' ? 'fixed' : r.pricing || 'fixed';
    if (['hourly', 'capped'].includes(pricing) && r.hourly_rate_cents == null) rowErr(line, 'Indicá la tarifa por hora del proyecto.');
    if (pricing === 'capped' && r.hours_budget_minutes == null) rowErr(line, 'Indicá el tope de horas del proyecto.');
    const start = r.start_on || app().today;
    if (r.end_on && r.end_on < start) rowErr(line, 'La fecha de fin no puede ser anterior a la de inicio.');
    return () => {
      const p = table('project').insert({ client_id: r.client_id, name, kind: r.kind, status: r.status || 'active', currency: r.currency || base, fee_cents: r.fee_cents ?? 0, pricing,
        hourly_rate_cents: r.hourly_rate_cents ?? null, hours_budget_minutes: r.hours_budget_minutes ?? null, rollover: 'none', rollover_cap_minutes: null, adjust_index: 'none',
        adjust_every_months: null, adjust_pct: null, next_adjust_on: null, start_on: start, end_on: r.end_on || null, ...A.normalizeOwners(r.owner_id || null, r.co_owner_id || null), archived_at: null });
      if (p.kind === 'retainer') table('project_fee').insert({ project_id: p.id, effective_on: A.periodOf(p.start_on), fee_cents: p.fee_cents, reason: 'alta' });
      return { id: p.id };
    };
  }
  if (entity === 'time_entry') {
    const me = demoMeId(), member_id = r.member_id || me;
    if (!(demoHas('horas:manage_all') || (member_id === me && demoHas('horas:own')))) rowErr(line, 'no tenés permiso para crear este registro.');
    const mem = demoDb.members.find(m => m.id === member_id); if (!mem) rowErr(line, 'una referencia no existe (cliente, proyecto o persona).');
    const p = table('project').get(r.project_id); if (!p) rowErr(line, 'una referencia no existe (cliente, proyecto o persona).');
    if (!(Number.isInteger(r.minutes) && r.minutes >= 1 && r.minutes <= 1440)) range(line, 'time_entry_minutes_check');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(r.date || '')) rowErr(line, 'un dato no tiene el formato esperado.');
    if (r.note && r.note.length > 1000) range(line, 'time_entry_note_len');
    const internal = !!table('client').get(p.client_id)?.is_internal;
    return () => ({ id: table('time_entry').insert({ member_id, project_id: p.id, task_id: null, date: r.date, minutes: r.minutes, billable: internal ? false : r.billable !== false,
      note: r.note || null, cost_rate_cents: mem.cost_rate_cents, bill_rate_cents: mem.bill_rate_cents, rate_currency: mem.rate_currency, invoice_id: null }).id });
  }
  // invoice
  if (!demoHas('facturacion:manage')) rowErr(line, 'no tenés permiso para crear este registro.');
  const cl = table('client').get(r.client_id); if (!cl) rowErr(line, 'una referencia no existe (cliente, proyecto o persona).');
  if (!r.issue_date) rowErr(line, 'falta la fecha de emisión.');
  const ext = String(r.external_number || '').trim(); if (!ext) rowErr(line, 'falta el número de la factura.');
  if (table('invoice').rows().some(x => x.external_number && x.external_number.trim().toLowerCase() === ext.toLowerCase()) || ctx.ext.has(ext.toLowerCase())) rowErr(line, 'esa factura ya se importó antes.');
  ctx.ext.add(ext.toLowerCase());
  const lines = (r.lines || []).map(l => ({ description: String(l.description || '').trim() || 'Factura importada', quantity: l.quantity ?? 1, unit_cents: l.unit_cents, project_id: l.project_id || null }));
  if (!lines.length) rowErr(line, 'la factura no tiene importe.');
  const currency = r.currency || base, tax_pct = Number(r.tax_pct) || 0, tot = A.invoiceTotals(lines.map(l => ({ ...l, amount_cents: A.lineAmount(l.quantity, l.unit_cents) })), tax_pct);
  if (tot.total_cents <= 0) rowErr(line, 'el total tiene que ser mayor a cero.');
  if (r.total_cents != null && Math.abs(tot.total_cents - r.total_cents) > 1) rowErr(line, `el total no cierra: con las líneas y el IVA da ${tot.total_cents / 100} y la planilla dice ${r.total_cents / 100}.`);
  const fx = currency === base ? 1 : r.fx_rate || A.rateOn(table('fx_rate').rows(), currency, r.issue_date, base);
  if (!(fx > 0)) rowErr(line, `falta el tipo de cambio de ${currency} al ${r.issue_date.split('-').reverse().join('/')}: agregá la columna «Tipo de cambio» o cargalo en Configuración.`);
  const paid = Math.min(Number(r.paid_cents) || 0, tot.total_cents);
  return () => {
    const inv = table('invoice').insert({ client_id: cl.id, number: null, external_number: ext, status: paid >= tot.total_cents ? 'paid' : 'issued', issue_date: r.issue_date,
      due_date: r.due_date || A.addDays(r.issue_date, 15), currency, fx_rate: fx, tax_pct, ...tot, fiscal_type: r.fiscal_type || 'none', fiscal_number: r.fiscal_number || null,
      cae: r.cae || null, notes: r.notes || null, paid_cents: paid, paid_at: paid >= tot.total_cents ? nowIso() : null, billing_entity_id: null });
    for (const l of lines) table('invoice_line').insert({ invoice_id: inv.id, ...l, amount_cents: A.lineAmount(l.quantity, l.unit_cents), period: null, expense_id: null, kind: 'other' });
    let pay = null;
    if (paid > 0) pay = table('payment').insert({ invoice_id: inv.id, date: r.paid_on || r.issue_date, amount_cents: paid, currency, fx_rate: fx, method: r.method || 'other',
      reference: null, note: 'Cobro importado', idempotency_key: uid('imp') }).id;
    return { id: inv.id, payment: pay };
  };
}

/** ¿Algo de lo importado ya se usó? (los mismos motivos y textos que private.import_blocker) */
function demoBlocker(b) {
  const te = new Set(demoRows.filter(r => r.batch_id === b.id && r.entity === 'time_entry').map(r => r.entity_id));
  const inv = new Set(demoRows.filter(r => r.batch_id === b.id && r.entity === 'invoice').map(r => r.entity_id));
  const pay = new Set(demoRows.filter(r => r.batch_id === b.id && r.entity === 'payment').map(r => r.entity_id));
  const proj = new Set(demoRows.filter(r => r.batch_id === b.id && r.entity === 'project').map(r => r.entity_id));
  const cli = new Set(demoRows.filter(r => r.batch_id === b.id && r.entity === 'client').map(r => r.entity_id));
  const con = new Set(demoRows.filter(r => r.batch_id === b.id && r.entity === 'contact').map(r => r.entity_id));
  const invs = table('invoice').rows(), dmy = d => d.split('-').reverse().join('/');
  for (const e of table('time_entry').rows()) if (te.has(e.id) && e.invoice_id) {
    const i = invs.find(x => x.id === e.invoice_id);
    if (i && i.status !== 'void') return `las horas del ${dmy(e.date)} ya están facturadas (factura ${i.number != null ? 'N° ' + i.number : i.external_number || 'en borrador'}). Sacalas primero de esa factura.`;
  }
  for (const i of invs) if (inv.has(i.id)) {
    if (i.status === 'void') return `la factura ${i.external_number} ya se anuló.`;
    if (table('payment').rows().some(p => p.invoice_id === i.id && !pay.has(p.id))) return `la factura ${i.external_number} tiene cobros cargados después de importarla. Borralos primero.`;
    if (table('time_entry').rows().some(e => e.invoice_id === i.id)) return `la factura ${i.external_number} ya tiene horas marcadas como facturadas.`;
  }
  for (const p of table('project').rows()) if (proj.has(p.id)) {
    const used = table('time_entry').rows().some(e => e.project_id === p.id && !te.has(e.id)) || table('task').rows().some(t => t.project_id === p.id)
      || table('invoice_line').rows().some(l => l.project_id === p.id && !inv.has(l.invoice_id)) || table('expense').rows().some(x => x.project_id === p.id)
      || table('allocation').rows().some(x => x.project_id === p.id) || table('content_item').rows().some(x => x.project_id === p.id)
      || table('project_fee').rows().filter(f => f.project_id === p.id).length > 1;
    if (used) return `el proyecto «${p.name}» ya tiene datos nuevos (horas, tareas, facturas, gastos o ajustes). Borralos primero o dejá la importación como está.`;
  }
  for (const c of table('client').rows()) if (cli.has(c.id)) {
    const by = (t, extra = () => true) => table(t).rows().some(x => x.client_id === c.id && extra(x));
    const used = by('project', x => !proj.has(x.id)) || by('invoice', x => !inv.has(x.id)) || by('contact', x => !con.has(x.id)) || by('expense') || by('activity')
      || by('client_access') || by('onboarding_item', x => !!x.done_at) || by('task') || by('deal') || by('proposal') || by('content_item') || by('kpi_snapshot')
      || by('share_link') || by('client_strategy');
    if (used) return `el cliente «${c.name}» ya tiene datos nuevos (proyectos, facturas, contactos, notas…). Borralos primero o dejá la importación como está.`;
  }
  return null;
}

export const demoApi = {
  async context() {
    await delay(160);
    return {
      clients: table('client').list().map(c => ({ id: c.id, name: c.name, legal_name: c.legal_name, currency: c.currency, archived_at: c.archived_at, is_internal: c.is_internal })),
      projects: table('project').list().map(p => ({ id: p.id, name: p.name, client_id: p.client_id, currency: p.currency, archived_at: p.archived_at })),
      members: table('member').list(m => m.kind !== 'ai').map(m => ({ id: m.id, name: m.name, email: m.email, active: m.active })),
      invoices: table('invoice').list(i => i.external_number).map(i => ({ external_number: i.external_number })),
      rates: table('fx_rate').list(),
    };
  },
  async begin(kind, file) {
    await delay(120);
    if (!I.KINDS.includes(kind)) fail('Tipo de importación desconocido.', '22023');
    if (!kindOk(kind)) deny(`No tenés permiso para importar ${NO_PERM[kind]}.`);
    const b = { id: uid('imp'), kind, file_name: file ? String(file).slice(0, 200) : null, created_by: demoMeId(), counts: {}, undone_at: null, created_at: nowIso() };
    demoBatches.unshift(b); return b.id;
  },
  async rows(batchId, entity, rows) {
    await delay(180);
    const b = ownBatch(batchId);
    if (!kindOk(b.kind)) deny('No tenés permiso para importar esto.');
    const allowed = entity === 'client' || (entity === 'project' && ['projects', 'time'].includes(b.kind)) || (entity === 'time_entry' && b.kind === 'time') || (entity === 'invoice' && b.kind === 'invoices');
    if (!allowed) fail('Este lote no importa ese tipo de filas.', '22023');
    if (rows.length > 500) fail('Mandá las filas de a 500 como máximo.', '22023');
    const ctx = { ext: new Set() };
    const plans = rows.map(r => demoPlan(entity, r, ctx));          // primero se valida todo…
    const done = plans.map(run => run());                             // …y después se escribe
    track(b, entity, done.map(x => x.id));
    track(b, 'contact', done.map(x => x.contact).filter(Boolean));
    track(b, 'payment', done.map(x => x.payment).filter(Boolean));
    return done.map(x => x.id);
  },
  async undo(batchId) {
    await delay(200);
    const b = demoBatches.find(x => x.id === batchId);
    if (!b || !(b.created_by === demoMeId() || manageOk(b.kind))) fail('La importación no existe o no tenés acceso.', 'P0002');
    if (b.undone_at) fail('Esta importación ya se deshizo.');
    const why = demoBlocker(b); if (why) fail('No se puede deshacer: ' + why);
    const need = { payment: 'facturacion:manage', invoice: 'facturacion:manage', project: 'proyectos:manage', contact: 'clientes:manage', client: 'clientes:manage' };
    const me = demoMeId(), ids = Object.fromEntries(['payment', 'invoice', 'time_entry', 'project', 'contact', 'client'].map(e => [e, idsOf(b, e)]));
    for (const [e, list] of Object.entries(ids)) {
      if (!list.length) continue;
      const ok = e === 'time_entry' ? list.every(id => demoHas('horas:manage_all') || (demoHas('horas:own') && table('time_entry').get(id).member_id === me)) : demoHas(need[e]);
      if (!ok) deny(`No tenés permiso para deshacer toda esta importación (${{ payment: 'cobros', invoice: 'facturas', time_entry: 'horas', project: 'proyectos', contact: 'contactos', client: 'clientes' }[e]}).`);
    }
    // todo o nada: ya se validó todo; ahora se borra en orden
    for (const id of ids.payment) table('payment').remove(id);
    const drop = (t, pred) => { const a = table(t).rows(); for (let i = a.length - 1; i >= 0; i--) if (pred(a[i])) a.splice(i, 1); };
    const invSet = new Set(ids.invoice), projSet = new Set(ids.project), cliSet = new Set(ids.client);
    drop('invoice_line', l => invSet.has(l.invoice_id)); drop('invoice', i => invSet.has(i.id));
    for (const id of ids.time_entry) table('time_entry').remove(id);
    drop('project_fee', f => projSet.has(f.project_id)); drop('project', p => projSet.has(p.id));
    for (const id of ids.contact) table('contact').remove(id);
    drop('onboarding_item', o => cliSet.has(o.client_id)); drop('client', c => cliSet.has(c.id));
    b.undone_at = nowIso();
    return Object.fromEntries(Object.entries(ids).map(([k, v]) => [k, v.length]).filter(([, n]) => n > 0));
  },
  async batches() {
    await delay(80);
    return demoBatches.filter(b => b.created_by === demoMeId() || manageOk(b.kind)).slice(0, 20).map(b => ({ ...b, counts: { ...b.counts } }));
  },
};
