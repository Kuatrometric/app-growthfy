// Notificaciones fuera de la app (email y WhatsApp).
//  * Panel «Notificaciones» de cada persona (menú de la persona, abajo a la izquierda): qué avisos y por qué canal, número de WhatsApp con su
//    consentimiento, «Enviar prueba» y los últimos envíos. Cada persona edita solo lo suyo (RLS de notify_pref).
//  * Sección «Notificaciones» de Configuración (componente `notifyAgency`, montado dentro de apps/app/features/agency/agency.html): canales de la agencia y los días y
//    horas de los recordatorios y del resumen semanal. Escribe agencia:manage.
// Contrato: docs/DATA-MODEL.md → «Notificaciones fuera de la app». Reglas puras: packages/core/src/notify.js. Envío: apps/api/supabase/functions/notify.
// En la demo todo vive en memoria y no sale ningún mensaje.
import { app, demo, helpers, register, instanceOf, guardDialog, closeGuarded, focusFirstError, pageGuards, registerPageGuard, isDenied } from '../../js/core.js';
import * as N from '../../../../packages/core/src/notify.js';
import { api } from '../../../../packages/client/src/notifications/index.js';

const SETTINGS_KEYS = ['email_enabled', 'whatsapp_enabled', 'reminders_enabled', 'reminder_slots', 'digest_enabled', 'digest_dow', 'digest_time'];

/** Error para mostrar: falta la migración, sin permiso o el mensaje de la base. */
function explain(e) {
  const missing = helpers.missingFeature(e, '20261116000100_notifications.sql'); if (missing) return missing;
  if (isDenied(e)) return 'No tenés permiso para hacer este cambio.';
  return e?.message || String(e);
}

// ---------------------------------------------------------------- panel de la persona

