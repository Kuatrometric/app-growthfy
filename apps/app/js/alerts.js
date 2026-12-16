// Store de alertas (campana). Las reglas están en packages/core/src/alerts.js; en producción las calcula la base (current_alerts)
// y el estado por persona (leída / pospuesta) se guarda en alert_state. Se recalculan al entrar, cada minuto y cuando un
// módulo avisa que cambiaron datos (evento `gf:data-changed`).
// La campana las muestra agrupadas por cliente (packages/core/src/alert-groups.js) y el número rojo cuenta solo las críticas sin leer.
import { app, helpers, instanceOf } from './core.js';
import { CATEGORIES } from '../../../packages/core/src/alerts.js';
import { groupAlerts, emptyIndex } from '../../../packages/core/src/alert-groups.js';
import { api } from '../../../packages/client/src/alerts/index.js';
import { MUTE_KEY, TARGETS, SEV_LABELS, CAT_SHORT, visibleAlerts, alertIcon, alertLabel, sevLabel, alertTarget, groupIcon, groupCats, fillRefs } from '../../../packages/client/src/alerts/model.js';

// Índice para saber de qué cliente es cada alerta (fuera del store: Alpine no necesita observarlo; `refsVersion` avisa cuándo cambió).
let refIdx = emptyIndex();

export { TARGETS, SEV_LABELS };   // los usan shell.js (links directos) y las pantallas

export function createAlerts() {
  return {
    ...helpers,
    all: [], loading: false, error: '', timer: null, categories: CATEGORIES, expanded: {}, refsVersion: 0,
    muted: (() => { try { return JSON.parse(localStorage.getItem(MUTE_KEY) || '[]'); } catch (_) { return []; } })(),

    init() {
      window.addEventListener('gf:context', () => { refIdx = emptyIndex(); this.expanded = {}; this.refresh(); });
      window.addEventListener('gf:data-changed', () => this.refresh());
      window.addEventListener('gf:refresh', e => { if (e.detail?.reason === 'back') this.refresh(); });   // volvió a la pestaña: no esperar al minuto
      clearInterval(this.timer); this.timer = setInterval(() => this.refresh(), 60_000);
    },
    /** Alertas visibles: sin las pospuestas ni las de categorías silenciadas (las críticas se ven siempre). */
    get items() { return visibleAlerts(this.all, this.muted); },
    get unread() { return this.items.filter(a => !a.read_at); },
    get count() { return this.unread.length; },
    /** Lo único que va en rojo en la campana: las críticas sin leer. El resto se cuenta en el panel, en neutro. */
    get critical() { return this.unread.filter(a => a.severity === 'critical'); },
    /** Alertas agrupadas por cliente (o por la entidad), la más grave arriba (packages/core/src/alert-groups.js). */
    get groups() { this.refsVersion; return groupAlerts(this.items, refIdx); },
    isOpen(g) { return g.items.length === 1 || !!this.expanded[g.key]; },
    toggleGroup(g) { this.expanded = { ...this.expanded, [g.key]: !this.expanded[g.key] }; },
    /** Completa el índice de clientes de las alertas (dos vueltas: tarea → proyecto y propuesta → oportunidad, y después los nombres). */
    async loadRefs() {
      const tid = app()?.tenant?.id;
      await fillRefs(this.all, refIdx, need => api().refs(need, tid));
      this.refsVersion++;
    },

    async refresh() {
      if (app()?.view !== 'app') { this.all = []; return; }
      this.loading = true;
      try {
        this.all = await api().list();
        this.error = '';
        await this.loadRefs().catch(() => {});   // sin el índice se agrupa por entidad: la campana sigue andando
      } catch (e) { this.error = this.msg(e); }
      this.loading = false;
    },

    async setState(a, patch) {
      Object.assign(a, patch);
      try { await api().setState(a); }
      catch (e) { app().toast('error', 'No se pudo guardar el estado de la alerta', this.msg(e)); }
    },
    markRead(a) { return this.setState(a, { read_at: new Date().toISOString() }); },
    async markAll() { for (const a of this.unread) await this.markRead(a); },
    snooze(a, hours = 24) { return this.setState(a, { snoozed_until: new Date(Date.now() + hours * 36e5).toISOString(), read_at: new Date().toISOString() }); },
    async markGroup(g) { for (const a of g.items.filter(x => !x.read_at)) await this.markRead(a); },
    async snoozeGroup(g, hours = 24) {
      for (const a of [...g.items]) await this.snooze(a, hours);
      app().toast('info', 'Pospusiste ' + this.plural(g.items.length, 'alerta', 'alertas') + ' de ' + g.label, 'Vuelven mañana si siguen pendientes.');
    },
    /** Categorías que se pueden silenciar desde un grupo: las de sus alertas no críticas (las críticas se ven siempre). */
    groupCats(g) { return groupCats(g, this.muted); },
    muteFromGroup(key) {
      if (!this.isMuted(key)) this.toggleMute(key);
      app().toast('info', 'Silenciaste las alertas de ' + (CAT_SHORT[key] || key), 'Las críticas te siguen llegando. Las volvés a activar en «Mis alertas».');
    },

    isMuted(key) { return this.muted.includes(key); },
    toggleMute(key) {
      this.muted = this.isMuted(key) ? this.muted.filter(k => k !== key) : [...this.muted, key];
      try { localStorage.setItem(MUTE_KEY, JSON.stringify(this.muted)); } catch (_) {}
    },

    icon: alertIcon,
    label: alertLabel,
    /** Una sola escala de severidad en toda la app: Crítica / Aviso / Info. */
    sevLabel,
    target: alertTarget,
    /** Va a la pantalla de la alerta y abre la entidad (si el módulo lo permite). */
    async open(a) {
      const t = alertTarget(a); this.markRead(a);
      document.getElementById('notif-pop')?.querySelector('[aria-expanded="true"]')?.click();
      if (!t) return;
      if (await app().go(t.module, t.param ? { [t.param]: a.entity_id } : undefined) && t.method) instanceOf(t.module)?.[t.method]?.(a.entity_id);
    },
    /** Abre la campana. Después del clic que la pidió (si no, el «clic afuera» del popover la vuelve a cerrar en el mismo evento). */
    openPanel() { setTimeout(() => { const b = document.querySelector('#notif-pop > button'); if (b?.getAttribute('aria-expanded') !== 'true') b?.click(); }); },
    /** Desde Inicio: un grupo de una alerta la abre; uno de varias abre la campana con ese grupo desplegado. */
    openGroup(g) {
      if (g.items.length === 1) return this.open(g.top);
      this.expanded = { ...this.expanded, [g.key]: true };
      this.openPanel();
    },
    groupIcon,
  };
}
