// agency: reglas, textos y datos que comparten la pantalla (apps/app/features/agency/) y la demo. Sin red.
import * as A from '../../../core/src/agency.js';
import { contactErrors } from '../../../core/src/brand.js';
import { normalizeProfile } from '../../../core/src/onboarding.js';
import { ONBOARDING_TEMPLATE } from '../demo/seed.js';

export const MANAGE = 'agencia:manage';

export const ALWAYS_ON = ['home', 'team', 'agency'];   // los mismos que apps/app/js/shell.js: nunca se apagan

export const TAX = ['RI', 'MONO', 'EXENTO'];

export const SOURCES = ['BNA', 'MEP', 'manual'];

export const ALERT_RULES = [
  { key: 'burn_warn_pct', label: 'Aviso de consumo de horas', unit: '%', min: 1, max: 200, hint: 'Un proyecto mensual o puntual avisa cuando usó este porcentaje de sus horas del mes (o va más rápido que el mes).' },
  { key: 'burn_crit_pct', label: 'Consumo crítico', unit: '%', min: 1, max: 300, hint: 'Alerta crítica: se pasó de las horas. Tiene que ser mayor que el aviso.' },
  { key: 'invoice_overdue_grace_days', label: 'Gracia para facturas vencidas', unit: 'días', min: 0, max: 90, hint: 'Días después del vencimiento antes de avisar que una factura está vencida.' },
  { key: 'timesheet_missing_days', label: 'Horas sin cargar', unit: 'días hábiles', min: 1, max: 10, hint: 'Avisa a cada persona si en estos últimos días hábiles cargó menos de la mitad de su capacidad.' },
  { key: 'contract_notice_days', label: 'Fin de contrato', unit: 'días antes', min: 1, max: 180, hint: 'Cuánto antes de que termine un proyecto mensual avisar para renovarlo.' },
  { key: 'adjust_notice_days', label: 'Ajuste de fee', unit: 'días antes', min: 1, max: 90, hint: 'Cuánto antes de la próxima fecha de ajuste (IPC, dólar…) avisar.' },
];

// ---------------------------------------------------------------- reglas (puras: las usan la vista y la demo)
/** Errores de los umbrales de alertas, por clave: { burn_warn_pct: '…' }. El orden de entrada es el de la pantalla. */
export function alertErrors(c) {
  const e = {};
  for (const r of ALERT_RULES) {
    const v = c?.[r.key];
    if (!Number.isInteger(v) || v < r.min || v > r.max) e[r.key] = `«${r.label}» va de ${r.min} a ${r.max} ${r.unit}, en números enteros.`;
  }
  if (!Object.keys(e).length && c.burn_warn_pct >= c.burn_crit_pct) e.burn_warn_pct = 'El aviso de consumo tiene que ser menor que el consumo crítico.';
  return e;
}

/**
 * Todos los errores de los datos de la agencia y la configuración, por campo: { name, logo_url, cuit, tax_condition, currency, report_currency, locale, timezone,
 * weekly_hours_default, alert_<clave>, onboarding, modules, gross_income, activity_start }. `prevCuit`: el CUIT ya guardado no se vuelve a exigir (datos viejos
 * no bloquean guardar otra cosa). `today` (AAAA-MM-DD): el inicio de actividades no puede ser posterior; sin `today` no se compara.
 * @param {any} t @param {any} s @param {{ prevCuit?: string | null, today?: string | null }} [opts] @returns {Record<string, string>}
 */
export function settingsErrors(t, s, { prevCuit = null, today = null } = {}) {
  const /** @type {Record<string, string>} */ e = {}, name = String(t.name || '').trim();
  if (name.length < 2 || name.length > 120) e.name = 'El nombre de la agencia va de 2 a 120 caracteres.';
  if (t.logo_url && !/^https:\/\/\S+$/.test(t.logo_url)) e.logo_url = 'La dirección del logo tiene que empezar con https://';
  if (s.cuit && s.cuit !== prevCuit && !A.validCuit(s.cuit)) e.cuit = 'El CUIT no es válido: revisá los 11 números (el último es el dígito verificador).';
  if (s.tax_condition && !TAX.includes(s.tax_condition)) e.tax_condition = 'Elegí la condición frente al IVA.';
  Object.assign(e, issuerDataErrors(s, today));
  if (!/^[A-Z]{3}$/.test(s.currency || '')) e.currency = 'Elegí la moneda base.';
  if (!/^[A-Z]{3}$/.test(s.report_currency || '')) e.report_currency = 'Elegí la moneda de reporte.';
  if (!s.locale) e.locale = 'Elegí el idioma y formato.';
  if (!s.timezone) e.timezone = 'Elegí la zona horaria.';
  if (!Number.isInteger(s.weekly_hours_default) || s.weekly_hours_default < 1 || s.weekly_hours_default > 80) e.weekly_hours_default = 'Las horas semanales por defecto van de 1 a 80.';
  for (const [k, v] of Object.entries(alertErrors(s.alert_config))) e['alert_' + k] = v;
  if (s.onboarding_template) {
    if (!s.onboarding_template.length) e.onboarding = 'La plantilla de onboarding necesita al menos un paso (o volvé a la de fábrica).';
    else if (s.onboarding_template.length > 40) e.onboarding = 'La plantilla de onboarding admite hasta 40 pasos.';
    else if (s.onboarding_template.some(x => !String(x).trim() || String(x).length > 120)) e.onboarding = 'Cada paso del onboarding necesita un texto de 1 a 120 caracteres.';
  }
  Object.assign(e, contactErrors(s));
  if (s.enabled_modules && ALWAYS_ON.some(id => !s.enabled_modules.includes(id))) e.modules = 'Inicio, Equipo y Configuración no se pueden apagar.';
  if ('timesheet_lock_days' in s && s.timesheet_lock_days != null && !(Number.isInteger(s.timesheet_lock_days) && s.timesheet_lock_days >= 0 && s.timesheet_lock_days <= 60))
    e.timesheet_lock_days = 'El cierre automático va de 0 a 60 días, en números enteros (o vacío para no cerrar las semanas).';
  return e;
}

