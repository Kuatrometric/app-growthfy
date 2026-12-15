// Núcleo compartido de Growthfy (app, portal y backoffice): configuración, cliente de Supabase y utilidades. El registro de pantallas (modules, register) es de la app: apps/app/js/core.js.
// Toda la lógica de negocio vive en Supabase (RLS, triggers y funciones). Acá solo se lee,
// se envía y se muestran los mensajes de error de la base. En la demo (?demo) no hay base: cada pantalla usa la demo de su dominio en packages/client/src/<id>/demo.js.
import { PERM } from '../../core/src/rbac.js';
import { fmtDuration, dayNum, addDays, toCents } from '../../core/src/agency.js';
import { MISSING_CODES, isMissing, check, functionError, isDenied } from '../../core/src/errors.js';
import { LABELS } from '../../core/src/labels.js';
import { pick, pickCols } from '../../core/src/objects.js';
import { createFormat, todayIn, dayIn, CURRENCIES } from '../../core/src/format.js';
import { configureClient } from '../../client/src/runtime.js';
export { PERM };

export const cfg = window.APP_CONFIG || {};
export const demo = new URLSearchParams(location.search).has('demo');
// Enlace del correo de invitación o de recuperación de contraseña: Supabase lo trae en el #fragmento y supabase-js lo borra al crear el cliente, así que se lee antes.
const authHash = new URLSearchParams(location.hash.replace(/^#\/?/, '').replace(/^.*?(?=(access_token|error|type)=)/, ''));
export const authLink = { type: ['invite', 'recovery'].includes(authHash.get('type')) ? authHash.get('type') : '', error: authHash.get('error_description') || '' };

// ---- cliente de Supabase (en la demo no se crea: packages/client/src/<id>/demo.js usa la base en memoria)
export const db = demo || !cfg.SUPABASE_URL || !cfg.SUPABASE_ANON_KEY
  ? null : window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY);
export const configured = demo || !!db;

// packages/client no lee window: acá la app de Alpine (y el backoffice) le pasan la sesión, la base y cómo avisar cambios.
configureClient({
  db, demo, cfg,
  origin: location.origin,
  appUrl: location.origin + location.pathname,
  supabase: window.supabase ?? null,
  session: () => window.Alpine.store('app'),
  onChange: detail => window.dispatchEvent(new CustomEvent('gf:data-changed', { detail })),
});

export { MISSING_CODES, isMissing, check, functionError, pick, pickCols };   // «falta la migración» (packages/core/src/errors.js)

// ---- utilidades
/** El store del shell (sesión, agencia, permisos, navegación): `app().has('clientes:view')`, `app().go('tareas')`. */
export const app = () => window.Alpine.store('app');
/** Id de la agencia con sesión (todas las consultas filtran por tenant_id). */
export const tid = () => app().tenant.id;
export { isDenied, CURRENCIES };   // viven en packages/core (errors.js y format.js)
/** Descarga `content` como archivo `name` (CSV, CSR…). La URL se libera después: si se libera en el acto, algunos navegadores cortan la descarga. */
export function downloadFile(name, content, type = 'text/csv;charset=utf-8') {
  const url = URL.createObjectURL(content instanceof Blob ? content : new Blob([content], { type }));
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
}
/** Pestañas con teclado (patrón ARIA de tablist): ← y → pasan a la anterior o la siguiente (dando la vuelta), Inicio y Fin a la primera y la última. Devuelve el id o null. */
export function tabFromKey(key, ids, current) {
  const i = ids.indexOf(current), n = ids.length;
  const j = key === 'ArrowRight' ? (i + 1) % n : key === 'ArrowLeft' ? (i - 1 + n) % n : key === 'Home' ? 0 : key === 'End' ? n - 1 : -1;
  return j >= 0 && n ? ids[j] : null;
}
/** Los atajos de una sola tecla («/», «c»…) no se aplican con Cmd/Ctrl/Alt, con un diálogo abierto ni mientras se escribe en un campo. */
export const shortcutBlocked = e => e.metaKey || e.ctrlKey || e.altKey || !!document.querySelector('dialog[open]') || !!e.target?.closest?.('input, textarea, select, [contenteditable]');
/** Avisa a las otras pantallas que cambiaron filas de `table` (evento `gf:data-changed`). `source` = id del módulo que escribió: su propio listener lo ignora. */
export const emitChange = (table, source, extra = {}) => window.dispatchEvent(new CustomEvent('gf:data-changed', { detail: { table, source, ...extra } }));
export const store = {
  get(k, d) { try { return localStorage.getItem(k) ?? d; } catch (_) { return d; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch (_) {} },
};
export { dayNum, addDays, toCents };   // las fechas y centavos viven en packages/core/src/agency.js; se reexportan porque casi todos los módulos ya importan core.js
export { todayIn, dayIn };   // viven en packages/core/src/format.js

export { LABELS };   // los textos de los valores de la base viven en packages/core/src/labels.js
/** Texto del ritmo de consumo de horas (un solo vocabulario en toda la app). */
export const PACE_TEXT = { ok: 'Va bien', warn: 'Consume rápido', over: 'Se pasó' };
/** Semáforo de utilización (horas cargadas ÷ capacidad): una sola definición para Equipo e Inicio. */
export const UTIL_BANDS = { low: 60, high: 100 };
/** Utilización en palabras, por clase de `utilPace` (el color de la barra nunca va solo). */
export const UTIL_TEXT = { 'pace-ok': 'En rango', 'pace-warn': 'Baja', 'pace-over': 'Sobrecarga' };
export const UTIL_LEGEND = 'En rango (verde): de 60 % a 100 % de la capacidad · Baja (naranja): menos de 60 % · Sobrecarga (rojo): más de 100 %.';

let fmt = createFormat(), rtf, locale = 'es-AR';
/** (Re)crea los formateadores con el idioma, la moneda y la zona horaria vigentes: se llama al arrancar y cuando la agencia tiene su propia configuración. */
export function applyLocale() {
  fmt = createFormat({ locale: cfg.LOCALE || 'es-AR', currency: cfg.CURRENCY || 'ARS', timezone: cfg.TIMEZONE });   // un valor inválido vuelve a es-AR y ARS
  locale = fmt.locale;
  rtf = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' });
}
applyLocale();

/** Funciones de vista que se mezclan en cualquier componente de Alpine. */
export const helpers = {
  initials(name = '') { return (name || '?').split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase(); },
  // Proporción áurea sobre el rango de 140°: ids parecidos (p1, p2…) caen en tonos bien distintos. Solo 180–319° (verdeazulados, azules y violetas):
  // los monogramas y avatares no usan el rojo, el ámbar ni el verde de los estados (STYLE-GUIDE §3)
  hue(id) { let h = 0; for (const c of String(id || '')) h = (h * 31 + c.charCodeAt(0)) % 3600; return 180 + Math.floor((h * 0.618034) % 1 * 140); },
  /** «30 oct» para fechas del año en curso y «30 oct 2024» para las demás. Los formateadores viven en packages/core/src/format.js. */
  fmtShort(d, withYear = false) { return fmt.fmtShort(d, withYear); },
  fmtLong(d) { return fmt.fmtLong(d); },
  fmtMoney(n) { return fmt.fmtMoney(n); },
  /** Importe en una moneda; sin moneda, la base de la agencia. */
  fmtMoneyIn(n, currency) { return fmt.fmtMoneyIn(n, currency); },
  /** Centavos → «US$ 1.234,56». En la base todo el dinero son centavos enteros (docs/DATA-MODEL.md). */
  fmtCents(cents, currency) { return fmt.fmtCents(cents, currency); },
  /** Centavos sin decimales («US$ 1.235»): para KPIs y tablas resumen. */
  fmtCentsShort(cents, currency) { return fmt.fmtCentsShort(cents, currency); },
  /** Minutos → «12:30» (horas:minutos). */
  fmtHours(min) { return fmtDuration(min); },
  /** Minutos → «12,5 h». */
  hoursText(min, max = 1) { return this.num((Number(min) || 0) / 60, max) + '\u00a0h'; },
  /** Clase de ritmo (`pace-ok` / `pace-warn` / `pace-over`) de una utilización en %. */
  utilPace(pct) { return pct > UTIL_BANDS.high ? 'pace-over' : pct >= UTIL_BANDS.low ? 'pace-ok' : 'pace-warn'; },
  UTIL_LEGEND,
  UTIL_TEXT,
  /** Ícono de cada estado (`.state`): forma además del color. */
  STATE_ICON: { ok: 'check', 'pace-ok': 'check', warn: 'alert', 'pace-warn': 'trending-down', over: 'alert', 'pace-over': 'alert', info: 'info' },
  /** Texto de un valor de la base: `lbl('clientStatus', 'active')` → «Activo». */
  lbl(group, value) { return LABELS[group]?.[value] ?? value ?? ''; },
  LABELS,
  /** Número con el separador decimal y de miles del idioma de la agencia (`num(39.4)` → «39,4»). */
  num(n, max = 1) { return fmt.num(n, max); },
  /** Porcentaje legible: `pctText(39.4)` → «39,4 %». */
  pctText(n, max = 1) { const v = this.num(n, max); return v === '' ? '' : v + '\u00a0%'; },
  /** Cifra de KPI en tres partes (`figParts('US$ 3.606/mes')` → ['US$ ', '3.606', '/mes']): packages/core/src/format.js. */
  figParts(text) { return fmt.figParts(text); },
  /** `plural(1, 'abierta', 'abiertas')` → «1 abierta»; `plural(2, 'abierta', 'abiertas')` → «2 abiertas». */
  plural(n, one, other) { return fmt.plural(n, one, other); },
  dayIn(ts) { return dayIn(ts, cfg.TIMEZONE); },
  /** Instante → «14:05» (24 h, zona horaria de la agencia). */
  time(ts) {
    if (!ts) return '';
    try { return new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: cfg.TIMEZONE || 'America/Argentina/Buenos_Aires' }).format(new Date(ts)); }
    catch (_) { return new Intl.DateTimeFormat('es-AR', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(ts)); }
  },
  /** Instante → «8 nov · 14:05» (fecha y hora en la zona horaria de la agencia). */
  when(ts) { return ts ? this.fmtShort(this.dayIn(ts)) + ' · ' + this.time(ts) : ''; },
  pct(a, b) { return b ? Math.round((a / b) * 100) : 0; },
  relTime(ts) {
    if (!ts) return '';
    const s = (new Date(ts) - Date.now()) / 1000, a = Math.abs(s);
    const [v, u] = a < 60 ? [s, 'second'] : a < 3600 ? [s / 60, 'minute'] : a < 86400 ? [s / 3600, 'hour'] : a < 2592000 ? [s / 86400, 'day'] : [s / 2592000, 'month'];
    return rtf.format(Math.round(v), u);
  },
  msg(e) { return e?.message || String(e); },
  /** Si el error es una función o tabla de la base que no existe, devuelve un texto para el usuario y deja el nombre de la migración en la consola; si no, null. */
  missingFeature(e, migration) {
    if (!isMissing(e)) return null;
    console.warn('Falta aplicar la migración ' + migration + ' en Supabase.');
    return 'Esta función todavía no está habilitada en el servidor. Avisá a quien administra el sistema.';
  },
};

