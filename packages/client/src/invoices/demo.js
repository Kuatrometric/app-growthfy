// invoices: implementación de la demo (?demo) sobre la base en memoria. Devuelve y falla igual que ./real.js.
import * as A from '../../../core/src/agency.js';
import * as ARCA from '../../../core/src/arca.js';
import { LABELS, app, pickCols } from '../../../ui/src/core.js';
import { LINE_COLS, MANAGE, NO_PERM, arcaConfigErrors, arcaPosFor, arcaState, base, defaultFiscal, draftFieldErrors, duplicatedPeriod, entityErrors, feeDescription, headOf, isPeriodBilled, needsCreditNote, paymentFieldErrors } from './model.js';
import { delay, demoSettings, demoToday, fail, requirePerm, table } from '../demo/db.js';

/** Validación de un cobro. Devuelve el primer mensaje o ''. */
export const paymentError = args => Object.values(paymentFieldErrors(args))[0] || '';

/** Validación de un borrador antes de guardarlo o emitirlo. Devuelve el primer mensaje o ''. */
export const draftError = (f, opts) => Object.values(draftFieldErrors(f, opts))[0] || '';

// La demo aplica las mismas reglas que las RPC, entera o nada: primero valida todo y recién después escribe. Se exporta para apps/app/features/invoices/billing.test.mjs.
export const demoApi = {
  async load() {
    await delay();
    return { invoices: table('invoice').list(), lines: table('invoice_line').list(), payments: table('payment').list(), clients: table('client').list(),
      projects: table('project').list(), fees: table('project_fee').list(), rates: table('fx_rate').list(), expenses: table('expense').list(x => x.rebillable),
      entities: table('billing_entity').list(), arcaConfigs: table('arca_config').list(), arcaDocs: table('arca_document').list() };
  },
  async saveArcaConfig(id, row) {
    await delay(150); requirePerm(MANAGE, NO_PERM);
    const cur = id ? table('arca_config').get(id) : null;
    const err = Object.values(arcaConfigErrors({ ...cur, ...row }))[0]; if (err) fail(err);
    if (!id && table('arca_config').find(c => (c.billing_entity_id || null) === (row.billing_entity_id || null))) fail('Ese emisor ya tiene ARCA configurado.', '23505');
    if (!id) return table('arca_config').insert({ provider: 'wsfe', environment: 'homologacion', credentials_set_at: null, cert_expires_at: null, csr_pending_at: null,
      last_test_at: null, last_test_ok: null, last_test_message: null, export_point_of_sale: null, ...row });
    const patch = { ...row };
    if (row.environment && row.environment !== cur.environment) Object.assign(patch, { credentials_set_at: null, cert_expires_at: null, csr_pending_at: null });
    if ((row.environment && row.environment !== cur.environment) || (row.point_of_sale && Number(row.point_of_sale) !== Number(cur.point_of_sale))
      || ('export_point_of_sale' in row && (row.export_point_of_sale ?? null) !== (cur.export_point_of_sale ?? null)))
      Object.assign(patch, { last_test_at: null, last_test_ok: null, last_test_message: null });
    return table('arca_config').update(id, patch);
  },
  async removeArcaConfig(id) { await delay(150); requirePerm(MANAGE, NO_PERM); table('arca_config').remove(id); },
  /** La demo simula la Edge Function arca: homologación, sin red. Mismas validaciones (packages/core/src/arca.js) y mismos textos. */
  async arca(action, body) {
    await delay(400); requirePerm(MANAGE, NO_PERM);
    const issuerOfCfg = c => { const e = c.billing_entity_id ? table('billing_entity').get(c.billing_entity_id) : null, s = demoSettings();
      return e ? { name: e.legal_name || e.name, cuit: e.cuit, tax_condition: e.tax_condition } : { name: s.legal_name || app().tenant?.name, cuit: s.cuit, tax_condition: s.tax_condition }; };
    if (['test', 'csr', 'save_certificate', 'clear_credentials'].includes(action)) {
      const c = table('arca_config').get(body.config_id); if (!c) fail('La configuración de ARCA no existe.', 'P0002');
      const iss = issuerOfCfg(c);
      if (action !== 'clear_credentials' && !ARCA.validCuit(iss.cuit)) fail(`Falta el CUIT de «${iss.name || 'la agencia'}» (o no es válido): cargalo en sus datos fiscales.`);
      if (action === 'clear_credentials') { table('arca_config').update(c.id, { credentials_set_at: null, cert_expires_at: null, csr_pending_at: null, last_test_at: null, last_test_ok: null, last_test_message: null }); return { ok: true }; }
      if (action === 'csr') {
        table('arca_config').update(c.id, { csr_pending_at: new Date().toISOString() });
        return { csr: `-----BEGIN CERTIFICATE REQUEST-----\nDEMO: en la demo no se genera un pedido real (CUIT ${iss.cuit}).\n-----END CERTIFICATE REQUEST-----\n`, filename: `growthfy-${iss.cuit}.csr` };
      }
      if (action === 'save_certificate') {
        if (!String(body.cert || '').trim()) fail('El archivo no es un certificado válido (.crt o .pem que descargaste de ARCA).', '22023');
        if (!body.key && !c.csr_pending_at) fail('Primero generá el pedido de certificado (CSR) o subí también la clave privada.');
        const exp = new Date(Date.now() + 2 * 365 * 864e5).toISOString();
        table('arca_config').update(c.id, { credentials_set_at: new Date().toISOString(), cert_expires_at: exp, csr_pending_at: null, last_test_at: null, last_test_ok: null, last_test_message: null });
        return { ok: true, expires_at: exp };
      }
      if (!c.credentials_set_at) fail(`Falta el certificado de ARCA de «${iss.name || 'la agencia'}».`);
      const tipo = iss.tax_condition === 'RI' ? 1 : 11, last = Math.max(0, ...table('arca_document').list(d => d.config_id === c.id && d.cbte_tipo === tipo && d.cbte_nro).map(d => d.cbte_nro));
      const r = { ok: true, message: `Conexión correcta con ARCA (homologación, simulada en la demo). Último ${ARCA.CBTE_NAME[tipo]} del punto de venta ${c.point_of_sale}: ${last || 'ninguno'}.` };
      if (c.export_point_of_sale) {   // como la Edge Function: con punto de venta de exportación también se prueba WSFEX
        const lastE = Math.max(0, ...table('arca_document').list(d => d.config_id === c.id && d.cbte_tipo === ARCA.CBTE_TIPO.invoice.E && d.point_of_sale === c.export_point_of_sale && d.cbte_nro).map(d => d.cbte_nro));
        r.message += ` Exportación: última Factura E del punto de venta ${c.export_point_of_sale}: ${lastE || 'ninguna'}.`;
      }
      table('arca_config').update(c.id, { last_test_at: new Date().toISOString(), last_test_ok: true, last_test_message: r.message });
      return r;
    }
    const kind = action === 'credit_note' ? 'credit_note' : 'invoice';
    const inv = table('invoice').get(body.invoice_id); if (!inv) fail('La factura no existe o no tenés acceso.', 'P0002');
    if (inv.fiscal_type === 'none') fail('La factura es «Sin comprobante fiscal»: no se emite en ARCA.');
    if (inv.number == null && inv.external_number) fail('Es una factura importada de otro sistema (N° externo): ya tiene su comprobante fiscal y no se emite en ARCA desde Growthfy.');
    if (inv.status === 'draft') fail('Primero emití la factura en Growthfy: ARCA autoriza comprobantes con número y líneas ya fijos.');
    if (inv.status === 'void') fail('La factura está anulada.');
    const c = table('arca_config').find(x => (x.billing_entity_id || null) === (inv.billing_entity_id || null)), iss = c ? issuerOfCfg(c) : null;
    const who = (inv.billing_entity_id ? table('billing_entity').get(inv.billing_entity_id)?.legal_name || table('billing_entity').get(inv.billing_entity_id)?.name : demoSettings().legal_name) || 'la agencia';
    if (!c) fail(`Configurá ARCA para «${who}» (punto de venta y certificado) antes de emitir.`);
    // La Factura E (exportación) usa otro servicio de ARCA (WSFEX) y su propio punto de venta.
    if (inv.fiscal_type === 'E' && kind === 'invoice' && !c.export_point_of_sale) fail(`Falta el punto de venta de exportación de «${who}»: cargalo en Entidades facturadoras → ARCA (en ARCA tiene que ser «Comprobantes de Exportación - Web Services»).`);
    if (!c.credentials_set_at) fail(`Falta el certificado de ARCA de «${who}»: cargalo en Entidades facturadoras → ARCA.`);
    const docs = table('arca_document'), orig = docs.find(d => d.invoice_id === inv.id && d.kind === 'invoice');
    let reason = null;
    if (kind === 'invoice') {
      if (orig?.status === 'authorized') return { doc: orig };
      if (!orig && String(inv.cae || '').trim()) fail('La factura ya tiene un CAE cargado a mano. Si ya la emitiste en ARCA, no la emitas de nuevo; si ese CAE está mal, borralo y guardá antes de emitir.');
    } else {
      reason = String(body.reason || '').trim();
      if (orig?.status !== 'authorized') fail('La factura no tiene CAE de ARCA: anulala directamente.');
      if (Number(inv.paid_cents) > 0) fail('La factura tiene cobros: borralos antes de anularla.');
      if (reason.length < 3) fail('Escribí el motivo de la anulación.', '22023');
    }
    const lines = table('invoice_line').list(l => l.invoice_id === inv.id), client = table('client').get(inv.client_id) || {};
    const prev = docs.find(d => d.invoice_id === inv.id && d.kind === kind);
    // punto de venta: la nota de crédito va al de su factura; la Factura E, al de exportación
    const pos = kind === 'credit_note' ? orig.point_of_sale : arcaPosFor(inv, c);
    const built = ARCA.buildRequest({ kind, invoice: inv, lines, client, issuer: iss, base_currency: demoSettings().currency, today: demoToday(), point_of_sale: pos, cbte_nro: 1, original: orig });
    const base = { invoice_id: inv.id, config_id: c.id, kind, environment: 'homologacion', provider: c.provider, cuit: iss.cuit, point_of_sale: pos, reason,
      attempts: (prev?.attempts || 0) + 1, attempted_at: new Date().toISOString(), observations: [], errors: [] };
    const save = row => (prev ? table('arca_document').update(prev.id, row) : table('arca_document').insert(row));
    if (built.error) return { doc: save({ ...base, status: 'error', cbte_tipo: ARCA.CBTE_TIPO[kind][inv.fiscal_type] || null, cbte_nro: prev?.cbte_nro || null, message: built.error }) };
    const tipo = built.cab.CbteTipo, nro = Math.max(0, ...docs.list(d => d.config_id === c.id && d.cbte_tipo === tipo && d.point_of_sale === pos && d.status === 'authorized').map(d => d.cbte_nro)) + 1;
    const cae = String(70000000000000 + Math.floor(Math.random() * 9e12)), date = built.summary.date;
    const doc = save({ ...base, status: 'authorized', cbte_tipo: tipo, cbte_nro: nro, cbte_fch: date, cae, cae_due: A.addDays(date, 10), authorized_at: new Date().toISOString(),
      message: 'Autorizada por ARCA (homologación simulada en la demo).',
      qr_url: ARCA.qrUrl(ARCA.qrPayload({ ...built.summary, cuit: iss.cuit, point_of_sale: pos, cbte_tipo: tipo, cbte_nro: nro, cae })) });
    if (kind === 'invoice') table('invoice').update(inv.id, { cae, fiscal_number: ARCA.fiscalNumber(pos, nro) });
    else {
      for (const x of table('expense').rows()) if (x.invoice_id === inv.id) x.invoice_id = null;
      table('invoice').update(inv.id, { status: 'void', notes: [inv.notes, `Anulada con la nota de crédito ${ARCA.fiscalNumber(pos, nro)} (CAE ${cae}): ${reason}`].filter(Boolean).join('\n') });
    }
    return { doc };
  },
  async saveEntity(id, row) {
    await delay(150); requirePerm(MANAGE, NO_PERM);
    const err = Object.values(entityErrors({ ...(id ? table('billing_entity').get(id) : {}), ...row }, demoToday()))[0]; if (err) fail(err);
    return id ? table('billing_entity').update(id, row) : table('billing_entity').insert({ ...row, archived_at: null });
  },
  async removeEntity(id) {
    await delay(150); requirePerm(MANAGE, NO_PERM);
    if (table('invoice').list(i => i.billing_entity_id === id).length) fail('Tiene facturas asociadas', '23503');
    table('billing_entity').remove(id);
  },
  _checkLines(lines, invoiceId, header) {
    const invs = table('invoice').rows(), all = table('invoice_line').rows().filter(l => l.invoice_id !== invoiceId);
    const used = new Set();
    const dup = duplicatedPeriod(lines);
    if (dup) fail(`«${dup.description}»: ese mes está dos veces en la factura.`);
    for (const l of lines) {
      if (l.kind === 'fee' && l.project_id && l.period && isPeriodBilled(l.project_id, l.period, all, invs))
        fail(`«${l.description}»: ese mes ya está facturado en otra factura.`);
      if (l.expense_id) {
        const x = table('expense').get(l.expense_id);
        if (!x) fail('Uno de los gastos ya no existe. Quitalo de la factura.', 'P0002');
        if (x.invoice_id && x.invoice_id !== invoiceId) fail(`El gasto «${x.description}» ya está en otra factura.`);
        if (used.has(x.id) || !x.rebillable || x.client_id !== header.client_id || x.currency !== header.currency
            || l.kind !== 'expense' || Number(l.quantity) !== 1 || Number(l.unit_cents) !== Number(x.amount_cents))
          fail('Revisá los gastos. Cada uno debe corresponder al cliente, la moneda y el importe original y aparecer una sola vez.');
        used.add(x.id);
      }
    }
  },
  async saveDraft(f, originalLines) {
    await delay(); requirePerm(MANAGE, NO_PERM);
    const err = draftError(f); if (err) fail(err);
    if (f.id && table('invoice').get(f.id)?.status !== 'draft') fail('Solo se pueden editar borradores. Para corregir una factura emitida, anulala y hacé una nueva.');
    if (f.id && originalLines) {
      const ids = table('invoice_line').list(l => l.invoice_id === f.id).map(l => l.id).sort();
      if (JSON.stringify(ids) !== JSON.stringify(originalLines.map(l => l.id).sort()))
        fail('El detalle cambió o se cargó incompleto. Actualizá Facturación y volvé a abrir el borrador.');
    }
    this._checkLines(f.lines, f.id, f);
    const detail = f.lines.map((l, i) => ({ ...pickCols(l, LINE_COLS), line_no: i + 1, amount_cents: A.lineAmount(l.quantity, l.unit_cents) }));
    const head = { ...headOf(f), ...A.invoiceTotals(detail, f.tax_pct) };
    const inv = f.id ? table('invoice').update(f.id, head)
      : table('invoice').insert({ ...head, number: null, status: 'draft', fx_rate: null, paid_cents: 0, paid_at: null });
    const lines = table('invoice_line').rows();
    for (let i = lines.length - 1; i >= 0; i--) if (lines[i].invoice_id === inv.id) lines.splice(i, 1);
    for (const l of detail) table('invoice_line').insert({ ...l, invoice_id: inv.id });
    const now = new Set(f.lines.map(l => l.expense_id).filter(Boolean));
    for (const x of table('expense').rows()) { if (x.invoice_id === inv.id && !now.has(x.id)) x.invoice_id = null; if (now.has(x.id)) x.invoice_id = inv.id; }
    return inv.id;
  },
  async saveFiscal(id, v) {
    await delay(); requirePerm(MANAGE, NO_PERM);
    const inv = table('invoice').get(id); if (!inv) fail('No existe o no tenés acceso.', 'P0002');
    if (inv.status === 'void') fail('La factura está anulada: no se puede modificar.');
    if (arcaState(inv, table('arca_document').rows()).key === 'authorized' && ((v.cae ?? inv.cae) !== inv.cae || (v.fiscal_number ?? inv.fiscal_number) !== inv.fiscal_number))
      fail('La factura está emitida en ARCA: el CAE y el número fiscal no se cambian.');
    table('invoice').update(id, v);
  },
  async fromPeriod(projectId, period) {
    await delay(); requirePerm(MANAGE, NO_PERM);
    const p = table('project').get(projectId); if (!p) fail('No existe o no tenés acceso.', 'P0002');
    const cl = table('client').get(p.client_id);
    if (p.kind !== 'retainer') fail('Solo los proyectos mensuales se facturan por mes.');
    if (cl?.is_internal) fail('Los proyectos internos no se facturan.');
    if (!A.retainerRunsIn(p, period)) fail('El proyecto mensual no corre en ese mes.');
    if (isPeriodBilled(p.id, period, table('invoice_line').rows(), table('invoice').rows())) fail(`${feeDescription(p, period)}: ese mes ya está facturado.`);
    const fee = A.feeFor(p, period, table('project_fee').rows());
    const { fiscal_type, tax_pct } = defaultFiscal(cl.tax_condition, demoSettings().tax_condition);
    const line = { description: feeDescription(p, period), quantity: 1, unit_cents: fee, amount_cents: fee, kind: 'fee', project_id: p.id, period, expense_id: null };
    const inv = table('invoice').insert({ client_id: cl.id, number: null, status: 'draft', issue_date: null, due_date: null, currency: p.currency, fx_rate: 1, tax_pct,
      ...A.invoiceTotals([line], tax_pct), fiscal_type, fiscal_number: null, cae: null, notes: null, paid_cents: 0, paid_at: null });
    table('invoice_line').insert({ ...line, invoice_id: inv.id });
    return inv.id;
  },
  async issue(id) {
    await delay(); requirePerm(MANAGE, NO_PERM);
    const inv = table('invoice').get(id); if (!inv) fail('No existe o no tenés acceso.', 'P0002');
    if (inv.status !== 'draft') fail('La factura ya fue emitida.');
    const lines = table('invoice_line').list(l => l.invoice_id === id);
    const err = draftError({ ...inv, lines }, { issuing: true }); if (err) fail(err);
    this._checkLines(lines, id, inv);
    const issue_date = inv.issue_date || demoToday(), due_date = inv.due_date || A.addDays(issue_date, 15);
    const fx = A.rateOn(table('fx_rate').rows(), inv.currency, issue_date, demoSettings().currency);
    if (fx == null) fail(`Falta el tipo de cambio de ${inv.currency} al ${issue_date}. Cargalo en Agencia → Tipos de cambio.`);
    const number = Math.max(0, ...table('invoice').rows().map(i => Number(i.number) || 0)) + 1;
    return table('invoice').update(id, { status: 'issued', number, issue_date, due_date, fx_rate: fx, ...A.invoiceTotals(lines, inv.tax_pct) });
  },
  async void(id, reason) {
    await delay(); requirePerm(MANAGE, NO_PERM);
    const inv = table('invoice').get(id); if (!inv) fail('No existe o no tenés acceso.', 'P0002');
    if (inv.status !== 'issued') fail(inv.status === 'draft' ? 'Un borrador no se anula: eliminalo.' : 'Solo se pueden anular facturas emitidas sin cobros.');
    if (table('payment').rows().some(p => p.invoice_id === id)) fail('La factura tiene cobros: eliminalos antes de anularla.');
    if (String(reason || '').trim().length < 3) fail('Escribí el motivo de la anulación.');
    const st = arcaState(inv, table('arca_document').rows());
    if (needsCreditNote(st)) fail('La factura tiene CAE de ARCA: para anularla hay que emitir una nota de crédito («Anular con nota de crédito»).');
    if (st.key === 'pending' || (st.key === 'error' && st.doc?.cbte_nro)) fail('La emisión en ARCA quedó sin confirmar: reintentala para saber si se autorizó antes de anular la factura.');
    for (const x of table('expense').rows()) if (x.invoice_id === id) x.invoice_id = null;
    return table('invoice').update(id, { status: 'void', notes: [inv.notes, 'Anulada: ' + reason.trim()].filter(Boolean).join('\n') });
  },
  async removeDraft(id) {
    await delay(); requirePerm(MANAGE, NO_PERM);
    const inv = table('invoice').get(id); if (!inv) fail('No existe o no tenés acceso.', 'P0002');
    if (inv.status !== 'draft') fail('Solo se pueden eliminar borradores. Una factura emitida se anula.');
    for (const x of table('expense').rows()) if (x.invoice_id === id) x.invoice_id = null;
    const lines = table('invoice_line').rows();
    for (let i = lines.length - 1; i >= 0; i--) if (lines[i].invoice_id === id) lines.splice(i, 1);
    table('invoice').remove(id);
  },
  async recordPayment(p) {
    await delay(); requirePerm(MANAGE, NO_PERM);
    const again = table('payment').find(x => x.idempotency_key === p.idempotency_key);
    if (again) return again;                                     // misma clave → mismo cobro (doble clic, reintento)
    const inv = table('invoice').get(p.invoice_id); if (!inv) fail('No existe o no tenés acceso.', 'P0002');
    const err = paymentError({ status: inv.status, amount_cents: p.amount_cents, balance_cents: A.balanceOf(inv), date: p.date, issue_date: inv.issue_date,
      fx_rate: p.fx_rate, currency: inv.currency, baseCurrency: demoSettings().currency });
    if (err) fail(err);
    if (!LABELS.payMethod[p.method]) fail('Elegí cómo te pagaron.');
    const pay = table('payment').insert({ invoice_id: inv.id, date: p.date, amount_cents: p.amount_cents, currency: inv.currency,
      fx_rate: inv.currency === demoSettings().currency ? 1 : Number(p.fx_rate), method: p.method, reference: p.reference || null, note: p.note || null, idempotency_key: p.idempotency_key });
    const paid = (Number(inv.paid_cents) || 0) + p.amount_cents, full = paid >= inv.total_cents;
    table('invoice').update(inv.id, { paid_cents: paid, status: full ? 'paid' : 'issued', paid_at: full ? new Date().toISOString() : null });
    return pay;
  },
  async deletePayment(id) {
    await delay(); requirePerm(MANAGE, NO_PERM);
    const pay = table('payment').get(id); if (!pay) fail('No existe o no tenés acceso.', 'P0002');
    const inv = table('invoice').get(pay.invoice_id);
    table('payment').remove(id);
    const paid = Math.max(0, (Number(inv.paid_cents) || 0) - pay.amount_cents);
    table('invoice').update(inv.id, { paid_cents: paid, status: inv.status === 'paid' && paid < inv.total_cents ? 'issued' : inv.status, paid_at: paid >= inv.total_cents ? inv.paid_at : null });
  },
};
