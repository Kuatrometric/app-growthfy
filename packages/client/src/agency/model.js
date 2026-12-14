// agency: reglas, textos y datos que comparten la pantalla (apps/app/features/agency/) y la demo. Sin red.
import * as A from '../../../core/src/agency.js';
import { contactErrors } from '../../../core/src/brand.js';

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
 */
export function settingsErrors(t, s, { prevCuit = null, today = null } = {}) {
  const e = {}, name = String(t.name || '').trim();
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
