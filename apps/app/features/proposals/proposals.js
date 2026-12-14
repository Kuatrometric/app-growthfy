// Módulo Propuestas: presupuestos con ítems mensuales (retainer) y puntuales, envío por link privado, respuesta interna
// (aceptada / rechazada) y conversión en cliente + proyectos. Contrato: docs/DATA-MODEL.md → Fase 2 (proposal, proposal_item,
// share_link y las RPC send_proposal, accept_proposal, reject_proposal, duplicate_proposal, create_share_link, revoke_share_link).
import { app, emitChange, cfg, demo, helpers, register, instanceOf, LABELS, CURRENCIES, guardDialog, closeGuarded, focusFirstError, shortcutBlocked, isDenied } from '../../js/core.js';
import { shareUrl } from '../../../../packages/core/src/share.js';
import * as A from '../../../../packages/core/src/agency.js';
import { proposalDeleteText, canDeleteProposal, confirmsName, MIGRATION as DELETE_MIGRATION } from '../../../../packages/core/src/delete.js';

// ---------------------------------------------------------------- funciones puras (apps/app/features/proposals/proposals.test.mjs)
// MSG, startOnFor, endOnFor, acceptError, rejectError y buildConversion viven en packages/core/src/proposals.js (los usan también el portal y Oportunidades).
export { MSG, startOnFor, endOnFor, acceptError, rejectError, buildConversion, REJECT_CODES, rejectInputError, rejectDealEffect, buildRejection } from '../../../../packages/core/src/proposals.js';
import { acceptError, rejectError, buildConversion, REJECT_CODES, rejectInputError, rejectDealEffect, serviceDetails, taxBreakdown, docAgency, pageFooterCss, preloadImage } from '../../../../packages/core/src/proposals.js';
import { brandMark, contactLines } from '../../../../packages/core/src/brand.js';
import { api } from '../../../../packages/client/src/proposals/index.js';
import { MANAGE, NO_PERM, VIEW, activeLink, itemIssue, linkExpiry, proposalIssues } from '../../../../packages/client/src/proposals/model.js';
export { duplicateOf, nextNumber, proposalError } from '../../../../packages/client/src/proposals/demo.js';
export { activeLink, itemIssue, proposalIssues } from '../../../../packages/client/src/proposals/model.js';

export const itemError = (it, i) => itemIssue(it, i)?.message || '';

/** Ítem listo para guardar: limpia los campos que no aplican al tipo y calcula el importe. */
export function normalizeItem(it, position) {
  const retainer = it.kind === 'retainer';
  const adjust = retainer ? (it.adjust_index || 'none') : 'none';
  return { position, kind: it.kind, title: String(it.title || '').trim(), description: String(it.description || '').trim() || null,
    quantity: Number(it.quantity), unit_cents: Number(it.unit_cents), amount_cents: A.lineAmount(it.quantity, it.unit_cents),
    hours_minutes: it.hours_minutes ?? null, rollover: retainer ? (it.rollover || 'none') : 'none', adjust_index: adjust,
    adjust_every_months: adjust !== 'none' ? (it.adjust_every_months ?? null) : null, duration_months: retainer ? (it.duration_months ?? null) : null };
}

/**
 * Versiones de una propuesta, derivadas de `duplicated_from` (solo la demo lo guarda): { n: «Versión N», from: la que reemplaza, by: la versión más nueva que la reemplaza }.
 * Una propuesta sin vínculo es la versión 1 y no reemplaza ni es reemplazada.
 */
export function versionInfo(p, list) {
  const byId = new Map((list || []).map(x => [x.id, x]));
  let n = 1, cur = p; const seen = new Set();
  while (cur?.duplicated_from && byId.has(cur.duplicated_from) && !seen.has(cur.id)) { seen.add(cur.id); cur = byId.get(cur.duplicated_from); n++; }
  const by = (list || []).filter(x => x.duplicated_from === p?.id).sort((a, b) => (b.number || 0) - (a.number || 0))[0] || null;
  return { n, from: p?.duplicated_from ? byId.get(p.duplicated_from) || null : null, by, superseded: !!p?.superseded_at };
}

/** Markdown simple (párrafos y listas con «- »). Devuelve bloques para pintar con x-text: nunca HTML. */
export function mdBlocks(text) {
  const out = []; let para = [], list = null;
  const flush = () => { if (para.length) out.push({ type: 'p', text: para.join(' ') }); para = []; };
  for (const raw of String(text || '').replace(/\r/g, '').split('\n')) {
    const line = raw.trim(), m = line.match(/^[-*•]\s+(.*)$/);
    if (m) { flush(); if (!list) out.push(list = { type: 'ul', items: [] }); list.items.push(m[1]); continue; }
    list = null;
    if (!line) { flush(); continue; }
    para.push(line);
  }
  flush();
  return out;
}

/** Importe compacto: sin decimales si es redondo («US$ 1.500»), con decimales si no. */
export const moneyText = (cents, cur) => (Number(cents) % 100 === 0 ? helpers.fmtCentsShort(cents, cur) : helpers.fmtCents(cents, cur));
/** «US$ 1.500/mes + US$ 900 por única vez». */
export function totalsText({ monthly_cents = 0, one_off_cents = 0 } = {}, cur) {
  const parts = [];
  if (monthly_cents) parts.push(moneyText(monthly_cents, cur) + '/mes');
  if (one_off_cents) parts.push(moneyText(one_off_cents, cur) + ' por única vez');
  return parts.join(' + ') || moneyText(0, cur);
}
/** Par de cifras para un KPI o la columna Total: ['US$ 1.500/mes', '+ US$ 900 única vez'], ['US$ 900 única vez'] o ['US$ 0'].
 *  La vista parte cada una con figParts() (moneda y unidad en gris, docs/STYLE-GUIDE.md V9). */
