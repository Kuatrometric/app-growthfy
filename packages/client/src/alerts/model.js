// alerts: lo que comparten la campana de Alpine (apps/app/js/alerts.js) y la de React (apps/web/src/features/alerts): adónde lleva cada
// alerta, su ícono y su nombre, qué se ve (sin pospuestas ni silenciadas) y el índice de clientes para agruparlas.
// Reglas: packages/core/src/alerts.js (las calcula la base, current_alerts). Grupos: packages/core/src/alert-groups.js.
import { categoryOf } from '../../../core/src/alerts.js';
import { missingRefs } from '../../../core/src/alert-groups.js';

/** Clave de localStorage con las categorías silenciadas (por navegador, igual en las dos apps). */
export const MUTE_KEY = 'gf:alerts-muted';
/** Nombre corto de cada categoría para «Silenciar …» desde un grupo de la campana. */
export const CAT_SHORT = { burn: 'consumo de horas', billing: 'facturación', contracts: 'contratos y ajustes', work: 'tareas y horas', clients: 'onboarding',
  sales: 'comercial', content: 'contenidos', capacity: 'capacidad' };

/** A qué módulo lleva cada tipo de entidad y con qué método del módulo se abre (docs/MODULES.md). También lo usan los links directos (shell.js).
 *  `param`: si la pantalla ya vive en React (`web: true`), la entidad viaja como parámetro de su ruta (#/capacidad?member=<id>). */
export const TARGETS = {
  project: { module: 'projects', method: 'openProject', label: 'el proyecto' },
  client: { module: 'clients', method: 'openClient', param: 'open', label: 'el cliente' },
  invoice: { module: 'invoices', method: 'openInvoice', label: 'la factura' },
  task: { module: 'tasks', method: 'openTask', label: 'la tarea' },
  time: { module: 'time', method: null, label: 'Horas' },
  deal: { module: 'crm', method: 'openDeal', param: 'deal', label: 'la oportunidad' },
  proposal: { module: 'proposals', method: 'openProposal', param: 'proposal', label: 'la propuesta' },
  content: { module: 'content', method: 'openItem', label: 'el contenido' },
  capacity: { module: 'capacity', method: 'focusMember', param: 'member', label: 'la planificación' },
  timesheet: { module: 'time', method: 'openTimesheet', label: 'la semana' },
  member: { module: 'team', method: 'openPerson', param: 'person', label: 'la ficha' },
  strategy: { module: 'strategy', method: 'openStrategy', param: 'client', label: 'la estrategia' },   // «#/estrategia/<cliente>» → #/estrategia?client=<cliente> en React: el editor de ese cliente
};
/** Los bots de la demo (bot-…) no están en Equipo: su alerta se abre en Bots. */
export const BOT_TARGET = { module: 'bots', method: 'openBot', label: 'el bot' };
export const ICONS = { burn_warn: 'clock', burn_over: 'clock', budget_over: 'gauge', deliverables_behind: 'list-check', invoice_overdue: 'receipt-due', period_unbilled: 'receipt',
  contract_ending: 'calendar', fee_adjust_due: 'trending-up', task_overdue: 'tasks', task_ai_review: 'sparkles', ai_notice_failing: 'alert', timesheet_missing: 'timer', onboarding_stuck: 'building',
  deal_stale: 'funnel', deal_close_overdue: 'funnel', proposal_expiring: 'file-text', proposal_viewed: 'eye', proposal_accepted: 'circle-check', proposal_changes: 'message', content_waiting_client: 'calendar-check',
  content_changes: 'message', content_due: 'calendar', overallocated: 'users',
  timesheet_review: 'calendar-check', timesheet_rejected: 'timer', task_mention: 'message' };
export const RULE_LABELS = { burn_warn: 'Consumo de horas', burn_over: 'Horas superadas', budget_over: 'Presupuesto de horas', deliverables_behind: 'Entregables', invoice_overdue: 'Cobranza',
  period_unbilled: 'Facturación', contract_ending: 'Contrato', fee_adjust_due: 'Ajuste de fee', task_overdue: 'Tarea', timesheet_missing: 'Horas', onboarding_stuck: 'Onboarding',
  deal_stale: 'Comercial', deal_close_overdue: 'Comercial', proposal_expiring: 'Propuesta', proposal_viewed: 'Propuesta', proposal_accepted: 'Propuesta', proposal_changes: 'Propuesta', content_waiting_client: 'Contenidos',
  content_changes: 'Contenidos', content_due: 'Contenidos', overallocated: 'Capacidad',
  timesheet_review: 'Horas para aprobar', timesheet_rejected: 'Horas', task_mention: 'Mención' };