/** Módulo montado (su componente de Alpine), para llamarlo desde otro: `instanceOf('clients')?.open(id)`. */
// ---- formularios: cambios sin guardar y errores en el campo (docs/MODULES.md → «Formularios»)
/**
 * Protege un <dialog> con cambios sin guardar. `isDirty()` dice si hay algo para perder. Esc y el clic en el fondo piden confirmación;
 * para cerrar desde un botón usá `await closeGuarded(dialog)`. El shell también lo consulta antes de cambiar de pantalla (`app.go`).
 */
export function guardDialog(dialog, isDirty) {
  if (!dialog) return;
  dialog._gfDirty = isDirty;
  if (dialog._gfGuarded) return;
  dialog._gfGuarded = true;
  // En fase de captura y frenando al resto: Basecoat también escucha `cancel` y cerraría el panel (con animación) antes de que se pueda preguntar.
  dialog.addEventListener('cancel', e => { if (dialog._gfDirty?.()) { e.preventDefault(); e.stopImmediatePropagation(); closeGuarded(dialog); } }, true);
}
/**
 * Pantallas con formulario propio (no son un <dialog>, p. ej. Configuración): registran acá si tienen cambios sin guardar.
 * `app().go()` lo consulta antes de salir de esa pantalla. Uso: `registerPageGuard('agency', () => this.dirty)`.
 */