export function moneyLines(monthly, oneOff, cur) {
  const out = [];
  if (monthly) out.push(moneyText(monthly, cur) + '/mes');
  if (oneOff) out.push((monthly ? '+ ' : '') + moneyText(oneOff, cur) + ' única vez');
  return out.length ? out : [moneyText(0, cur)];
}
/**
 * Filas de totales con IVA (vista previa del editor y hoja impresa, con las mismas palabras que el portal). `tax_pct` se SUMA al precio:
 * con IVA, «Subtotal / IVA / Total con IVA» de cada parte; sin IVA, «Total mensual / Total por única vez».
 */
export function totalRows(t, pct, cur) {
  const b = taxBreakdown(t || {}, pct), rows = [], m = c => moneyText(c, cur);
  for (const [k, name, suf] of [['monthly', 'mensual', '/mes'], ['one_off', 'por única vez', '']]) {
    const x = b[k]; if (!x.net) continue;
    if (b.mode === 'added') rows.push({ l: 'Subtotal ' + name, v: m(x.net) + suf, first: true }, { l: 'IVA ' + helpers.pctText(b.pct, 2), v: '+ ' + m(x.tax) + suf }, { l: 'Total ' + name + ' con IVA', v: m(x.total) + suf, strong: true });
    else rows.push({ l: 'Total ' + name, v: m(x.net) + suf, strong: true });
  }
  if (!rows.length) rows.push({ l: 'Total', v: m(0), strong: true });
  return rows;
}
export const withTax = (cents, pct) => Math.round((Number(cents) || 0) * (1 + (Number(pct) || 0) / 100));

const daysAgo = (ts, today) => (ts ? A.dayNum(today) - A.dayNum(helpers.dayIn(ts) || String(ts).slice(0, 10)) : null);
export function agoText(n) { return n == null ? '' : n <= 0 ? 'hoy' : n === 1 ? 'ayer' : `hace ${n} días`; }
/** «Vista por el cliente hace 3 días». */
export const viewedText = (p, today) => (p?.viewed_at ? 'Vista por el cliente ' + agoText(daysAgo(p.viewed_at, today)) : '');
export function validText(validUntil, today) {
  if (!validUntil) return '';
  const d = A.dayNum(validUntil) - A.dayNum(today);
  if (d < 0) return d === -1 ? 'Venció ayer' : `Venció hace ${-d} días`;
  if (d === 0) return 'Vence hoy';
  return d === 1 ? 'Vence mañana' : `Vence en ${d} días`;
}

/**
 * KPIs: enviadas abiertas (fee mensual por moneda), tasa de aceptación (aceptadas ÷ decididas en los últimos 90 días; decididas =
 * aceptadas + rechazadas + vencidas) y días promedio desde el envío hasta la respuesta.
 */
export function proposalKpis(list, today) {
  const from = A.addDays(today, -90), day = ts => (ts ? String(ts).slice(0, 10) : '');
  const open = list.filter(p => !p.superseded_at && ['sent', 'viewed'].includes(A.proposalDisplayStatus(p, today)));
  const byCur = new Map();
  for (const p of open) { const g = byCur.get(p.currency) || { currency: p.currency, monthly: 0, one_off: 0 }; g.monthly += Number(p.monthly_cents) || 0; g.one_off += Number(p.one_off_cents) || 0; byCur.set(p.currency, g); }
  const accepted = list.filter(p => p.status === 'accepted' && day(p.accepted_at) >= from);
  const rejected = list.filter(p => p.status === 'rejected' && day(p.rejected_at) >= from);
  const expired = list.filter(p => A.proposalDisplayStatus(p, today) === 'expired' && p.valid_until >= from);
  const decided = accepted.length + rejected.length + expired.length;
  const resp = [...accepted, ...rejected].filter(p => p.sent_at).map(p => A.dayNum(day(p.accepted_at || p.rejected_at)) - A.dayNum(day(p.sent_at)));
  return { open: open.length, openByCurrency: [...byCur.values()], accepted: accepted.length, decided,
    acceptance_pct: decided ? (accepted.length / decided) * 100 : null, avg_days: resp.length ? A.sum(resp) / resp.length : null, responses: resp.length };
}

// ---------------------------------------------------------------- componente
const SEGMENTS = [{ key: 'active', label: 'Activas' }, { key: 'accepted', label: 'Aceptadas' }, { key: 'closed', label: 'Rechazadas y vencidas' }, { key: 'all', label: 'Todas' }];
const STATUS_CLS = { draft: 'muted', sent: 'info', viewed: 'info', accepted: 'ok', rejected: 'bad', expired: 'warn' };
const ROLLOVER_SHORT = { none: 'Se pierden', next_month: 'Pasan al mes siguiente', capped: 'Pasan, con tope' };
const ROLLOVERS = ['none', 'next_month', 'capped'], ADJUSTS = ['none', 'ipc', 'usd', 'fixed_pct'];
let itemSeq = 0;
const itemKey = () => 'pi' + (++itemSeq);
const hoursInput = m => (m == null ? '' : Number(m) % 60 ? A.fmtDuration(m) : String(Number(m) / 60));
const parseQty = v => { const s = String(v ?? '').trim().replace(',', '.'); if (!s) return null; const n = Number(s); return Number.isFinite(n) ? n : NaN; };
const parseInt0 = v => { const s = String(v ?? '').trim(); if (!s) return null; const n = Number(s); return Number.isFinite(n) ? n : NaN; };
const blankItem = (kind = 'retainer', extra = {}) => ({ key: itemKey(), kind, title: '', description: '', qty: '1', unit: '', hours: '', rollover: 'none', adjust_index: 'none', every: '', duration: '', ...extra });

