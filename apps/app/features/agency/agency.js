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
import { ALERT_RULES, ALWAYS_ON, MANAGE, SOURCES, TAX, settingsErrors } from '../../../../packages/client/src/agency/model.js';
import * as M from '../../../../packages/client/src/agency/model.js';

// Las reglas puras viven en packages/client/src/agency/model.js (las usan esta pantalla y la de React).
export { ALERT_DEFAULTS, HOURS_ALERT_KEYS, alertRulesFor, HOURS_DEPENDENTS, hoursOffNote, alertProblem, ISSUER_KEYS, parseRate, latestRates } from '../../../../packages/client/src/agency/model.js';
import { STALE_FX_DAYS as STALE_DAYS, CONTACT_KEYS, LOCALES, TIMEZONES, ALERT_DEFAULTS, alertRulesFor, hoursOffNote, ISSUER_KEYS, parseRate, latestRates, rateInput } from '../../../../packages/client/src/agency/model.js';

// ---------------------------------------------------------------- componente
let onbSeq = 0;
const onbItems = list => (list || ONBOARDING_TEMPLATE).map(title => ({ k: ++onbSeq, title }));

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
      this.tenant = tenant; this.saved = settings || {}; this.fx = fx || []; this.used = used || [];
      this.f = M.agencyForm(tenant, settings, this.toggles, onbItems);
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
    get settingsRow() { return M.settingsRowOf(this.f, this.toggles, { tsAvailable: this.tsAvailable }); },
    get tsAvailable() { return M.timesheetColumns(this.saved); },
    get errors() { return this.f ? settingsErrors(this.tenantRow, this.settingsRow, { prevCuit: this.saved?.cuit || null, today: app().today }) : {}; },
    get problem() { return Object.values(this.errors)[0] || ''; },
    tabOf: M.tabOf,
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
        const row = M.changedSettings(this.settingsRow, this.saved);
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
    get fxErrors() { return this.fxEd ? M.fxFormErrors(this.fxEd, { fx: this.fx, base: this.base, today: this.today }) : {}; },
    get fxProblemText() { return Object.values(this.fxErrors)[0] || ''; },
    get fxHint() {
      const n = Object.keys(this.fxErrors).length; if (!n) return JSON.stringify(this.fxEd) === this.fxOrig && this.fxEd?.id ? 'Sin cambios' : '';
      return this.fxTried ? (n === 1 ? 'Hay 1 cosa para revisar' : `Hay ${n} cosas para revisar`) : this.fxProblemText;
    },
    fxShow(k) { return this.fxTried && !!this.fxErrors[k]; },
    closeFx() { return closeGuarded(this.$refs.fx); },
    get fxJump() { return M.fxJumpOf(this.fxEd, this.latest); },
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