/**
 * Errores de Ingresos Brutos e inicio de actividades, por campo: { gross_income, activity_start }. Los dos son opcionales. Las mismas reglas valen
 * para la agencia y para una entidad facturadora (Facturación repite esta regla en `entityErrors`: los módulos no se importan entre sí).
 */
export function issuerDataErrors(s, today = null) {
  const e = {}, gi = String(s?.gross_income ?? '').trim(), d = s?.activity_start;
  if (gi.length > 40) e.gross_income = 'Ingresos Brutos admite hasta 40 caracteres: poné el número o «Exento».';
  if (d != null && d !== '') {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || Number.isNaN(Date.parse(d + 'T00:00:00Z')) || d < '1900-01-01') e.activity_start = 'La fecha de inicio de actividades no es válida.';
    else if (today && d > today) e.activity_start = 'El inicio de actividades no puede ser una fecha futura.';
  }
  return e;
}

export function fxProblem(r, base, today) {
  if (!/^[A-Z]{3}$/.test(r.currency || '')) return 'Elegí la moneda.';
  if (r.currency === base) return `${base} es la moneda base: vale siempre 1.`;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(r.on_date || '')) return 'Elegí la fecha de la cotización.';
  if (r.on_date > today) return 'La fecha no puede ser futura.';
  if (!(Number(r.rate) > 0)) return 'La cotización tiene que ser un número mayor que 0.';
  if (!SOURCES.includes(r.source)) return 'Elegí la fuente.';
  return '';
}

// ---------------------------------------------------------------- pantalla (Alpine y React)
/** Días desde los que una cotización se considera vieja. */
export const STALE_FX_DAYS = 7;
export const CONTACT_KEYS = ['contact_email', 'contact_whatsapp', 'contact_phone', 'website', 'payment_instructions', 'payment_link', 'document_footer'];
export const LOCALES = [['es-AR', 'Español (Argentina)'], ['es-UY', 'Español (Uruguay)'], ['es-CL', 'Español (Chile)'], ['es-MX', 'Español (México)'], ['es-CO', 'Español (Colombia)'],
  ['es-PE', 'Español (Perú)'], ['es-ES', 'Español (España)'], ['pt-BR', 'Português (Brasil)'], ['en-US', 'English (US)']];
