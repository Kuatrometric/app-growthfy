// Módulo Configuración: datos de la agencia (tenant + tenant_settings), monedas y zona horaria, tipos de cambio (fx_rate),
// umbrales de las alertas, plantilla de onboarding de clientes y módulos activos. Escribir exige agencia:manage (la base lo valida
// con RLS). Al guardar se aplica en el momento: idioma, monedas, zona horaria y módulos (Alpine.store('app').applySettings).
import { app, emitChange, helpers, register, modules, instanceOf, CURRENCIES, guardDialog, closeGuarded, focusFirstError, registerPageGuard, isDenied } from '../../js/core.js';
import { ONBOARDING_TEMPLATE } from '../../../../packages/client/src/demo/db.js';
import * as A from '../../../../packages/core/src/agency.js';
import { brandChecklist, brandMark, contactLines, whatsappUrl } from '../../../../packages/core/src/brand.js';
import { SERVICES, TEAM_SIZES, MODULE_INFO, normalizeProfile, recommendedModules, modulesForProfile } from '../../../../packages/core/src/onboarding.js';
import { sampleInfo, loadSampleData } from '../../../../packages/client/src/sample/index.js';
import { api } from '../../../../packages/client/src/agency/index.js';
import { ALERT_RULES, ALWAYS_ON, MANAGE, SOURCES, TAX, alertErrors, fxProblem, settingsErrors } from '../../../../packages/client/src/agency/model.js';
export { settingsProblem } from '../../../../packages/client/src/agency/demo.js';
export { ALERT_RULES, alertErrors, fxProblem, issuerDataErrors, settingsErrors } from '../../../../packages/client/src/agency/model.js';

const STALE_DAYS = 7;
const CONTACT_KEYS = ['contact_email', 'contact_whatsapp', 'contact_phone', 'website', 'payment_instructions', 'payment_link', 'document_footer'];
const LOCALES = [['es-AR', 'Español (Argentina)'], ['es-UY', 'Español (Uruguay)'], ['es-CL', 'Español (Chile)'], ['es-MX', 'Español (México)'], ['es-CO', 'Español (Colombia)'],
  ['es-PE', 'Español (Perú)'], ['es-ES', 'Español (España)'], ['pt-BR', 'Português (Brasil)'], ['en-US', 'English (US)']];
const TIMEZONES = ['America/Argentina/Buenos_Aires', 'America/Montevideo', 'America/Santiago', 'America/Sao_Paulo', 'America/Asuncion', 'America/La_Paz', 'America/Lima',
  'America/Bogota', 'America/Mexico_City', 'America/New_York', 'Europe/Madrid', 'UTC'];
export const ALERT_DEFAULTS = { burn_warn_pct: 80, burn_crit_pct: 100, invoice_overdue_grace_days: 0, timesheet_missing_days: 2, contract_notice_days: 30, adjust_notice_days: 15 };

/** Umbrales que solo sirven si la agencia carga horas: con el módulo Horas apagado no se muestran (el valor guardado no se toca). */
export const HOURS_ALERT_KEYS = ['burn_warn_pct', 'burn_crit_pct', 'timesheet_missing_days'];
/** Los umbrales que se muestran en Configuración → Alertas según si la agencia carga horas. */
export const alertRulesFor = (hours = true) => (hours ? ALERT_RULES : ALERT_RULES.filter(r => !HOURS_ALERT_KEYS.includes(r.key)));
/** Módulos que conceptualmente se apoyan en las horas cargadas, con lo que pierden sin Horas. */
export const HOURS_DEPENDENTS = { capacity: 'Capacidad planifica horas por persona: sin Horas no se compara lo planificado con lo cargado.' };
/**
 * Aviso al apagar Horas (no fuerza nada): '' si Horas queda prendido o no hay módulos prendidos que dependan de él.
 * `ids`: módulos que existen en la agencia; `off`: los que quedan apagados.
 */