/** Escala de severidad única (campana, Inicio y alertas). */
export const SEV_LABELS = { critical: 'Crítica', warning: 'Aviso', info: 'Info' };

/** @typedef {{ event_key: string, rule: string, severity: string, entity_type?: string, entity_id?: string, read_at?: string | null, snoozed_until?: string | null, [k: string]: any }} Alert */

/** Alertas visibles: sin las pospuestas ni las de categorías silenciadas (las críticas se ven siempre). @param {Alert[]} all @param {string[]} muted @param {string} [now] */
export function visibleAlerts(all, muted, now = new Date().toISOString()) {
  return (all || []).filter(a => !(a.snoozed_until && a.snoozed_until > now) && (a.severity === 'critical' || !muted.includes(categoryOf(a.rule))));
}
export const alertIcon = (/** @type {Alert} */ a) => /** @type {Record<string, string>} */ (ICONS)[a.rule] || 'bell';
export const alertLabel = (/** @type {Alert} */ a) => /** @type {Record<string, string>} */ (RULE_LABELS)[a.rule] || 'Alerta';
export const sevLabel = (/** @type {string} */ sev) => /** @type {Record<string, string>} */ (SEV_LABELS)[sev] || 'Info';
/** Adónde lleva una alerta: { module, method, param?, label } o null. @param {Alert | null | undefined} a */
export function alertTarget(a) {
  if (!a) return null;
  const t = /** @type {Record<string, { module: string, method: string | null, param?: string, label: string }>} */ (TARGETS)[a.entity_type || ''];
  if (t?.module === 'team' && String(a.entity_id || '').startsWith('bot-')) return BOT_TARGET;
  return t || null;
}
/** Ícono de un grupo: el edificio si es de un cliente; si no, el de su alerta más grave. @param {{ kind: string, top: Alert }} g */
export const groupIcon = g => (g.kind === 'client' || g.kind === 'company' ? 'building' : alertIcon(g.top));
/** Categorías que se pueden silenciar desde un grupo: las de sus alertas no críticas que no están silenciadas. @param {{ items: Alert[] }} g @param {string[]} muted */
export function groupCats(g, muted) {
  const keys = [...new Set(g.items.filter(a => a.severity !== 'critical').map(a => categoryOf(a.rule)))].filter(k => !muted.includes(k));
  return keys.map(key => ({ key, short: /** @type {Record<string, string>} */ (CAT_SHORT)[key] || key }));
}
/** «+2 del mismo cliente» / «+1 alerta más». @param {{ kind: string, items: unknown[] }} g */
export function moreText(g) {
  const n = g.items.length - 1;
  return '+' + n + (g.kind === 'client' || g.kind === 'company' ? ' del mismo cliente' : n === 1 ? ' alerta más' : ' alertas más');
}
/** Detalle de una alerta en segmentos (el « · » lo pone el CSS); los cortos no se parten por dentro. @param {string} text */
export const segs = text => String(text || '').split(' · ').map(t => (t.length <= 32 ? t.replace(/ /g, '\u00a0') : t));

/**
 * Completa el índice de clientes de las alertas (hasta tres vueltas: tarea → proyecto, propuesta → oportunidad y los nombres).
 * `fetchRefs(need)` es api().refs(need, tid). Modifica `idx`.
 * @param {Alert[]} all @param {any} idx @param {(need: any) => Promise<Record<string, any[]>>} fetchRefs
 */
export async function fillRefs(all, idx, fetchRefs) {
  for (let round = 0; round < 3; round++) {
    const need = missingRefs(all, idx);
    if (!Object.values(need).some(x => x.size)) break;
    const rows = await fetchRefs(need);
    for (const [k, ids] of Object.entries(need)) for (const id of ids) idx[k].set(id, (rows[k] || []).find(/** @param {any} r */ r => r.id === id) || {});
  }
  return idx;
}