export const TIMEZONES = ['America/Argentina/Buenos_Aires', 'America/Montevideo', 'America/Santiago', 'America/Sao_Paulo', 'America/Asuncion', 'America/La_Paz', 'America/Lima',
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

/** Cotización como se escribe en el formulario («1250,5»). */
export const rateInput = n => (n == null ? '' : String(Number(n)).replace('.', ','));

/**
 * El formulario de Configuración a partir de lo guardado. `toggles`: los módulos que se pueden prender y apagar ({ id, locked });
 * `onbItems(list)`: arma los pasos del onboarding con su clave (cada app pone la suya).
 * @param {any} tenant @param {any} settings @param {{ id: string, locked?: boolean }[]} toggles @param {(list: string[] | null) => any[]} onbItems
 */
export function agencyForm(tenant, settings, toggles, onbItems) {
  const s = settings || {}, profile = normalizeProfile(s.agency_profile);
  return {
    name: tenant?.name || '', logo_url: tenant?.logo_url || '',
    legal_name: s.legal_name || '', cuit: s.cuit ? A.fmtCuit(s.cuit) : '', tax_condition: s.tax_condition || '', address: s.address || '', city: s.city || '',
    gross_income: s.gross_income || '', activity_start: s.activity_start || '',
    currency: s.currency || 'ARS', report_currency: s.report_currency || 'USD', locale: s.locale || 'es-AR', timezone: s.timezone || 'America/Argentina/Buenos_Aires',
    weekly_hours_default: String(s.weekly_hours_default ?? 40),
    ...Object.fromEntries(CONTACT_KEYS.map(k => [k, s[k] || ''])),
    alert: Object.fromEntries(ALERT_RULES.map(r => [r.key, String(s.alert_config?.[r.key] ?? ALERT_DEFAULTS[r.key])])),
    onbCustom: !!s.onboarding_template, onb: onbItems(s.onboarding_template),
    off: s.enabled_modules ? toggles.filter(t => !t.locked && !s.enabled_modules.includes(t.id)).map(t => t.id) : [],
    profile: { services: [...(profile?.services || [])], team: profile?.team_size || '' },
    ts_ask: s.ask_hours_on_done !== false, ts_approval: !!s.timesheet_approval, ts_lock: s.timesheet_lock_days == null ? '' : String(s.timesheet_lock_days),
  };
}

/** ¿La base ya tiene las columnas de horas (migración 20261119000100)? */
export const timesheetColumns = settings => !!settings && 'timesheet_approval' in settings;

/**
 * La fila de tenant_settings que se guarda a partir del formulario.
 * @param {any} f @param {{ id: string }[]} toggles @param {{ tsAvailable?: boolean }} [opts]
 */
export function settingsRowOf(f, toggles, { tsAvailable = false } = {}) {
  const txt = v => (v || '').trim() || null, int = v => (/^\d+$/.test(String(v).trim()) ? Number(v) : NaN);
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
    enabled_modules: f.off.length ? toggles.filter(t => !f.off.includes(t.id)).map(t => t.id) : null,
    agency_profile: normalizeProfile({ services: f.profile.services, team_size: f.profile.team }),
    // horas (migración 20261119000100): solo si la base ya tiene las columnas
    ...(tsAvailable ? { ask_hours_on_done: !!f.ts_ask, timesheet_approval: !!f.ts_approval, timesheet_lock_days: String(f.ts_lock).trim() === '' ? null : int(f.ts_lock) } : {}),
  };
}

/**
 * Lo que se manda al guardar: sin las columnas de contacto, perfil e emisor si no cambiaron (una base sin esa actualización sigue guardando lo demás).
 * @param {Record<string, any>} row @param {any} saved
 */
export function changedSettings(row, saved) {
  const out = { ...row }, sv = saved || {};
  if (CONTACT_KEYS.every(k => (out[k] || null) === (sv[k] || null))) for (const k of CONTACT_KEYS) delete out[k];
  if (JSON.stringify(out.agency_profile) === JSON.stringify(normalizeProfile(sv.agency_profile))) delete out.agency_profile;
  if (ISSUER_KEYS.every(k => (out[k] || null) === (sv[k] || null))) for (const k of ISSUER_KEYS) delete out[k];
  return out;
}

/** Pestaña de cada campo con error. */
export function tabOf(k) {
  if (['name', 'logo_url', 'cuit', 'tax_condition', ...ISSUER_KEYS].includes(k)) return 'agency';
  if (CONTACT_KEYS.includes(k)) return 'contact';
  if (['currency', 'report_currency', 'locale', 'timezone', 'weekly_hours_default'].includes(k)) return 'money';
  if (k === 'onboarding') return 'onboarding';
  if (k === 'modules') return 'modules';
  if (k === 'timesheet_lock_days') return 'hours';
  return 'alerts';
}

/**
 * Errores del diálogo de cotización por campo: { on_date, rate, general }.
 * @param {{ id: string | null, currency: string, on_date: string, rate: string, source: string }} ed @param {{ fx: any[], base: string, today: string }} ctx
 * @returns {Record<string, string>}
 */
export function fxFormErrors(ed, { fx, base, today }) {
  const r = { ...ed, rate: parseRate(ed.rate) }, /** @type {Record<string, string>} */ e = {};
  if (!/^\d{4}-\d{2}-\d{2}$/.test(r.on_date || '')) e.on_date = 'Elegí la fecha de la cotización.';
  else if (r.on_date > today) e.on_date = 'La fecha no puede ser futura.';
  else if (fx.some(x => x.id !== ed.id && x.currency === ed.currency && x.on_date === ed.on_date)) e.on_date = `Ya hay una cotización de ${ed.currency} para ese día: editala desde la lista.`;
  if (!(Number(r.rate) > 0)) e.rate = 'Escribí la cotización como número mayor que 0 (por ejemplo 1.250,50).';
  if (!Object.keys(e).length) { const g = fxProblem(r, base, today); if (g) e.general = g; }
  return e;
}

/** Diferencia en % con la última cotización de esa moneda si es de 20 % o más (para avisar un cero de más o de menos); si no, null. */
export function fxJumpOf(ed, latest) {
  const rate = parseRate(ed?.rate), l = latest[ed?.currency];
  if (!rate || !l || l.id === ed.id || !Number(l.rate)) return null;
  const d = ((rate - Number(l.rate)) / Number(l.rate)) * 100;
  return Math.abs(d) >= 20 ? d : null;
}