export function hoursOffNote(ids = [], off = []) {
  if (!ids.includes('time') || !off.includes('time')) return '';
  const lines = Object.keys(HOURS_DEPENDENTS).filter(id => ids.includes(id) && !off.includes(id)).map(id => HOURS_DEPENDENTS[id]);
  return lines.length ? lines.join(' ') + ' Podés dejarlo prendido igual o apagarlo también.' : '';
}

/** Umbrales de alertas: enteros dentro de su rango y aviso < crítico (el primer error, o ''). */
export function alertProblem(c) { return Object.values(alertErrors(c))[0] || ''; }
/** Datos del emisor que salen en la hoja de la factura (migración 20261205000100): se mandan a la base solo si cambiaron. */
export const ISSUER_KEYS = ['gross_income', 'activity_start'];
/** Parsea una cotización («1.234,56» o «1234.56») con hasta 6 decimales. */
export function parseRate(v) {
  let s = String(v ?? '').trim().replace(/[^\d,.]/g, '');
  if (!s) return null;
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  const n = Number(s); return Number.isFinite(n) && n > 0 ? Math.round(n * 1e6) / 1e6 : null;
}
/** Última cotización (≤ hoy) por moneda. */
export function latestRates(rates, today) {
  const out = {};
  for (const r of rates) if (r.on_date <= today && (!out[r.currency] || r.on_date > out[r.currency].on_date)) out[r.currency] = r;
  return out;
}

// ---------------------------------------------------------------- componente
let onbSeq = 0;
const onbItems = list => (list || ONBOARDING_TEMPLATE).map(title => ({ k: ++onbSeq, title }));
const rateInput = n => (n == null ? '' : String(Number(n)).replace('.', ','));

