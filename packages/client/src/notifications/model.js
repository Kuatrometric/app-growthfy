// notifications: lo que comparten el panel «Notificaciones» de la persona en Alpine (apps/app/features/notifications) y en React
// (apps/web/src/features/notifications): el formulario, la fila que se guarda, el texto de los horarios y el resultado de «Enviar prueba».
// Reglas de los avisos: packages/core/src/notify.js.
import * as N from '../../../core/src/notify.js';

export const MIGRATION = '20261116000100_notifications.sql';

/**
 * @typedef {{ email: Record<string, boolean>, whatsapp: Record<string, boolean>, whatsapp_number: string, whatsapp_opt_in: boolean,
 *   whatsapp_opt_in_at: string | null, savedNumber: string }} PrefForm
 */

/** El formulario a partir de la fila guardada (o de nada: los valores por defecto). @param {any} pref @returns {PrefForm} */
export function prefForm(pref) {
  const p = N.prefWithDefaults(pref);
  return {
    email: Object.fromEntries(N.KIND_KEYS.map(k => [k, p.email_kinds.includes(k)])),
    whatsapp: Object.fromEntries(N.KIND_KEYS.map(k => [k, p.whatsapp_kinds.includes(k)])),
    whatsapp_number: p.whatsapp_number, whatsapp_opt_in: p.whatsapp_opt_in, whatsapp_opt_in_at: p.whatsapp_opt_in_at, savedNumber: p.whatsapp_number,
  };
}
/** Clave para saber si hay cambios (sin la fecha del consentimiento ni el número guardado). @param {PrefForm | null} f */
export function prefKey(f) {
  if (!f) return '';
  const { whatsapp_opt_in_at, savedNumber, ...rest } = f;
  return JSON.stringify(rest);
}
/** La fila que validan prefErrors y la base (el número todavía sin normalizar). @param {PrefForm} f */
export function prefRow(f) {
  return { email_kinds: N.KIND_KEYS.filter(k => f.email[k]), whatsapp_kinds: N.KIND_KEYS.filter(k => f.whatsapp[k]),
    whatsapp_number: f.whatsapp_number.trim(), whatsapp_opt_in: !!f.whatsapp_opt_in };
}
/** Lo que se guarda: el número en E.164 o null. @param {PrefForm} f */
export function prefToSave(f) {
  const row = prefRow(f);
  return { ...row, whatsapp_number: N.normalizeWhatsapp(row.whatsapp_number) || null };
}
/** Errores por campo. @param {PrefForm | null} f @returns {Record<string, string>} */
export const prefFormErrors = f => (f ? N.prefErrors(prefRow(f)) : {});
/** Al cambiar el número el consentimiento se vuelve a dar (es para ese número). @param {PrefForm} f @param {string} number @returns {PrefForm} */
export function withNumber(f, number) {
  const next = { ...f, whatsapp_number: number };
  if (N.normalizeWhatsapp(number) !== f.savedNumber) next.whatsapp_opt_in = false;
  return next;
}
/** ¿Los avisos pueden salir por WhatsApp? @param {any} settings @param {PrefForm | null} f */
export const waReady = (settings, f) => !!settings?.whatsapp_enabled && !!f?.whatsapp_opt_in && !!N.normalizeWhatsapp(f?.whatsapp_number);

/** «Recordatorio de horas: viernes 16:00 y lunes 9:00 (el próximo, mañana a las 9:00) · Resumen semanal: lunes 8:30». @param {any} settings @param {string} [timezone] @param {number} [now] */
export function scheduleText(settings, timezone, now = Date.now()) {
  const s = N.settingsWithDefaults(settings), parts = [];
  if (s.reminders_enabled && s.reminder_slots.length) {
    const next = N.slotText(N.nextSlot(s.reminder_slots, N.localParts(now, timezone || undefined)));
    parts.push('Recordatorio de horas: ' + N.slotsText(s.reminder_slots) + (next ? ` (el próximo, ${next})` : ''));
  }
  if (s.digest_enabled) parts.push('Resumen semanal: ' + N.slotsText([{ dow: s.digest_dow, time: s.digest_time }]));
  return parts.join(' · ');
}
/** Tono del estado de un envío (clases pace-*). @param {{ status: string }} o */
export const statusTone = o => (o.status === 'sent' ? 'ok' : o.status === 'failed' ? 'over' : o.status === 'skipped' ? 'warn' : '');

/**
 * El aviso después de «Enviar prueba»: [categoría, título, descripción].
 * @param {any} r @param {boolean} wa @returns {['success' | 'info' | 'error', string, string]}
 */
export function testToast(r, wa) {
  if (r?.demo) return ['info', 'En la demo no se envían mensajes', 'La prueba quedó en «Últimos envíos», pero no sale ningún email ni WhatsApp.'];
  if (r?.sent && !r.failed && !r.skipped) return ['success', 'Prueba enviada', 'Revisá tu email' + (wa ? ' y tu WhatsApp.' : '.')];
  const why = (r?.results || []).find(/** @param {any} x */ x => x.error)?.error;
  return r?.sent ? ['info', 'La prueba salió por un solo canal', why || 'Mirá «Últimos envíos».'] : ['error', 'La prueba no salió', why || 'Mirá «Últimos envíos».'];
}