function notificationsPanel() {
  return {
    ...helpers, demo, KINDS: N.KINDS, STATUS_TEXT: N.STATUS_TEXT, KIND_TEXT: N.KIND_TEXT,
    open: false, loading: false, loadError: '', settings: N.settingsWithDefaults(null), outbox: [], f: null, orig: '', tried: false, busy: false, error: '', testing: false, gen: 0,

    init() {
      window.addEventListener('gf:context', () => { this.open = false; this.$refs.dlg?.open && this.$refs.dlg.close(); });
    },
    get me() { return app().me; },
    get agencyName() { return app().tenant?.name || 'la agencia'; },
    get pending() { return this.me?.auth_user_id === null; },

    async openPanel() {
      guardDialog(this.$refs.dlg, () => this.dirty);
      if (app().view !== 'app') return;
      Object.assign(this, { tried: false, error: '', loadError: '', f: null, orig: '' });
      this.open = true; this.$refs.dlg.showModal();
      await this.load();
    },
    async load() {
      const g = ++this.gen; this.loading = true; this.loadError = '';
      try {
        const d = await api().load(this.me?.id, app().tenant?.id); if (g !== this.gen) return;
        this.settings = N.settingsWithDefaults(d.settings); this.outbox = d.outbox || []; this.fill(d.pref);
      } catch (e) { if (g === this.gen) this.loadError = explain(e); }
      if (g === this.gen) this.loading = false;
    },
    fill(pref) {
      const p = N.prefWithDefaults(pref);
      this.f = { email: Object.fromEntries(N.KIND_KEYS.map(k => [k, p.email_kinds.includes(k)])), whatsapp: Object.fromEntries(N.KIND_KEYS.map(k => [k, p.whatsapp_kinds.includes(k)])),
        whatsapp_number: p.whatsapp_number, whatsapp_opt_in: p.whatsapp_opt_in, whatsapp_opt_in_at: p.whatsapp_opt_in_at, savedNumber: p.whatsapp_number };
      this.orig = this.key(); this.tried = false; this.error = '';
    },
    key() { const { whatsapp_opt_in_at, savedNumber, ...rest } = this.f || {}; return JSON.stringify(rest); },
    get dirty() { return !!this.f && this.key() !== this.orig; },
    get row() {
      const f = this.f;
      return { email_kinds: N.KIND_KEYS.filter(k => f.email[k]), whatsapp_kinds: N.KIND_KEYS.filter(k => f.whatsapp[k]),
        whatsapp_number: f.whatsapp_number.trim(), whatsapp_opt_in: !!f.whatsapp_opt_in };
    },
    get errors() { return this.f ? N.prefErrors(this.row) : {}; },
    show(k) { return this.tried && !!this.errors[k]; },
    get hint() {
      const n = Object.keys(this.errors).length;
      if (n) return this.tried ? (n === 1 ? 'Hay 1 cosa para revisar' : `Hay ${n} cosas para revisar`) : '';
      return this.dirty ? '' : 'Sin cambios';
    },
    /** Al cambiar el número, el consentimiento se vuelve a dar (es para ese número). */
    numberChanged() { if (N.normalizeWhatsapp(this.f.whatsapp_number) !== this.f.savedNumber) this.f.whatsapp_opt_in = false; },
    get waReady() { return this.settings.whatsapp_enabled && this.f?.whatsapp_opt_in && !!N.normalizeWhatsapp(this.f?.whatsapp_number); },
    get emailOff() { return !this.settings.email_enabled; },
    get waOff() { return !this.settings.whatsapp_enabled; },
    get nextReminder() {
      if (!this.settings.reminders_enabled || !this.settings.reminder_slots.length) return '';
      return N.slotText(N.nextSlot(this.settings.reminder_slots, N.localParts(Date.now(), app().settings?.timezone || undefined)));
    },
    get scheduleText() {
      const s = this.settings, parts = [];
      if (s.reminders_enabled && s.reminder_slots.length) parts.push('Recordatorio de horas: ' + N.slotsText(s.reminder_slots) + (this.nextReminder ? ` (el próximo, ${this.nextReminder})` : ''));
      if (s.digest_enabled) parts.push('Resumen semanal: ' + N.slotsText([{ dow: s.digest_dow, time: s.digest_time }]));
      return parts.join(' · ');
    },
    statusTone(o) { return o.status === 'sent' ? 'ok' : o.status === 'failed' ? 'over' : o.status === 'skipped' ? 'warn' : ''; },

    async save() {
      if (this.busy || !this.f) return;
      if (Object.keys(this.errors).length) { this.tried = true; this.$nextTick(() => focusFirstError(this.$refs.dlg)); return; }
      if (!this.dirty) return;
      this.busy = true; this.error = '';
      try {
        const row = { ...this.row, whatsapp_number: N.normalizeWhatsapp(this.row.whatsapp_number) || null };
        const saved = await api().savePref(this.me.id, row);
        this.fill(saved);
        app().toast('success', 'Notificaciones guardadas', this.waReady ? 'Te van a llegar por email y WhatsApp según elegiste.' : 'Te van a llegar según elegiste.');
      } catch (e) { this.error = explain(e); app().toast('error', 'No se pudieron guardar las notificaciones', this.error); }
      this.busy = false;
    },
    async sendTest() {
      if (this.testing) return;
      if (this.dirty) { app().toast('info', 'Guardá los cambios primero', 'La prueba usa lo que tenés guardado.'); return; }
      this.testing = true;
      try {
        const r = await api().sendTest();
        if (r.demo) app().toast('info', 'En la demo no se envían mensajes', 'La prueba quedó en «Últimos envíos», pero no sale ningún email ni WhatsApp.');
        else if (r.sent && !r.failed && !r.skipped) app().toast('success', 'Prueba enviada', 'Revisá tu email' + (this.waReady ? ' y tu WhatsApp.' : '.'));
        else {
          const why = (r.results || []).find(x => x.error)?.error;
          app().toast(r.sent ? 'info' : 'error', r.sent ? 'La prueba salió por un solo canal' : 'La prueba no salió', why || 'Mirá «Últimos envíos».');
        }
        const d = await api().load(this.me.id, app().tenant?.id); this.outbox = d.outbox || [];
      } catch (e) { app().toast('error', 'No se pudo enviar la prueba', explain(e)); }
      this.testing = false;
    },
    close() { return closeGuarded(this.$refs.dlg); },
    onClose() { this.open = false; this.f = null; this.orig = ''; this.tried = false; this.error = ''; },
    commands() { return [{ label: 'Notificaciones (email y WhatsApp)', icon: 'bell', run: () => this.openPanel() }]; },
  };
}