function agencyPage() {
  return {
    ...helpers, CURRENCIES, LOCALES, TIMEZONES, TAX, SOURCES, ALERT_RULES, ALWAYS_ON, SERVICES, TEAM_SIZES, sample: null, sampleBusy: false,
    loaded: false, loading: false, loadError: '', busy: false, error: '', tried: false, tab: 'agency', fxAll: false, logoFailed: '',
    tenant: null, saved: null, f: null, orig: '', fx: [], used: [], fxCur: 'all', fxEd: null, fxOrig: '', fxTried: false, fxError: '', fxDel: null, newStep: '',

    init() {
      const maybeLoad = () => { if (app().view === 'app' && app().page === 'agency' && !this.loaded && this.canManage) this.load(); };
      this.$watch('$store.app.page', maybeLoad); this.$watch('$store.app.view', maybeLoad);
      window.addEventListener('gf:context', () => { this.loaded = false; this.f = null; maybeLoad(); });
      window.addEventListener('gf:data-changed', e => { if (this.loaded && ['client', 'project', 'fx_rate'].includes(e.detail?.table) && e.detail?.source !== 'agency') this.reloadFx(); });
      window.addEventListener('beforeunload', e => { if (this.dirty) { e.preventDefault(); e.returnValue = ''; } });
      registerPageGuard('agency', () => this.dirty);   // app.go() pregunta antes de irse con cambios sin guardar
      maybeLoad();
    },
    get canManage() { return app().has(MANAGE); },
    /** ¿La agencia carga horas? (lo guardado, no el borrador). Apagado, los ajustes de horas no se muestran; su valor guardado no cambia. */
    get hoursOn() { void app().settings; return app().hoursOn !== false; },   // `settings` es reactivo: al guardar los módulos la vista se entera
    get alertRules() { return alertRulesFor(this.hoursOn); },
    /** Aviso corto mientras Horas queda apagado en el borrador y hay módulos que se apoyan en él. */
    get hoursOffNote() { return this.f ? hoursOffNote(this.toggles.map(t => t.id), this.f.off) : ''; },
    get tid() { return app().tenant?.id; },
    get today() { return app().today; },

    async load() {
      this.loaded = true; this.loading = true; this.loadError = '';
      try { const d = await api().load(this.tid); this.fill(d); }
      catch (e) { this.loadError = 'No se pudo cargar la configuración: ' + this.explain(e); this.loaded = false; }
      this.loading = false;
    },
    async reloadFx() { try { const d = await api().load(this.tid); this.fx = d.fx; this.used = d.used; } catch (_) { /* se ve en la próxima carga */ } },
    fill({ tenant, settings, fx, used }) {
      const s = settings || {};
      this.tenant = tenant; this.saved = s; this.fx = fx || []; this.used = used || [];
      this.f = {
        name: tenant?.name || '', logo_url: tenant?.logo_url || '',
        legal_name: s.legal_name || '', cuit: s.cuit ? A.fmtCuit(s.cuit) : '', tax_condition: s.tax_condition || '', address: s.address || '', city: s.city || '',
        gross_income: s.gross_income || '', activity_start: s.activity_start || '',
        currency: s.currency || 'ARS', report_currency: s.report_currency || 'USD', locale: s.locale || 'es-AR', timezone: s.timezone || 'America/Argentina/Buenos_Aires',
        weekly_hours_default: String(s.weekly_hours_default ?? 40),
        ...Object.fromEntries(CONTACT_KEYS.map(k => [k, s[k] || ''])),
        alert: Object.fromEntries(ALERT_RULES.map(r => [r.key, String(s.alert_config?.[r.key] ?? ALERT_DEFAULTS[r.key])])),
        onbCustom: !!s.onboarding_template, onb: onbItems(s.onboarding_template),
        off: s.enabled_modules ? this.toggles.filter(t => !t.locked && !s.enabled_modules.includes(t.id)).map(t => t.id) : [],
        profile: { services: [...(normalizeProfile(s.agency_profile)?.services || [])], team: normalizeProfile(s.agency_profile)?.team_size || '' },
        ts_ask: s.ask_hours_on_done !== false, ts_approval: !!s.timesheet_approval, ts_lock: s.timesheet_lock_days == null ? '' : String(s.timesheet_lock_days),
      };
      sampleInfo({ fresh: true }).then(x => { this.sample = x; }, () => {});
      this.orig = this.key(); this.error = ''; this.tried = false;
    },
    key() { const { onb, ...rest } = this.f || {}; return JSON.stringify([rest, (onb || []).map(x => x.title)]); },
    get dirty() { return !!this.f && this.orig !== '' && this.key() !== this.orig; },
    discard() { const [rest, onb] = JSON.parse(this.orig); this.f = { ...rest, onb: onb.map(title => ({ k: ++onbSeq, title })) }; this.error = ''; this.tried = false; },
    explain(e) {
      if (isDenied(e)) return /row-level|permission denied/i.test(e?.message || '') ? 'No tenés permiso para hacer este cambio.' : e.message;
      if (e?.code === '23505' && !/^Ya hay/.test(e?.message || '')) return 'Ya hay una cotización de esa moneda para ese día: editala.';
      if (/gross_income|activity_start/.test(e?.message || '') && (e?.code === 'PGRST204' || e?.code === '42703')) {
        console.warn('Falta aplicar la migración 20261205000100_invoice_issuer_data.sql en Supabase.');
        return 'Falta aplicar la actualización de la base: Ingresos Brutos e inicio de actividades. Avisá a quien administra el sistema.';
      }
      if (e?.code === 'PGRST204' || e?.code === '42703' || /could not find the '(contact_|website|payment_|document_footer)/i.test(e?.message || '')) {
        console.warn('Falta aplicar la migración de contacto y cobros de la agencia en Supabase.');
        return 'Falta aplicar la actualización de la base: contacto y cobros de la agencia. Avisá a quien administra el sistema.';
      }
      return this.missingFeature(e, 'configuración de la agencia') || this.msg(e);
    },

    // ---- lo que se guarda
    get tenantRow() { return { name: this.f.name.trim(), logo_url: this.f.logo_url.trim() || null }; },
    get settingsRow() {
      const f = this.f, txt = v => (v || '').trim() || null, int = v => (/^\d+$/.test(String(v).trim()) ? Number(v) : NaN);
      const titles = f.onb.map(x => x.title.trim());
      const factory = JSON.stringify(titles) === JSON.stringify(ONBOARDING_TEMPLATE);
      return {
        legal_name: txt(f.legal_name), cuit: f.cuit.replace(/\D/g, '') || null, tax_condition: f.tax_condition || null, address: txt(f.address), city: txt(f.city),
        gross_income: txt(f.gross_income), activity_start: f.activity_start || null,
        ...Object.fromEntries(CONTACT_KEYS.map(k => [k, txt(f[k])])),
        // como la base: el WhatsApp se guarda sin espacios, guiones ni paréntesis y el pie de documentos en una sola línea
        contact_whatsapp: (txt(f.contact_whatsapp) || '').replace(/[\s().-]/g, '') || null,
        document_footer: (txt(f.document_footer) || '').replace(/\s*\n+\s*/g, ' ').trim() || null,
        currency: f.currency, report_currency: f.report_currency, locale: f.locale, timezone: f.timezone, weekly_hours_default: int(f.weekly_hours_default),
        alert_config: Object.fromEntries(ALERT_RULES.map(r => [r.key, int(f.alert[r.key])])),
        onboarding_template: f.onbCustom && !factory ? titles : null,
        enabled_modules: f.off.length ? this.toggles.filter(t => !f.off.includes(t.id)).map(t => t.id) : null,
        agency_profile: this.profile,
        // horas (migración 20261119000100): solo si la base ya tiene las columnas
        ...(this.tsAvailable ? { ask_hours_on_done: !!f.ts_ask, timesheet_approval: !!f.ts_approval, timesheet_lock_days: String(f.ts_lock).trim() === '' ? null : int(f.ts_lock) } : {}),
      };
    },
    get tsAvailable() { return !!this.saved && 'timesheet_approval' in this.saved; },
    get errors() { return this.f ? settingsErrors(this.tenantRow, this.settingsRow, { prevCuit: this.saved?.cuit || null, today: app().today }) : {}; },
    get problem() { return Object.values(this.errors)[0] || ''; },
    /** Pestaña de cada campo con error. */
    tabOf(k) {
      if (['name', 'logo_url', 'cuit', 'tax_condition', ...ISSUER_KEYS].includes(k)) return 'agency';
      if (CONTACT_KEYS.includes(k)) return 'contact';
      if (['currency', 'report_currency', 'locale', 'timezone', 'weekly_hours_default'].includes(k)) return 'money';
      if (k === 'onboarding') return 'onboarding';
      if (k === 'modules') return 'modules';
      if (k === 'timesheet_lock_days') return 'hours';
      return 'alerts';
    },
    /** En qué pestaña está el problema, para marcarla. */
    get problemTab() { const k = Object.keys(this.errors)[0]; return k ? this.tabOf(k) : ''; },
    /** Error de un campo, visible después de intentar guardar (el CUIT y el logo también al escribir). */
    err(k) { return (this.tried || ([...CONTACT_KEYS, ...ISSUER_KEYS, 'cuit', 'logo_url'].includes(k) && this.dirty)) ? this.errors[k] || '' : ''; },
    get savebarText() {
      const n = Object.keys(this.errors).length;
      if (!n) return 'Hay cambios sin guardar';
      return this.tried ? (n === 1 ? 'Hay 1 cosa para revisar' : `Hay ${n} cosas para revisar`) + ': ' + this.problem : this.problem;
    },
    focusProblem() {
      const t = this.problemTab; if (t) this.tab = t;
      this.$nextTick(() => focusFirstError(this.$root.querySelector(`[data-tab="${this.tab}"]`) || this.$el));
    },
    get cuitState() { const d = this.f.cuit.replace(/\D/g, ''); return !d ? '' : d.length < 11 ? 'short' : A.validCuit(d) ? 'ok' : 'bad'; },
    formatCuit() { if (A.validCuit(this.f.cuit)) this.f.cuit = A.fmtCuit(this.f.cuit); },
    get logoOk() { return /^https:\/\/\S+$/.test(this.f.logo_url.trim()); },
    // ---- sello, vista previa y lista de pendientes (packages/core/src/brand.js)
    /** La agencia como la ven los documentos, con lo que está escrito en pantalla (aunque no esté guardado). */
    get live() { const r = { ...this.settingsRow, ...this.tenantRow }; return CONTACT_KEYS.some(k => this.errors[k]) ? { ...r, ...Object.fromEntries(CONTACT_KEYS.filter(k => this.errors[k]).map(k => [k, null])) } : r; },
    get mark() { return brandMark({ name: this.f.name.trim() || 'Tu agencia', logo_url: this.f.logo_url.trim() }); },
    get showLogo() { return this.mark.kind === 'logo' && this.logoFailed !== this.mark.url; },
    get logoBroken() { return this.mark.kind === 'logo' && this.logoFailed === this.mark.url; },
    get previewContact() { return contactLines(this.live); },
    get previewWa() { return whatsappUrl(this.live.contact_whatsapp); },
    get checklist() { return brandChecklist({ ...this.settingsRow, ...this.tenantRow }).map(c => ({ ...c, ok: c.ok && !(c.key === 'logo' && this.logoBroken), tab: c.key === 'logo' ? 'agency' : 'contact', field: { email: 'ag-email', whatsapp: 'ag-wa', payment: 'ag-pay', logo: 'ag-logo' }[c.key] })).sort((a, b) => a.ok - b.ok); },   // lo que falta primero
    get checklistMissing() { return this.checklist.filter(c => !c.ok).length; },
    jump(c) { this.tab = c.tab; this.$nextTick(() => { const el = this.$root.querySelector('#' + c.field); el?.scrollIntoView({ block: 'center', behavior: 'smooth' }); el?.focus({ preventScroll: true }); }); },
    get baseChanged() { return this.saved && this.f.currency !== (this.saved.currency || 'ARS'); },
    async save() {
      if (this.busy || !this.dirty || !this.canManage) return;
      if (this.problem) { this.tried = true; return this.focusProblem(); }
      this.busy = true; this.error = '';
      try {
        // Si no tocó el contacto, no se mandan esas columnas: una base sin la actualización sigue guardando lo demás.
        const row = { ...this.settingsRow }, sv = this.saved || {};
        if (CONTACT_KEYS.every(k => (row[k] || null) === (sv[k] || null))) for (const k of CONTACT_KEYS) delete row[k];
        if (JSON.stringify(row.agency_profile) === JSON.stringify(normalizeProfile(sv.agency_profile))) delete row.agency_profile;   // idem con el perfil
        if (ISSUER_KEYS.every(k => (row[k] || null) === (sv[k] || null))) for (const k of ISSUER_KEYS) delete row[k];   // idem con Ingresos Brutos e inicio de actividades
        const out = await api().save(this.tid, this.tenantRow, row);
        app().applySettings(out.settings);
        if (this.tab === 'hours' && !this.hoursOn) this.tab = 'modules';   // la pestaña Horas se va con el módulo
        const t = app().tenant; if (t) { t.name = out.tenant.name; t.logo_url = out.tenant.logo_url; t.logo = /^https:/.test(out.tenant.logo_url || '') ? out.tenant.logo_url : null; }
        const d = await api().load(this.tid); this.fill(d);
        app().toast('success', 'Configuración guardada', 'Ya se aplicó en toda la agencia.');
        emitChange('tenant_settings', 'agency');
      } catch (e) { this.error = this.explain(e); app().toast('error', 'No se pudo guardar la configuración', this.error); }
      this.busy = false;
    },

    // ---- módulos
    get toggles() {
      return modules.filter(m => !m.devOnly && !m.soon && !m.hidden).map(m => ({ id: m.id, label: m.label, icon: m.icon, group: typeof m.group === 'function' ? m.group(app()) : m.group, locked: ALWAYS_ON.includes(m.id) }));
    },
    toggleModule(t) { if (t.locked || !this.canManage) return; const i = this.f.off.indexOf(t.id); i < 0 ? this.f.off.push(t.id) : this.f.off.splice(i, 1); },
    /** Una línea que explica el módulo (packages/core/src/onboarding.js → MODULE_INFO). */
    moduleInfo(t) { return (t.locked ? 'Siempre activo. ' : '') + (MODULE_INFO[t.id] || t.group); },

    // ---- perfil de la agencia (servicios y tamaño): marca los módulos recomendados; editarlo no prende ni apaga nada solo
    get profile() { return normalizeProfile({ services: this.f.profile.services, team_size: this.f.profile.team }); },
    toggleService(id) { const a = this.f.profile.services, i = a.indexOf(id); i < 0 ? a.push(id) : a.splice(i, 1); },
    setTeam(id) { this.f.profile.team = this.f.profile.team === id ? '' : id; },
    get recommended() { return recommendedModules(this.profile); },
    /** Módulos apagados según el perfil (los de Fase 2 que no se justifican), para «Usar los recomendados». */
    get recommendedOff() { const on = modulesForProfile(this.profile); return on ? this.toggles.filter(t => !t.locked && !on.includes(t.id)).map(t => t.id) : null; },
    get matchesRecommended() { const off = this.recommendedOff; return !off || JSON.stringify([...off].sort()) === JSON.stringify([...this.f.off].sort()); },
    useRecommended() { const off = this.recommendedOff; if (off && this.canManage) this.f.off = off; },

    // ---- datos de ejemplo (se cargan acá o desde Inicio; se borran desde el aviso de Inicio)
    async loadSample() {
      if (this.sampleBusy || !this.canManage) return;
      this.sampleBusy = true;
      try {
        const n = await loadSampleData(); this.sample = await sampleInfo({ fresh: true });
        app().toast('success', 'Cargamos los datos de ejemplo', `${n.clients} clientes, ${n.projects} proyectos, ${n.tasks} tareas y una factura en borrador. Los borrás desde Inicio.`);
      } catch (e) { app().toast('error', 'No se pudieron cargar los datos de ejemplo', this.msg(e)); }
      this.sampleBusy = false;
    },
    async removeSampleFromHome() { if (await app().go('home')) instanceOf('home')?.askRemoveSample(); },

    // ---- onboarding
    addStep() { const t = this.newStep.trim(); if (!t) return; this.f.onb.push({ k: ++onbSeq, title: t.slice(0, 120) }); this.f.onbCustom = true; this.newStep = ''; },
    removeStep(i) { this.f.onb.splice(i, 1); this.f.onbCustom = true; },
    moveStep(i, d) { const a = this.f.onb, j = i + d; if (j < 0 || j >= a.length) return; [a[i], a[j]] = [a[j], a[i]]; this.f.onbCustom = true; },
    resetOnboarding() { this.f.onb = onbItems(null); this.f.onbCustom = false; },
    get onbIsFactory() { return JSON.stringify(this.f.onb.map(x => x.title.trim())) === JSON.stringify(ONBOARDING_TEMPLATE); },

    // ---- tipos de cambio
    /** Fuente de las cotizaciones automáticas: 'BNA', 'MEP' o null (todo a mano). Se guarda al elegir. */
    get fxAuto() { return this.saved && 'fx_auto_source' in this.saved ? this.saved.fx_auto_source : null; },
    get fxAutoAvailable() { return !!this.saved && 'fx_auto_source' in this.saved && this.base === 'ARS'; },
    async setFxAuto(source) {
      if (!this.canManage || this.busy || source === this.fxAuto) return;
      this.busy = true;
      try {
        const row = await api().setFxAuto(this.tid, source);
        this.saved = { ...this.saved, fx_auto_source: row.fx_auto_source ?? null };
        app().toast('success', source ? 'Cotizaciones automáticas activadas' : 'Cotizaciones automáticas apagadas', source ? `Se actualizan solas cada día hábil (${source}).` : 'Vas a cargarlas a mano.');
      } catch (e) { app().toast('error', 'No se pudo cambiar', this.explain(e)); }
      this.busy = false;
    },
    get base() { return this.saved?.currency || 'ARS'; },
    get latest() { return latestRates(this.fx, this.today); },
    /** Monedas que hacen falta convertir: las de clientes y proyectos activos y la de reporte. */
    get needed() { return [...new Set([...this.used, this.saved?.report_currency || 'USD'])].filter(c => c && c !== this.base).sort(); },
    get fxCurrencies() { return [...new Set([...this.needed, ...this.fx.map(r => r.currency)])].filter(c => c !== this.base).sort(); },
    ageOf(r) { return r ? A.dayNum(this.today) - A.dayNum(r.on_date) : null; },
    get fxWarnings() {
      const out = [];
      for (const c of this.needed) {
        const r = this.latest[c];
        if (!r) out.push({ cur: c, kind: 'missing', text: `Falta el tipo de cambio de ${c}: los montos en ${c} no se pueden convertir y quedan fuera de MRR, márgenes y reportes.` });
        else if (this.ageOf(r) > STALE_DAYS) out.push({ cur: c, kind: 'stale', text: `La última cotización de ${c} es del ${this.fmtShort(r.on_date, true)} (hace ${this.ageOf(r)} días). Cargá la de hoy para que las conversiones sean actuales.` });
      }
      return out;
    },
    get fxAllRows() { return this.fx.filter(r => this.fxCur === 'all' || r.currency === this.fxCur); },
  get fxRows() { return this.fxAll ? this.fxAllRows : this.fxAllRows.slice(0, 12); },
    fxPrev(r) { return this.fx.find(x => x.currency === r.currency && x.on_date < r.on_date) || null; },
    fxDelta(r) { const p = this.fxPrev(r); return p && Number(p.rate) ? ((Number(r.rate) - Number(p.rate)) / Number(p.rate)) * 100 : null; },
    fmtRate(n) { return this.num(n, Number(n) < 10 ? 4 : 2); },
    openFx(r = null, cur = null) {
      if (!this.canManage) return;
      const c = cur || (this.fxCur !== 'all' ? this.fxCur : this.needed[0] || 'USD');
      this.fxEd = r ? { id: r.id, currency: r.currency, on_date: r.on_date, rate: rateInput(r.rate), source: r.source || 'manual' }
        : { id: null, currency: c, on_date: this.today, rate: rateInput(this.latest[c]?.rate), source: this.latest[c]?.source || 'BNA' };
      this.fxError = ''; this.fxTried = false; this.fxOrig = JSON.stringify(this.fxEd);
      guardDialog(this.$refs.fx, () => JSON.stringify(this.fxEd) !== this.fxOrig);
      this.$refs.fx.showModal(); this.$nextTick(() => { this.$refs.fxRate?.focus(); this.$refs.fxRate?.select(); });
    },
    fxCurChanged() { if (!this.fxEd.id) { const l = this.latest[this.fxEd.currency]; this.fxEd.rate = rateInput(l?.rate); if (l) this.fxEd.source = l.source; } },
    get fxRow() { return this.fxEd && { ...this.fxEd, rate: parseRate(this.fxEd.rate) }; },
    /** Errores del diálogo de cotización por campo: { on_date, rate, general }. */
    get fxErrors() {
      if (!this.fxEd) return {};
      const r = this.fxRow, e = {};
      if (!/^\d{4}-\d{2}-\d{2}$/.test(r.on_date || '')) e.on_date = 'Elegí la fecha de la cotización.';
      else if (r.on_date > this.today) e.on_date = 'La fecha no puede ser futura.';
      else if (this.fx.some(x => x.id !== this.fxEd.id && x.currency === this.fxEd.currency && x.on_date === this.fxEd.on_date)) e.on_date = `Ya hay una cotización de ${this.fxEd.currency} para ese día: editala desde la lista.`;
      if (!(Number(r.rate) > 0)) e.rate = 'Escribí la cotización como número mayor que 0 (por ejemplo 1.250,50).';
      if (!Object.keys(e).length) { const g = fxProblem(r, this.base, this.today); if (g) e.general = g; }
      return e;
    },
    get fxProblemText() { return Object.values(this.fxErrors)[0] || ''; },
    get fxHint() {
      const n = Object.keys(this.fxErrors).length; if (!n) return JSON.stringify(this.fxEd) === this.fxOrig && this.fxEd?.id ? 'Sin cambios' : '';
      return this.fxTried ? (n === 1 ? 'Hay 1 cosa para revisar' : `Hay ${n} cosas para revisar`) : this.fxProblemText;
    },
    fxShow(k) { return this.fxTried && !!this.fxErrors[k]; },
    closeFx() { return closeGuarded(this.$refs.fx); },
    get fxJump() {
      const r = this.fxRow, l = this.latest[r?.currency];
      if (!r?.rate || !l || l.id === r.id || !Number(l.rate)) return null;
      const d = ((r.rate - Number(l.rate)) / Number(l.rate)) * 100;
      return Math.abs(d) >= 20 ? d : null;
    },
    async saveFx() {
      if (this.fxProblemText) { this.fxTried = true; this.$nextTick(() => focusFirstError(this.$refs.fx)); return; }
      this.busy = true; this.fxError = '';
      try {
        const r = this.fxRow; await api().saveFx(this.tid, r);
        this.$refs.fx._gfDirty = null; this.$refs.fx.close(); app().toast('success', 'Tipo de cambio guardado', `1 ${r.currency} = ${this.fmtRate(r.rate)} ${this.base} · ${this.fmtShort(r.on_date, true)}`);
        await this.reloadFx(); emitChange('fx_rate', 'agency');
      } catch (e) { this.fxError = this.explain(e); app().toast('error', 'No se pudo guardar la cotización', this.fxError); }
      this.busy = false;
    },
    async askDeleteFx(r) { this.fxDel = r; if (this.$refs.fx.open && !(await closeGuarded(this.$refs.fx))) return; this.$refs.fxConfirm.showModal(); },
    async confirmDeleteFx() {
      const r = this.fxDel; if (!r) return; this.busy = true;
      try {
        await api().deleteFx(this.tid, r.id); this.$refs.fxConfirm.close(); app().toast('success', 'Cotización eliminada', `${r.currency} del ${this.fmtShort(r.on_date, true)}`);
        await this.reloadFx(); emitChange('fx_rate', 'agency');
      } catch (e) { this.$refs.fxConfirm.close(); app().toast('error', 'No se pudo eliminar', this.explain(e)); }
      this.busy = false;
    },

    /** Para otros módulos (Inicio): abre una pestaña de Configuración. */
    openTab(t) { if (['agency', 'contact', 'money', 'alerts', 'onboarding', 'modules', 'notify'].includes(t)) this.tab = t; },

    commands() {
      return this.canManage ? [
        { label: 'Cargar cotización de hoy', icon: 'coins', run: async () => { if (!(await app().go('agency'))) return; this.tab = 'money'; this.$nextTick(async () => { if (!this.f) await this.load(); this.openFx(); }); } },
        { label: 'Configurar alertas', icon: 'bell', run: async () => { if (await app().go('agency')) this.tab = 'alerts'; } },
      ] : [];
    },
  };
}

register({
  id: 'agency', component: agencyPage,
  commands: () => instanceOf('agency')?.commands() || [],
});
