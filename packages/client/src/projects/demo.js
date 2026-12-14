// projects: implementación de la demo (?demo) sobre la base en memoria. Devuelve y falla igual que ./real.js.
import * as A from '../../../core/src/agency.js';
import { EDIT, FEES, MANAGE, VIEW, editFeeOptional, monthName, nextAdjustAfter, normalizeProject, stripMoney, validateDeliverable, validateProject } from './model.js';
import { app, cfg } from '../../../ui/src/core.js';
import { clone, delay, demoHas, demoMeId, demoSettings, demoToday, deny, fail, requirePerm, table } from '../demo/db.js';

/** ¿El patch solo cambia el estado o el archivo del proyecto? (entonces no se revalidan rollover ni ajuste). */
export const isStatusPatch = patch => Object.keys(patch || {}).length > 0 && Object.keys(patch).every(k => ['status', 'end_on', 'archived_at'].includes(k));

/** Lo que se cambia con proyectos:edit sin proyectos:manage: las mismas columnas que private.project_edit_columns() en la base. */
export const EDIT_FIELDS = ['name', 'owner_id', 'co_owner_id', 'status', 'start_on', 'end_on'];

/** ¿El patch toca solo EDIT_FIELDS? (lo que puede guardar quien edita sin montos). */
export const isEditPatch = patch => Object.keys(patch || {}).length > 0 && Object.keys(patch).every(k => EDIT_FIELDS.includes(k));

/**
 * Meses de un retainer con la misma forma que la RPC retainer_periods: { period, fee_cents, included, rollover_in, used, invoice_id }.
 * billed: { [period]: invoice_id } (líneas `fee` en facturas no anuladas).
 */
export function computePeriods(p, periods, entries, fees, billed = {}) {
  return periods.map(per => { const r = A.retainerPeriod(p, per, entries, { fees }); return { period: per, fee_cents: r.fee_cents, included: r.included, rollover_in: r.rollover_in, used: r.used, invoice_id: billed[per] || null }; });
}

/**
 * Tramo del fee de un mensual que corrige «Corregir fee» (las mismas reglas que public.correct_project_fee): el de `feeId` o, sin él, el
 * vigente hoy (si el retainer todavía no empezó, el primero). Devuelve { fee_id, from, to, old_cents } (`to`: último mes del tramo, o null si
 * sigue) o null si no hay tramos.
 */
export function feeTramo(p, fees, today, feeId = null) {
  const mine = fees.filter(f => f.project_id === p.id).sort((a, b) => a.effective_on.localeCompare(b.effective_on));
  const cur = [A.periodOf(today), A.periodOf(p.start_on)].sort().pop();
  const f = feeId ? mine.find(x => x.id === feeId) : [...mine].reverse().find(x => x.effective_on <= cur) || mine[0];
  if (!f) return null;
  const next = mine.find(x => x.effective_on > f.effective_on);
  return { fee_id: f.id, from: f.effective_on, to: next ? A.addMonths(next.effective_on, -1) : null, old_cents: Number(f.fee_cents) || 0 };
}

// ================================================================ API de la demo (mismas reglas y mensajes)
const light = e => ({ project_id: e.project_id, member_id: e.member_id, date: e.date, minutes: e.minutes, billable: e.billable });