// ---------------------------------------------------------------- Configuración → Notificaciones (agencia)
let agencySection = null, guarded = false;
function notifyAgency() {
  return {
    ...helpers, DAYS: N.DAYS, MAX_SLOTS: N.MAX_SLOTS,
    s: null, orig: '', loading: false, loadError: '', busy: false, tried: false, error: '', loadedFor: null,
    init() {
      const maybe = () => { if (this.tab === 'notify' && this.loadedFor !== app().tenant?.id) this.load(); };
      this.$watch('tab', maybe);
      // Configuración ya pregunta antes de salir con cambios sin guardar: se suma esta sección (se guarda aparte).
      agencySection = this;
      if (!guarded) { guarded = true; const prev = pageGuards.get('agency'); registerPageGuard('agency', () => !!prev?.() || !!agencySection?.ndirty); }
      window.addEventListener('gf:context', () => { this.loadedFor = null; this.s = null; maybe(); });
      maybe();
    },
    get canManage() { return app().has('agencia:manage'); },
    async load() {
      this.loadedFor = app().tenant?.id; this.loading = true; this.loadError = '';
      try { this.fill(await api().loadSettings(app().tenant?.id)); }
      catch (e) { this.loadError = explain(e); this.loadedFor = null; }
      this.loading = false;
    },
    fill(row) { const s = N.settingsWithDefaults(row); this.s = { ...s, reminder_slots: s.reminder_slots.map(x => ({ ...x })) }; this.orig = JSON.stringify(this.s); this.tried = false; this.error = ''; },
    get nerrors() { return this.s ? N.settingsErrors(this.normalized) : {}; },
    get normalized() { const s = this.s; return { ...s, digest_dow: Number(s.digest_dow), reminder_slots: s.reminder_slots.map(x => ({ dow: Number(x.dow), time: x.time })) }; },
    get ndirty() { return !!this.s && JSON.stringify(this.normalized) !== this.orig; },
    nshow(k) { return this.tried && !!this.nerrors[k]; },
    addSlot() { if (this.s.reminder_slots.length < N.MAX_SLOTS) this.s.reminder_slots.push({ dow: 3, time: '16:00' }); },
    removeSlot(i) { this.s.reminder_slots.splice(i, 1); },
    get nhint() {
      const n = Object.keys(this.nerrors).length;
      if (n) return this.tried ? Object.values(this.nerrors)[0] : '';
      return this.ndirty ? '' : 'Sin cambios';
    },
    get summary() {
      const s = this.s; if (!s) return '';
      const ch = [s.email_enabled && 'email', s.whatsapp_enabled && 'WhatsApp'].filter(Boolean);
      return ch.length ? 'Los avisos salen por ' + ch.join(' y ') + '.' : 'No sale ningún aviso fuera de la app: solo la campana.';
    },
    discardN() { this.fill(JSON.parse(this.orig)); },
    async saveN() {
      if (this.busy || !this.canManage) return;
      if (Object.keys(this.nerrors).length) { this.tried = true; this.$nextTick(() => focusFirstError(this.$el)); return; }
      if (!this.ndirty) return;
      this.busy = true; this.error = '';
      try {
        const row = Object.fromEntries(SETTINGS_KEYS.map(k => [k, this.normalized[k]]));
        this.fill(await api().saveSettings(app().tenant?.id, row));
        app().toast('success', 'Notificaciones de la agencia guardadas', this.summary);
      } catch (e) { this.error = explain(e); app().toast('error', 'No se pudieron guardar las notificaciones', this.error); }
      this.busy = false;
    },
  };
}
export { notifyAgency };

register({
  id: 'notifications', component: notificationsPanel,
  commands: () => instanceOf('notifications')?.commands() || [],
});