function proposalsPage() {
  return {
    ...helpers, cfg, LABELS, CURRENCIES, SEGMENTS, ROLLOVERS, ADJUSTS, ROLLOVER_SHORT,
    /** Módulo Horas encendido. Apagado: los ítems no piden horas incluidas ni qué pasa con las que no se usan (lo ya guardado se conserva). */
    get hoursOn() { void app().settings; return app().hoursOn; },   // lee settings para que la vista se entere cuando se prende o apaga el módulo
    loaded: false, loading: false, loadError: '', busy: false, gen: 0, loadPromise: null,
    proposals: [], items: [], deals: [], clients: [], members: [], links: [],
    seg: 'active', q: '', trySend: false,
    form: null, snap: '', formError: '', tried: false, preview: { intro: false, terms: false },
    del: { impact: null, typed: '', error: '' },
    REJECT_CODES, acceptF: null, acceptSnap: '', rejectF: null, result: null, ask: { title: '', desc: '', ok: '', run: null, destructive: false, option: '', checked: false },
    print: null,

    init() {
      const maybeLoad = () => { if (app().view === 'app' && app().has(VIEW) && !this.loaded) this.load(); };
      this.$watch('$store.app.page', maybeLoad); this.$watch('$store.app.view', maybeLoad);
      window.addEventListener('gf:context', () => {
        this.loaded = false; this.gen++; this.proposals = []; this.form = null; this.result = null; Alpine.store('counts').proposals = null;
        for (const d of this.$root.querySelectorAll('dialog[open]')) d.close();
        maybeLoad();
      });
      window.addEventListener('gf:data-changed', e => {
        if (e.detail?.source === 'proposals') return;
        if (['proposal', 'proposal_item', 'deal', 'client', 'share_link', 'member'].includes(e.detail?.table)) { this.loaded = false; maybeLoad(); }
      });
      window.addEventListener('gf:key', e => this.onKey(e.detail));
      window.addEventListener('gf:refresh', e => { if (e.detail?.page === 'proposals' && this.loaded) this.load(); });   // refresco automático del shell
      window.addEventListener('afterprint', () => document.body.classList.remove('gf-printing-prop'));
      maybeLoad();
    },

    // ---- permisos y contexto
    get canView() { return app().has(VIEW); },
    get canManage() { return app().has(MANAGE); },
    get today() { return app().today; },
    get agency() { return app().settings || {}; },

    async load() {
      const gen = ++this.gen;
      this.loaded = true; this.loading = true; this.loadError = '';
      const run = (async () => {
        try { const d = await api().load(); if (gen !== this.gen) return; Object.assign(this, d); }
        catch (e) { if (gen !== this.gen) return; this.loadError = 'No se pudieron cargar las propuestas: ' + (this.missingFeature(e, 'phase2') || this.msg(e)); }
        if (gen === this.gen) { this.loading = false; this.updateCount(); }
      })();
      this.loadPromise = run; return run;
    },
    async ready() { if (!this.loaded) this.load(); await this.loadPromise; },
    updateCount() { const n = this.proposals.filter(p => ['sent', 'viewed'].includes(this.statusOf(p))).length; Alpine.store('counts').proposals = n || null; },

    // ---- lectura
    deal(id) { return id ? this.deals.find(d => d.id === id) : null; },
    client(id) { return id ? this.clients.find(c => c.id === id) : null; },
    memberName(id) { return this.members.find(m => m.id === id)?.name || ''; },
    statusOf(p) { return A.proposalDisplayStatus(p, this.today); },
    statusCls(st) { return STATUS_CLS[st] || 'muted'; },
    numText(p) { return p?.number != null ? '#' + p.number : 'Nueva'; },
    partyOf(p) { const d = this.deal(p.deal_id), c = this.client(p.client_id || d?.client_id); return c?.name || d?.company_name || '—'; },
    isProspect(p) { const d = this.deal(p.deal_id); return !(p.client_id || d?.client_id); },
    itemsOf(id) { return this.items.filter(i => i.proposal_id === id).sort((a, b) => a.position - b.position); },
    linksOf(id) { return this.links.filter(l => l.proposal_id === id).sort((a, b) => String(b.created_at).localeCompare(String(a.created_at))); },
    linkOf(id) { return activeLink(this.links, id); },
    urlOf(link) { return link ? shareUrl(link.token, { demo }) : ''; },
    viewedText(p) { return viewedText(p, this.today); },
    validText(p) { return !p.superseded_at && ['sent', 'viewed', 'expired'].includes(this.statusOf(p)) ? validText(p.valid_until, this.today) : ''; },
    totalsText, moneyText, moneyLines, withTax,
    isMonthly: k => k === 'retainer',
    fmtMonth: d => new Intl.DateTimeFormat('es-AR', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(A.dayNum(d) * 864e5).replace(' de ', ' '),
    sym: cur => helpers.fmtCents(0, cur).replace(/[\d.,\s\u00a0]+/g, ''),
    versionOf(p) { return p ? versionInfo(p, this.proposals) : {}; },   // la vista lo evalúa también sin propuesta abierta
    /** Texto corto del vínculo entre versiones: «Versión 2 · reemplaza a #2» o «Reemplazada por #4». */
    versionText(p) {
      if (!p) return '';
      const v = this.versionOf(p), t = [];
      if (v.from) t.push('Versión ' + v.n + ' · reemplaza a ' + this.numText(v.from));
      if (v.by) t.push((v.superseded || ['sent', 'viewed', 'draft'].includes(p.status) ? 'Reemplazada por ' : 'Nueva versión: ') + this.numText(v.by));
      return t.join(' · ');
    },
    markSuperseded() {
      const p = this.current, v = p && this.versionOf(p); if (!v?.by) return;
      this.confirm('¿Marcarla como reemplazada?', `Se desactiva el link de la ${this.numText(p)} y queda marcada como «Reemplazada por ${this.numText(v.by)}».`, 'Marcar como reemplazada', async () => {
        this.busy = true;
        try { await api().supersede(p.id, v.by.id); emitChange('proposal', 'proposals'); emitChange('share_link', 'proposals'); await this.load(); app().toast('success', 'Propuesta reemplazada', `Ahora vale la ${this.numText(v.by)}.`); }
        catch (e) { this.fail('No se pudo marcar como reemplazada', e); }
        this.busy = false;
      });
    },
    isSuperseded(p) { return !!p?.superseded_at; },
    /** «hace 4 días · 3 aperturas» (el estado ya lo dice la etiqueta). */
    viewedSub(p) {
      const l = this.linksOf(p.id), views = A.sum(l, x => x.view_count);
      return [agoText(daysAgo(p.viewed_at, this.today)), views ? this.plural(views, 'apertura', 'aperturas') : ''].filter(Boolean).join('\u00a0· ');
    },
    async openNumber(p) { if (p) await this.openProposal(p.id); },
    get rows() {
      return this.proposals.map(p => { const d = this.deal(p.deal_id); return { ...p, st: this.statusOf(p), party: this.partyOf(p), prospect: this.isProspect(p), owner: this.memberName(d?.owner_id) }; })
        .sort((a, b) => (b.number || 0) - (a.number || 0));
    },
    inSeg(r, seg) {
      if (seg === 'active') return ['draft', 'sent', 'viewed'].includes(r.st);
      if (seg === 'accepted') return r.st === 'accepted';
      if (seg === 'closed') return ['rejected', 'expired'].includes(r.st);
      return true;
    },
    segCount(seg) { return this.rows.filter(r => this.inSeg(r, seg)).length; },
    get shown() {
      const q = this.q.trim().toLowerCase();
      return this.rows.filter(r => this.inSeg(r, this.seg) && (!q || [r.title, r.party, '#' + r.number, String(r.number), r.owner].join(' ').toLowerCase().includes(q)));
    },
    get kpi() { return proposalKpis(this.proposals, this.today); },

    // ---- formulario
    get current() { return this.form?.id ? this.rows.find(r => r.id === this.form.id) || null : null; },
    get isDraft() { return !this.form?.id || this.current?.status === 'draft'; },
    get editable() { return this.canManage && this.isDraft; },
    get dirty() { return !!this.form && JSON.stringify(this.form) !== this.snap; },
    /** Errores por campo (id del control → mensaje). Se ven después del primer intento de guardar o enviar y se actualizan mientras se escribe. */
    get fieldErrors() {
      if (!this.tried || !this.form || !this.editable) return {};
      const f = { ...this.form, items: this.formItems }, out = {};
      const top = { title: 'pp-title', currency: 'pp-cur', tax: 'pp-tax', valid_until: 'pp-valid', items: 'pp-items' };
      const pre = { title: 'pt-', qty: 'pq-', unit: 'pu-', hours: 'ph-', every: 'pe-', duration: 'pd-', kind: 'pq-' };
      for (const x of proposalIssues(f, { sending: this.trySend, today: this.today })) {
        const id = x.index != null ? pre[x.field] + this.form.items[x.index]?.key : top[x.field];
        if (id && !out[id]) out[id] = x.message;
      }
      return out;
    },
    err(id) { return this.fieldErrors[id] || ''; },
    get summary() {
      const n = Object.keys(this.fieldErrors).length;
      if (n) return n === 1 ? Object.values(this.fieldErrors)[0] : `Revisá ${n} campos: ${Object.values(this.fieldErrors)[0]}`;
      return this.formError;
    },
    showErrors() { return focusFirstError(this.$refs.drawer); },
    guard() { guardDialog(this.$refs.drawer, () => this.dirty && this.editable); },
    get formItems() { return this.form ? this.form.items.map((it, i) => this.fromFormItem(it, i)) : []; },
    get totals() { return A.proposalTotals(this.formItems.map(it => ({ ...it, amount_cents: this.amountOf(it) }))); },
    amountOf(it) { return it.quantity > 0 && it.unit_cents >= 0 ? A.lineAmount(it.quantity, it.unit_cents) : 0; },
    fromFormItem(it, i) {
      const unit = String(it.unit ?? '').trim() ? A.toCents(it.unit) : null;
      const hours = String(it.hours ?? '').trim() ? (A.parseDuration(it.hours) ?? NaN) : null;
      return { position: i, kind: it.kind, title: it.title, description: it.description, quantity: parseQty(it.qty), unit_cents: unit === null && String(it.unit ?? '').trim() ? NaN : unit,
        hours_minutes: hours, rollover: it.rollover, adjust_index: it.adjust_index, adjust_every_months: parseInt0(it.every), duration_months: parseInt0(it.duration) };
    },
    toFormItem(it) {
      return blankItem(it.kind, { title: it.title || '', description: it.description || '', qty: String(it.quantity ?? 1).replace('.', ','), unit: A.centsToInput(it.unit_cents),
        hours: hoursInput(it.hours_minutes), rollover: it.rollover || 'none', adjust_index: it.adjust_index || 'none', every: it.adjust_every_months ?? (it.adjust_index && it.adjust_index !== 'none' ? 3 : ''), duration: it.duration_months ?? '' });
    },
    lineAmountText(it, i) { return moneyText(this.amountOf(this.fromFormItem(it, i)), this.form.currency); },
    get dealOptions() { return this.deals.filter(d => !d.archived_at && (!['won', 'lost'].includes(d.stage) || d.id === this.form?.deal_id)); },
    get clientOptions() { return this.clients.filter(c => !c.is_internal && (!c.archived_at || c.id === this.form?.client_id)); },
    get formDeal() { return this.deal(this.form?.deal_id); },
    onDeal(id) {
      const f = this.form; f.deal_id = id; const d = this.deal(id);
      if (d?.client_id) f.client_id = d.client_id;
      if (d && !f.id && !f.items.some(it => it.title || it.unit)) f.currency = d.currency || f.currency;
    },
    blankForm() { return { id: null, title: '', deal_id: '', client_id: '', currency: cfg.CURRENCY || 'ARS', valid_until: '', tax_pct: 0, intro: '', terms: '', items: [] }; },
    toForm(p) {
      return { id: p.id, title: p.title || '', deal_id: p.deal_id || '', client_id: p.client_id || '', currency: p.currency, valid_until: p.valid_until || '', tax_pct: Number(p.tax_pct) || 0,
        intro: p.intro || '', terms: p.terms || '', items: this.itemsOf(p.id).map(it => this.toFormItem(it)) };
    },
    async openProposal(id) {
      await this.ready();
      const p = this.proposals.find(x => x.id === id);
      if (!p) return app().toast('error', 'No se encontró la propuesta', 'Puede que se haya eliminado o que no tengas acceso.');
      this.form = this.toForm(p); this.snap = JSON.stringify(this.form); this.formError = ''; this.tried = false; this.trySend = false; this.preview = { intro: false, terms: false };
      if (this.result?.proposal_id !== id) this.result = null;
      this.openDrawer();
    },
    async openCreate({ deal_id = '', client_id = '' } = {}) {
      await this.ready();
      if (!this.canManage) { app().toast('error', NO_PERM, 'Pedile a quien administra la agencia el permiso «Gestionar oportunidades, crear y enviar propuestas».'); return; }
      const f = this.blankForm(), d = this.deal(deal_id), c = this.client(client_id || d?.client_id);
      const last = [...this.proposals].sort((a, b) => String(b.created_at).localeCompare(String(a.created_at))).find(p => p.terms);
      f.terms = last?.terms || '';
      if (d) { f.deal_id = d.id; f.title = d.title + (d.company_name || c ? ' para ' + (c?.name || d.company_name) : ''); f.currency = d.currency || f.currency;
        f.items.push(blankItem(d.value_kind === 'one_off' ? 'one_off' : 'retainer', { title: d.title, unit: d.value_cents ? A.centsToInput(d.value_cents) : '' })); }
      else f.items.push(blankItem());
      if (c) { f.client_id = c.id; if (!d) f.currency = c.currency || f.currency; }
      this.form = f; this.snap = JSON.stringify(this.blankForm()); this.formError = ''; this.tried = false; this.trySend = false; this.result = null; this.preview = { intro: false, terms: false };
      this.openDrawer();
      this.$nextTick(() => document.getElementById('pp-title')?.focus());
    },
    openDrawer() { const d = this.$refs.drawer; this.guard(); if (!d.open) d.showModal(); },
    closeDrawer() { return closeGuarded(this.$refs.drawer); },
    addItem(kind) {
      this.form.items.push(blankItem(kind));
      this.$nextTick(() => this.$root.querySelector(`[data-item="${this.form.items.at(-1).key}"] input`)?.focus());
    },
    removeItem(i) { this.form.items.splice(i, 1); },
    moveItem(i, dir) {
      const j = i + dir, a = this.form.items; if (j < 0 || j >= a.length) return;
      [a[i], a[j]] = [a[j], a[i]];
      this.$nextTick(() => this.$root.querySelector(`[data-item="${a[j].key}"] [data-move="${dir}"]`)?.focus());
    },

    /** Error de guardado de la red o la base: toast y resumen en el pie (nunca solo uno). */
    fail(title, e) { this.formError = this.explain(e); app().toast('error', title, this.formError); },
    explain(e) {
      if (isDenied(e)) return NO_PERM;
      return this.missingFeature(e, 'phase2') || this.msg(e);
    },
    async save({ quiet = false } = {}) {
      if (this.busy) return null;   // un segundo clic no duplica la propuesta
      if (!this.editable) return this.form?.id || null;
      const f = { ...this.form, items: this.formItems };
      this.tried = true; this.trySend = false; this.formError = '';
      if (proposalIssues(f).length) { this.$nextTick(() => this.showErrors()); return null; }
      f.items = f.items.map((it, i) => normalizeItem(it, i));
      this.busy = true;
      try {
        const id = await api().save(f);
        emitChange('proposal', 'proposals'); await this.load();
        const p = this.proposals.find(x => x.id === id);
        if (p) { this.form = this.toForm(p); this.snap = JSON.stringify(this.form); this.tried = false; }
        if (!quiet) app().toast('success', 'Borrador guardado', p ? this.numText(p) + ' · ' + p.title : '');
        this.busy = false; return id;
      } catch (e) { this.fail('No se pudo guardar el borrador', e); }
      this.busy = false; return null;
    },
    askSend() {
      const f = { ...this.form, items: this.formItems };
      this.tried = true; this.trySend = true; this.formError = '';
      if (proposalIssues(f, { sending: true, today: this.today }).length) { this.$nextTick(() => this.showErrors()); return; }
      const until = f.valid_until || A.addDays(this.today, 15);
      const orig = this.proposals.find(x => x.id === this.current?.duplicated_from), live = orig && ['sent', 'viewed'].includes(this.statusOf(orig)) && !orig.superseded_at ? orig : null;
      this.confirm('¿Enviar la propuesta?', `${totalsText(this.totals, f.currency)}. Se genera un link privado para el cliente, válido hasta el ${this.fmtLong(until)}. Después de enviarla ya no se puede editar (sí duplicar como nueva versión).`,
        'Enviar y crear link', () => this.send({ supersede: live }), false, live ? `Desactivar el link de la ${this.numText(live)} y marcarla como reemplazada` : '');
    },
    async send({ supersede = null } = {}) {
      const id = this.dirty || !this.form.id ? await this.save({ quiet: true }) : this.form.id;
      if (!id) return;
      this.busy = true;
      try {
        await api().send(id);
        if (supersede && this.ask.checked) { await api().supersede(supersede.id, id); emitChange('share_link', 'proposals'); }
        emitChange('proposal', 'proposals'); emitChange('share_link', 'proposals'); emitChange('deal', 'proposals');
        await this.load(); await this.openProposal(id);
        app().toast('success', 'Propuesta enviada', 'Copiá el link y mandáselo al cliente.');
        this.$nextTick(() => document.getElementById('pp-link')?.select());
      } catch (e) { this.fail('No se pudo enviar la propuesta', e); }
      this.busy = false;
    },
    async regenerate() {
      const p = this.current; if (!p) return;
      this.confirm('¿Generar un link nuevo?', 'El link actual deja de funcionar enseguida. Vas a tener que mandarle el nuevo al cliente.', 'Generar link nuevo', async () => {
        this.busy = true;
        try {
          const old = this.linkOf(p.id); if (old) await api().revokeLink(old.id);
          await api().createLink(p.id, `Propuesta #${p.number}`, linkExpiry(p.valid_until));
          emitChange('share_link', 'proposals'); await this.load(); app().toast('success', 'Link nuevo listo', 'El anterior ya no funciona.');
        } catch (e) { this.fail('No se pudo generar el link', e); await this.load(); }
        this.busy = false;
      }, false);
    },
    revoke() {
      const p = this.current, l = p && this.linkOf(p.id); if (!l) return;
      this.confirm('¿Desactivar el link?', 'El cliente ya no va a poder abrir la propuesta con ese link. Podés generar uno nuevo cuando quieras.', 'Desactivar link', async () => {
        this.busy = true;
        try { await api().revokeLink(l.id); emitChange('share_link', 'proposals'); await this.load(); app().toast('success', 'Link desactivado'); }
        catch (e) { this.fail('No se pudo desactivar el link', e); }
        this.busy = false;
      });
    },
    async createLink() {
      const p = this.current; if (!p) return;
      this.busy = true;
      try { await api().createLink(p.id, `Propuesta #${p.number}`, linkExpiry(p.valid_until)); emitChange('share_link', 'proposals'); await this.load(); app().toast('success', 'Link listo'); }
      catch (e) { this.fail('No se pudo crear el link', e); }
      this.busy = false;
    },
    async copyLink() {
      const url = this.urlOf(this.linkOf(this.current?.id)); if (!url) return;
      try { await navigator.clipboard.writeText(url); app().toast('success', 'Link copiado', 'Pegalo en el mensaje para el cliente.'); }
      catch (_) { const el = document.getElementById('pp-link'); el?.select(); app().toast('info', 'Seleccioné el link', 'Copialo con Ctrl+C (o ⌘C).'); }
    },
    shareMessage(p) {
      const d = this.deal(p.deal_id), hi = d?.contact_name ? 'Hola ' + d.contact_name.split(/\s+/)[0] + '! ' : 'Hola! ';
      return `${hi}Te comparto la propuesta «${p.title}» de ${app().tenant?.name || 'la agencia'}: ${this.urlOf(this.linkOf(p.id))}`;
    },
    waHref(p) { return 'https://wa.me/?text=' + encodeURIComponent(this.shareMessage(p)); },
    mailHref(p) {
      const d = this.deal(p.deal_id);
      return 'mailto:' + encodeURIComponent(d?.contact_email || '') + '?subject=' + encodeURIComponent('Propuesta: ' + p.title) + '&body=' + encodeURIComponent(this.shareMessage(p));
    },

    // ---- respuesta interna
    get conversionPreview() {
      const p = this.current; if (!p || !this.acceptF) return null;
      try { return buildConversion({ proposal: p, items: this.itemsOf(p.id), deal: this.deal(p.deal_id), today: this.today, now: '' }); } catch (e) { return { error: this.msg(e) }; }
    },
    askAccept() {
      const p = this.current; if (!p) return;
      const err = acceptError(p, this.today); if (err) { this.formError = err; app().toast('error', 'No se puede aceptar', err); return; }
      const d = this.deal(p.deal_id);
      this.acceptF = { name: d?.contact_name || '', email: d?.contact_email || '', error: '' }; this.acceptSnap = JSON.stringify([this.acceptF.name, this.acceptF.email]);
      guardDialog(this.$refs.acceptDialog, () => !!this.acceptF && JSON.stringify([this.acceptF.name, this.acceptF.email]) !== this.acceptSnap);
      this.$refs.acceptDialog.showModal(); this.$nextTick(() => document.getElementById('pp-acc-name')?.focus());
    },
    async confirmAccept() {
      const f = this.acceptF, p = this.current;
      if (f.name.trim().length < 2) { f.error = 'Escribí el nombre de quien aceptó.'; return; }
      if (f.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email.trim())) { f.error = 'Revisá el email de quien aceptó.'; return; }
      this.busy = true; f.error = '';
      try {
        const r = await api().accept(p.id, f.name.trim(), f.email.trim());
        this.$refs.acceptDialog.close();
        this.result = { proposal_id: p.id, client_id: r.client_id, project_ids: r.project_ids || [], client_created: r.client_created ?? this.isProspect(p) };
        for (const t of ['proposal', 'deal', 'client', 'project']) emitChange(t, 'proposals');
        await this.load(); await this.openProposal(p.id);
        app().toast('success', 'Propuesta aceptada', (this.result.client_created ? 'Se creó el cliente y ' : 'Se crearon ') + this.plural(this.result.project_ids.length, 'proyecto', 'proyectos') + '.');
      } catch (e) { f.error = this.explain(e); }
      this.busy = false;
    },
    askReject() {
      const p = this.current; if (!p) return;
      const err = rejectError(p, 'xxx', this.today); if (err) { this.formError = err; app().toast('error', 'No se puede rechazar', err); return; }
      this.rejectF = { code: '', detail: '', action: 'negotiation', error: '', field: '' };
      guardDialog(this.$refs.rejectDialog, () => !!this.rejectF && !!(this.rejectF.code || this.rejectF.detail.trim()));
      this.$refs.rejectDialog.showModal(); this.$nextTick(() => this.$refs.rejectDialog.querySelector('input[type=radio]')?.focus());
    },
    /** Qué le pasa a la oportunidad al rechazar esta propuesta (según la opción elegida y las otras propuestas vigentes). */
    get rejectEffect() {
      const p = this.current; if (!p || !this.rejectF) return { effect: 'none', others: [] };
      return rejectDealEffect({ proposal: p, deal: this.deal(p.deal_id), proposals: this.proposals, action: this.rejectF.action, today: this.today });
    },
    get rejectOutcome() {
      const { effect, others } = this.rejectEffect, d = this.deal(this.current?.deal_id);
      if (effect === 'kept') return `«${d?.title}» no cambia: todavía tiene ${others.length === 1 ? 'la propuesta ' + this.numText(others[0]) : this.plural(others.length, 'otra propuesta vigente', 'otras propuestas vigentes')}.`;
      return '';
    },
    async closeReject() { return closeGuarded(this.$refs.rejectDialog); },
    closeGuardedDlg(d) { return closeGuarded(d); },
    async confirmReject() {
      const f = this.rejectF, p = this.current;
      const bad = rejectInputError(p, { code: f.code, detail: f.detail, action: f.action }, this.today);
      if (bad) { f.error = bad.message; f.field = bad.field; this.$nextTick(() => focusFirstError(this.$refs.rejectDialog)); return; }
      this.busy = true; f.error = ''; f.field = '';
      const { effect } = this.rejectEffect, dealTitle = this.deal(p.deal_id)?.title;
      try {
        await api().reject(p.id, { reason: f.detail.trim(), code: f.code, action: f.action });
        this.rejectF = null; this.$refs.rejectDialog.close();
        emitChange('proposal', 'proposals'); emitChange('share_link', 'proposals'); if (effect !== 'none') emitChange('deal', 'proposals');
        await this.load(); await this.openProposal(p.id);
        const tail = effect === 'lost' ? `«${dealTitle}» quedó como perdida.` : effect === 'negotiation' ? `«${dealTitle}» volvió a Negociación.` : 'Si cambia algo, duplicala como nueva versión.';
        app().toast('success', 'Propuesta marcada como rechazada', tail);
      } catch (e) { f.error = this.explain(e); app().toast('error', 'No se pudo rechazar la propuesta', f.error); }
      this.busy = false;
    },
    async duplicate() {
      const p = this.current; if (!p || !this.canManage) return;
      this.busy = true;
      try {
        const id = await api().duplicate(p.id);
        emitChange('proposal', 'proposals'); await this.load(); await this.openProposal(id);
        app().toast('success', 'Nueva versión lista', `${this.numText(this.current)} en borrador: revisala, elegí la validez y enviala.`);
      } catch (e) { this.fail('No se pudo duplicar la propuesta', e); }
      this.busy = false;
    },
    /** Eliminar: un borrador con crm:manage; una enviada, vista, rechazada o vencida, dueño o dirección. Una aceptada explica por qué no. */
    get canDelete() { return canDeleteProposal(this.current, p => app().has(p)); },
    async askDelete() {
      const p = this.current; if (!p || this.busy || !this.canDelete) return;
      this.busy = true;
      try { this.del = { impact: await api().deletePreview(p.id), typed: '', error: '' }; this.$refs.delDialog.showModal(); }
      catch (e) { this.formError = this.missingFeature(e, DELETE_MIGRATION) || this.explain(e); app().toast('error', 'No se pudo eliminar la propuesta', this.formError); }
      this.busy = false;
    },
    get delText() { return proposalDeleteText(this.del.impact); },
    get delReady() { const i = this.del.impact; return !!i?.can_delete && (!i.confirm_required || confirmsName(this.del.typed, i.proposal.title)); },
    closeDelete() { this.$refs.delDialog.close(); },
    async doDelete() {
      const p = this.current; if (!p || this.busy || !this.delReady) return; this.busy = true; this.del.error = '';
      try {
        await api().remove(p.id, this.del.typed);
        this.closeDelete(); this.$refs.drawer.close(); this.form = null;
        emitChange('proposal', 'proposals'); emitChange('share_link', 'proposals'); await this.load();
        app().toast('success', (p.status === 'draft' ? 'Borrador eliminado' : 'Propuesta eliminada'), this.numText(p) + ' · ' + p.title);
      } catch (e) { this.del.error = this.missingFeature(e, DELETE_MIGRATION) || this.explain(e); }
      this.busy = false;
    },
    async goClient(id) { if (await app().go('clients')) instanceOf('clients')?.openClient(id); },
    async goProject(id) { if (await app().go('projects')) instanceOf('projects')?.openProject(id); },
    get resultProjects() {
      if (!this.result) return [];
      const items = this.itemsOf(this.result.proposal_id);
      return this.result.project_ids.map((id, i) => ({ id, name: items[i]?.title || 'Proyecto', kind: items[i]?.kind }));
    },
    timeline(p) {
      if (!p) return [];
      const l = this.linksOf(p.id), views = A.sum(l, x => x.view_count), last = l.map(x => x.last_viewed_at).filter(Boolean).sort().at(-1);
      return [
        { k: 'Creada', ts: p.created_at, ic: 'file-text' },
        p.sent_at && { k: 'Enviada', ts: p.sent_at, ic: 'send' },
        p.viewed_at && { k: 'Vista por el cliente', ts: p.viewed_at, ic: 'eye', sub: views ? this.plural(views, 'apertura', 'aperturas') + (last ? ' · última ' + this.relTime(last) : '') : '' },
        p.accepted_at && { k: 'Aceptada', ts: p.accepted_at, ic: 'check', sub: [p.accepted_by_name, p.accepted_by_email].filter(Boolean).join(' · ') },
        p.rejected_at && { k: 'Rechazada', ts: p.rejected_at, ic: 'x', sub: p.reject_reason || '' },
      ].filter(Boolean);
    },

    // ---- confirmaciones
    confirm(title, desc, ok, run, destructive = false, option = '') { this.ask = { title, desc, ok, run, destructive, option, checked: !!option }; this.$refs.ask.showModal(); },
    async askOk() { const run = this.ask.run; this.$refs.ask.close(); if (run) await run(); },

    // ---- vista para imprimir
    async printDoc() {
      const p = this.current; if (!p) return;
      const d = this.deal(p.deal_id), c = this.client(p.client_id || d?.client_id);
      const ag = docAgency(app().tenant, this.agency), party = c?.name || d?.company_name || '';
      this.print = { p, items: this.itemsOf(p.id), party, contact: d?.contact_name || '', agency: ag, mark: brandMark(ag), contacts: contactLines(ag),
        rows: this.totalRows(p, p.tax_pct, p.currency), pageCss: pageFooterCss(`${ag.name} · Propuesta N.º ${p.number}${party ? ' · ' + party : ''}`) };
      const drawer = this.$refs.drawer, reopen = drawer.open;
      for (const dl of this.$root.querySelectorAll('dialog[open]')) dl.close();
      document.body.classList.add('gf-printing-prop');
      if (this.print.mark.kind === 'logo') await preloadImage(this.print.mark.url);
      await this.$nextTick(() => {});
      window.print();
      setTimeout(() => { document.body.classList.remove('gf-printing-prop'); if (reopen && !drawer.open) drawer.showModal(); }, 0);
    },
    mdBlocks, cuitText(v) { return v ? A.fmtCuit(v) : ''; },
    /** Qué incluye un servicio: la misma lista que ve el cliente en el portal (packages/core/src/proposals.js → serviceDetails). */
    serviceDetails,
    /**
     * Filas de totales con IVA: las usan la vista previa del editor y la hoja impresa, con las mismas palabras que el portal.
     * `tax_pct` se SUMA al precio: con IVA, «Subtotal / IVA / Total con IVA» de cada parte; sin IVA, «Total mensual / Total por única vez».
     */
    totalRows(t, pct, cur) { return totalRows(t, pct, cur); },
    taxNote(pct) { return Number(pct) > 0 ? '' : taxBreakdown({}, 0).note; },
    /** Monto final que acepta el cliente, con el IVA ya sumado (para el diálogo de «Marcar aceptada»). */
    get acceptAmount() {
      const p = this.current; if (!p) return '';
      const b = taxBreakdown({ monthly_cents: p.monthly_cents, one_off_cents: p.one_off_cents }, p.tax_pct);
      return b.mode === 'added'
        ? `${totalsText({ monthly_cents: b.monthly.total, one_off_cents: b.one_off.total }, p.currency)}, con el IVA ${this.pctText(b.pct, 2)} incluido en estos totales (sin IVA: ${totalsText(p, p.currency)})`
        : `${totalsText(p, p.currency)}. Los precios no incluyen IVA: se suma al facturar si corresponde`;
    },

    // ---- atajos, búsqueda y comandos
    onKey(e) {
      if (app().page !== 'proposals' || !this.canView) return;
      if ((e.metaKey || e.ctrlKey) && e.key === 'Enter' && this.$refs.drawer.open && this.editable && !document.querySelector('dialog.alert-dialog[open], dialog.dialog[open]')) { e.preventDefault(); this.save(); return; }
      if (shortcutBlocked(e)) return;
      if (e.key === '/') { e.preventDefault(); this.$refs.search?.focus(); }
      else if (e.key.toLowerCase() === 'c' && this.canManage) { e.preventDefault(); this.openCreate(); }
    },
    search(q) {
      if (!q || !this.canView) return [];
      return this.rows.filter(r => [r.title, r.party, '#' + r.number].join(' ').toLowerCase().includes(q)).slice(0, 7)
        .map(r => ({ label: `#${r.number} · ${r.title}`, sub: `${r.party} · ${this.lbl('proposalStatus', r.st)} · ${totalsText(r, r.currency)}`, icon: 'file-text',
          run: async () => { if (await app().go('proposals')) this.openProposal(r.id); } }));
    },
    commands() { return this.canManage ? [{ label: 'Nueva propuesta', icon: 'file-text', run: async () => { if (await app().go('proposals')) this.openCreate(); } }] : []; },
  };
}

register({
  id: 'proposals', component: proposalsPage,
  search: q => instanceOf('proposals')?.search(q) || [], commands: () => instanceOf('proposals')?.commands() || [],
});