export const demoApi = {
  async list() {
    await delay(260); requirePerm(VIEW, 'No tenés permiso para ver proyectos.');
    const money = demoHas(FEES);
    return {
      projects: table('project').list().sort((a, b) => a.name.localeCompare(b.name)).map(p => (money ? p : stripMoney(p))),
      clients: table('client').list().map(c => ({ id: c.id, name: c.name, currency: c.currency, is_internal: c.is_internal, status: c.status, archived_at: c.archived_at })),
      members: table('member').list(m => m.kind !== 'ai').map(m => ({ id: m.id, name: m.name, active: m.active })),
      fees: money ? table('project_fee').list() : [],
      entries: table('time_entry').rows().map(light),
    };
  },
  async count() {
    const internal = new Set(table('client').rows().filter(c => c.is_internal).map(c => c.id));
    return table('project').rows().filter(p => p.status === 'active' && !p.archived_at && !internal.has(p.client_id)).length;
  },
  _checkRefs(row) {
    const c = table('client').get(row.client_id);
    if (!c) fail('El cliente no existe o no tenés acceso.', 'P0002');
    if (c.archived_at) fail('El cliente está archivado: restauralo antes de sumarle proyectos.');
    for (const id of A.projectOwnerIds(row)) if (!table('member').get(id)) fail('La persona responsable no existe.', 'P0002');
  },
  async create(row) {
    await delay(); requirePerm(MANAGE, 'No tenés permiso para crear proyectos.');
    const r = normalizeProject({ status: 'active', archived_at: null, co_owner_id: null, ...row, ...A.normalizeOwners(row.owner_id, row.co_owner_id) }), err = validateProject(r, { internal: !!table('client').get(r.client_id)?.is_internal }); if (err) fail(err);
    this._checkRefs(r);
    const p = table('project').insert(r);
    if (p.kind === 'retainer') table('project_fee').insert({ project_id: p.id, effective_on: A.periodOf(p.start_on), fee_cents: p.fee_cents, reason: 'alta' });   // en la base lo hace un trigger
    return p;
  },
  async update(id, patch, msg = 'No tenés permiso para editar proyectos.') {
    await delay();
    if (!demoHas(MANAGE)) {   // proyectos:edit: solo lo no económico (en la base: RLS module_update + disparador y_project_edit_scope)
      requirePerm(EDIT, msg);
      if (!isEditPatch(patch)) deny('Solo podés cambiar el nombre, los responsables, las fechas y el estado del proyecto. El fee, la moneda, las horas y los ajustes los cambia quien administra proyectos.');
    }
    const cur = table('project').get(id); if (!cur) fail('El proyecto no existe o no tenés acceso.', 'P0002');
    if (patch.kind && patch.kind !== cur.kind) fail('No se puede cambiar el tipo de un proyecto que ya existe. Creá uno nuevo.');
    const r = normalizeProject({ ...cur, ...patch });
    Object.assign(r, A.normalizeOwners(r.owner_id, r.co_owner_id));   // en la base: disparador a_project_owners
    const err = validateProject(r, { skipContract: isStatusPatch(patch), internal: !!table('client').get(r.client_id)?.is_internal, feeOptional: editFeeOptional(cur, patch) }); if (err) fail(err);
    this._checkRefs(r);
    // en la base: b_project_money_edit (moneda, fee o precio piden proyectos:fees; el fee de un mensual corrige el tramo vigente)
    const money = r.currency !== cur.currency || (r.fee_cents ?? null) !== (cur.fee_cents ?? null) || (cur.kind === 'one_off' && (r.hourly_rate_cents ?? null) !== (cur.hourly_rate_cents ?? null));
    if (money && !demoHas(FEES)) fail(r.currency !== cur.currency ? 'No tenés permiso para cambiar la moneda del proyecto.' : 'No tenés permiso para ver ni corregir fees.', '42501');
    if (money && cur.archived_at && r.archived_at) fail('El proyecto está archivado: restauralo para corregir el fee o la moneda.');
    if (cur.kind === 'retainer' && (r.fee_cents ?? null) !== (cur.fee_cents ?? null)) {
      const t = feeTramo(cur, table('project_fee').list(f => f.project_id === id), demoToday());
      if (t) {
        table('project_fee').update(t.fee_id, { fee_cents: r.fee_cents });
        table('project_fee_correction').insert({ project_id: id, fee_id: t.fee_id, field: 'fee_cents', effective_on: t.from, old_cents: t.old_cents, new_cents: r.fee_cents, note: null, member_id: demoMeId(),
          old_currency: cur.currency, new_currency: r.currency });
      } else table('project_fee').insert({ project_id: id, effective_on: A.periodOf(r.start_on), fee_cents: r.fee_cents, reason: 'alta' });
    }
    if (cur.kind === 'one_off') for (const f of ['fee_cents', 'hourly_rate_cents']) if ((r[f] ?? null) !== (cur[f] ?? null))   // en la base: z_project_fee_correction_log
      table('project_fee_correction').insert({ project_id: id, fee_id: null, field: f, effective_on: null, old_cents: cur[f] ?? null, new_cents: r[f] ?? null, note: null, member_id: demoMeId(),
        old_currency: cur.currency, new_currency: r.currency });
    if (r.currency !== cur.currency && (r.fee_cents ?? null) === (cur.fee_cents ?? null) && (r.hourly_rate_cents ?? null) === (cur.hourly_rate_cents ?? null))
      table('project_fee_correction').insert({ project_id: id, fee_id: null, field: 'currency', effective_on: null, old_cents: null, new_cents: null, note: null, member_id: demoMeId(),
        old_currency: cur.currency, new_currency: r.currency });
    return table('project').update(id, r);
  },
  async setArchived(id, archived) { return this.update(id, { archived_at: archived ? new Date().toISOString() : null }, 'No tenés permiso para archivar proyectos.'); },
  async remove(id) {
    await delay(150); requirePerm(MANAGE, 'No tenés permiso para eliminar proyectos.');
    if (!table('project').get(id)) fail('El proyecto no existe o no tenés acceso.', 'P0002');
    if (['time_entry', 'expense', 'invoice_line'].some(t => { try { return table(t).list(x => x.project_id === id).length; } catch { return 0; } })) fail('Tiene datos asociados', '23503');
    table('project_deliverable').list(d => d.project_id === id).forEach(d => { table('deliverable_log').list(l => l.deliverable_id === d.id).forEach(l => table('deliverable_log').remove(l.id)); table('project_deliverable').remove(d.id); });
    ['project_fee', 'task', 'allocation'].forEach(t => { try { table(t).list(x => x.project_id === id).forEach(x => table(t).remove(x.id)); } catch {} });   // en la base: ON DELETE CASCADE
    try { table('content_item').list(x => x.project_id === id).forEach(x => table('content_item').update(x.id, { project_id: null })); } catch {}
    table('project').remove(id);
  },
  async applyAdjustment(id, effective_on, fee_cents, reason) {
    await delay(); requirePerm(MANAGE, 'No tenés permiso para ajustar fees.');
    const p = table('project').get(id); if (!p) fail('El proyecto no existe o no tenés acceso.', 'P0002');
    if (p.kind !== 'retainer') fail('Solo los proyectos mensuales tienen ajustes de fee.');
    if (!(Number.isInteger(fee_cents) && fee_cents > 0)) fail('Escribí el fee nuevo.');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(effective_on || '')) fail('Elegí desde qué mes vale el ajuste.');
    const eff = A.periodOf(effective_on);
    if (table('project_fee').list(f => f.project_id === id && A.periodOf(f.effective_on) === eff).length)
      fail(`Ya hay un fee desde ${monthName(eff)}: un ajuste empieza en un mes sin fee. Para arreglar un monto mal cargado, usá «Corregir fee».`);
    // todo o nada: se valida antes y después se escribe
    table('project_fee').insert({ project_id: id, effective_on: eff, fee_cents, reason: String(reason || '').trim() || 'ajuste' });
    table('project').update(id, { fee_cents: A.feeFor(p, A.periodOf(demoToday()), table('project_fee').list(f => f.project_id === id)), next_adjust_on: nextAdjustAfter(p, eff) });
  },
  async correctFee(id, fee_cents, fee_id = null, note = '', dry = false) {
    await delay(); requirePerm(MANAGE, 'No tenés permiso para corregir fees.'); requirePerm(FEES, 'No tenés permiso para ver ni corregir fees.');
    const p = table('project').get(id); if (!p) fail('El proyecto no existe o no tenés acceso.', 'P0002');
    if (p.archived_at) fail('El proyecto está archivado: restauralo para corregir el fee.');
    if (!(Number.isInteger(fee_cents) && fee_cents >= 0)) fail('El fee tiene que ser un importe de 0 o más.', '22023');
    const n = String(note || '').trim(); if (n.length > 200) fail('La nota puede tener hasta 200 caracteres.', '22023');
    const inv = new Map(table('invoice').list().map(i => [i.id, i])), live = l => l.project_id === id && inv.get(l.invoice_id) && inv.get(l.invoice_id).status !== 'void';
    const invoices = new Set(table('invoice_line').list(live).map(l => l.invoice_id)).size;
    let r;
    if (p.kind === 'retainer') {
      const t = feeTramo(p, table('project_fee').list(f => f.project_id === id), demoToday(), fee_id);
      if (!t) fail('Ese tramo del fee no es de este proyecto.', 'P0002');
      const next = t.to ? A.addMonths(t.to, 1) : null;
      const billed = new Set(table('invoice_line').list(l => live(l) && l.kind === 'fee' && l.period >= t.from && (!next || l.period < next)).map(l => l.period)).size;
      r = { project_id: id, kind: 'retainer', field: 'fee_cents', ...t, new_cents: fee_cents, billed, invoices, currency: p.currency, dry_run: dry };
    } else {
      const field = p.pricing === 'fixed' ? 'fee_cents' : 'hourly_rate_cents';
      r = { project_id: id, kind: p.kind, field, fee_id: null, from: p.start_on, to: null, old_cents: p[field] ?? null, new_cents: fee_cents,
        billed: invoices, invoices, currency: p.currency, dry_run: dry };
    }
    if (dry) return r;
    if (fee_cents === r.old_cents) fail(r.field === 'hourly_rate_cents' ? 'La tarifa nueva es igual a la actual.' : 'El fee nuevo es igual al actual.');
    if (p.kind === 'retainer') {
      table('project_fee').update(r.fee_id, { fee_cents });
      table('project').update(id, { fee_cents: A.feeFor(p, [A.periodOf(demoToday()), A.periodOf(p.start_on)].sort().pop(), table('project_fee').list(f => f.project_id === id)) });
    } else table('project').update(id, { [r.field]: fee_cents });
    table('project_fee_correction').insert({ project_id: id, fee_id: r.fee_id, field: r.field, effective_on: p.kind === 'retainer' ? r.from : null, old_cents: r.old_cents,
      new_cents: fee_cents, note: n || null, member_id: demoMeId(), old_currency: p.currency, new_currency: p.currency });
    return r;
  },
  async corrections(id) {
    await delay(80); if (!demoHas(FEES)) return [];
    return table('project_fee_correction').list(x => x.project_id === id).sort((a, b) => b.created_at.localeCompare(a.created_at));
  },
  async fees(id) { await delay(120); if (!demoHas(FEES)) return []; return table('project_fee').list(f => f.project_id === id).sort((a, b) => b.effective_on.localeCompare(a.effective_on)); },
  async periods(p, periods, fees) {
    await delay(160);
    const voided = new Set(table('invoice').rows().filter(i => i.status === 'void').map(i => i.id)), billed = {};
    for (const l of table('invoice_line').rows()) if (l.project_id === p.id && l.kind === 'fee' && l.period && !voided.has(l.invoice_id)) billed[l.period] = l.invoice_id;
    const full = table('project').get(p.id) || p, rows = computePeriods(full, periods, table('time_entry').rows().filter(e => e.project_id === p.id).map(light), table('project_fee').list(f => f.project_id === p.id), billed);
    return demoHas(FEES) ? rows : rows.map(r => ({ ...r, fee_cents: null }));   // como retainer_periods sin proyectos:fees
  },
  async deliverables() { await delay(60); return { deliverables: clone(table('project_deliverable').list()), logs: clone(table('deliverable_log').list()) }; },
  async saveDeliverable({ id, ...row }) {
    await delay(); requirePerm(MANAGE, 'No tenés permiso para cambiar los entregables.');
    const r = { ...row, name: String(row.name ?? '').trim() }, err = validateDeliverable(r); if (err) fail(err);
    if (!table('project').get(r.project_id)) fail('El proyecto no existe o no tenés acceso.', 'P0002');
    if (id && !table('project_deliverable').get(id)) fail('El entregable no existe o no tenés acceso.', 'P0002');
    return id ? table('project_deliverable').update(id, r) : table('project_deliverable').insert(r);
  },
  async removeDeliverable(id) {
    await delay(150); requirePerm(MANAGE, 'No tenés permiso para cambiar los entregables.');
    if (!table('project_deliverable').get(id)) fail('El entregable no existe o no tenés acceso.', 'P0002');
    table('deliverable_log').list(l => l.deliverable_id === id).forEach(l => table('deliverable_log').remove(l.id));   // en la base: ON DELETE CASCADE
    table('project_deliverable').remove(id);
  },
  async setDone(id, period, done) {
    await delay(100);
    const d = table('project_deliverable').get(id); if (!d) fail('El entregable no existe o no tenés acceso.', 'P0002');
    if (!(demoHas(MANAGE) || demoHas(EDIT) || A.isProjectOwner(table('project').get(d.project_id), demoMeId()))) deny('No tenés permiso para marcar entregables de este proyecto.');
    if (!period) fail('Elegí el mes.');
    if (!(Number.isInteger(done) && done >= 0 && done <= 99999)) fail('La cantidad entregada tiene que ser un número entre 0 y 99.999.');
    const per = A.periodOf(period), row = table('deliverable_log').list(l => l.deliverable_id === id && l.period === per)[0];
    if (!done) { if (row) table('deliverable_log').remove(row.id); return 0; }
    if (row) table('deliverable_log').update(row.id, { done, updated_at: new Date().toISOString() });
    else table('deliverable_log').insert({ deliverable_id: id, period: per, done, updated_at: new Date().toISOString() });
    return done;
  },
  async monthEntries(id, period) { await delay(120); const end = A.periodEnd(period); return table('time_entry').list(e => e.project_id === id && e.date >= period && e.date <= end).map(light); },
  async openTasks(id) { await delay(120); return table('task').list(t => t.project_id === id && t.status !== 'done').sort((a, b) => (a.end_date || '').localeCompare(b.end_date || '')); },
  async finance(p, from, fees) {
    await delay(160);
    if (!demoHas('finanzas:view') || !demoHas(FEES)) fail('No tenés permiso para ver la rentabilidad.', '42501');
    const today = app().today, { currency: base, report_currency } = demoSettings(), currency = cfg.REPORT_CURRENCY || report_currency;
    const ctx = { today, base, projectOnly: true, fees, rates: table('fx_rate').list(),
      entries: table('time_entry').list(e => e.project_id === p.id),
      expenses: table('expense').list(x => x.project_id === p.id && x.date >= from) };
    const months = A.periodsBetween(from, A.periodOf(today)).map(period => ({ period, ...A.profitabilityToDate([p], period, currency, ctx) }));
    return A.profitWindow({ currency, months });
  },
};