export const pageGuards = new Map();
export const registerPageGuard = (moduleId, isDirty) => pageGuards.set(moduleId, isDirty);

/** Cierra el diálogo; si tiene cambios sin guardar, pregunta antes. Devuelve true si se cerró. */
export async function closeGuarded(dialog, opts) {
  if (!dialog?.open) return true;
  if (dialog._gfDirty?.() && !(await app().confirmDiscard(opts))) return false;
  dialog._gfDirty = null; dialog.close(); return true;
}
/**
 * Lleva la vista al primer campo con error dentro de `root` (un campo con `data-invalid="true"` o `aria-invalid="true"`) y le da el foco.
 * Llamalo después de marcar los errores (esperá al siguiente tick de Alpine: `this.$nextTick(() => focusFirstError(this.$el))`).
 */
export function focusFirstError(root = document) {
  const bad = root.querySelector('[data-invalid="true"], [aria-invalid="true"]');
  if (!bad) return false;
  bad.scrollIntoView({ block: 'center', behavior: 'smooth' });
  (bad.matches('input, select, textarea, button') ? bad : bad.querySelector('input, select, textarea, button'))?.focus({ preventScroll: true });
  return true;
}

export const instanceOf = id => { const el = document.querySelector(`[data-controller="${id}"]`); return el && window.Alpine?.$data(el); };
