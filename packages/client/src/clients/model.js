// clients: reglas, textos y datos que comparten la pantalla (apps/app/features/clients/) y la demo. Sin red.
import * as A from '../../../core/src/agency.js';
import { LABELS } from '../../../ui/src/core.js';
import { countList } from '../../../core/src/delete.js';

export const MANAGE = 'clientes:manage', PORTAL = 'clientes:portal';   // clientes:portal: el link del portal (20261223000300); clientes:manage lo incluye

/** Archivar, restaurar y eliminar clientes: solo dueño o dirección (los dos permisos). La base lo valida igual (20261220000100_client_delete). */
export const CLIENT_ADMIN = ['clientes:manage', 'agencia:manage'];

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const PASSWORD_RX = /(contraseñ|password|passwd|\bclave\b|\bpass\s*[:=]|\bpwd\b)/i;

export const TAX = Object.keys(LABELS.taxCondition), STATUSES = Object.keys(LABELS.clientStatus), HEALTH = Object.keys(LABELS.health);

export const PLATFORMS = Object.keys(LABELS.accessPlatform), ACCESS_STATUS = Object.keys(LABELS.accessStatus), KINDS = Object.keys(LABELS.activityKind);

/** La web solo con https (se muestra como enlace). Devuelve la URL normalizada o ''. */
export function safeHttps(u) { try { const x = new URL(String(u || '').trim()); return x.protocol === 'https:' && x.hostname.includes('.') ? x.href : ''; } catch { return ''; } }

/** Todos los errores de una fila normalizada: [{ field, message }] (un máximo de uno por campo). Mismos textos en la demo y en la base. */
export function clientErrors(c) {
  const out = [], err = (field, message) => { if (!out.some(e => e.field === field)) out.push({ field, message }); };
  if (!c.name || c.name.length < 2) err('name', 'Escribí el nombre del cliente (al menos 2 caracteres).');
  else if (c.name.length > 120) err('name', 'El nombre puede tener hasta 120 caracteres.');
  if (c.legal_name && c.legal_name.length > 200) err('legal_name', 'La razón social puede tener hasta 200 caracteres.');
  if (!TAX.includes(c.tax_condition)) err('tax_condition', 'Elegí la condición fiscal.');
  if (c.cuit && !A.validCuit(c.cuit)) err('cuit', 'El CUIT no es válido: revisá los 11 dígitos (el último es el verificador).');
  if (!/^[A-Z]{2}$/.test(c.country || '')) err('country', 'Elegí el país.');
  if (!/^[A-Z]{3}$/.test(c.currency || '')) err('currency', 'Elegí la moneda en que se le factura.');
  if (!STATUSES.includes(c.status)) err('status', 'Elegí el estado del cliente.');
  if (!HEALTH.includes(c.health)) err('health', 'Elegí la salud del cliente.');
  if (c.status === 'churned' && !c.churned_on) err('churned_on', 'Indicá la fecha en que se perdió el cliente.');
  else if (c.churned_on && c.started_on && c.churned_on < c.started_on) err('churned_on', 'La fecha de baja no puede ser anterior a la de inicio.');
  if (c.website && !safeHttps(c.website)) err('website', 'La web tiene que empezar con https:// (por ejemplo https://cliente.com).');
  if (c.address && c.address.length > 300) err('address', 'El domicilio puede tener hasta 300 caracteres.');
  if (c.foreign_tax_id && c.foreign_tax_id.length > 20) err('foreign_tax_id', 'La identificación tributaria puede tener hasta 20 caracteres (así la recibe ARCA).');
  if (c.notes && c.notes.length > 4000) err('notes', 'Las notas pueden tener hasta 4000 caracteres.');
  return out;
}

export function validateContact(ct) {
  const err = (field, message) => ({ field, message });
  if (!ct.name || ct.name.length < 2) return err('name', 'Escribí el nombre del contacto.');
  if (ct.name.length > 120) return err('name', 'El nombre puede tener hasta 120 caracteres.');
  if (ct.email && !EMAIL.test(ct.email)) return err('email', 'Revisá el email: tiene que ser como nombre@empresa.com.');
  if (ct.phone && ct.phone.replace(/\D/g, '').length < 6) return err('phone', 'Revisá el teléfono: tiene muy pocos dígitos.');
  if (ct.notes && ct.notes.length > 1000) return err('notes', 'Las notas pueden tener hasta 1000 caracteres.');
  return null;
}

export function validateAccess(a) {
  const err = (field, message) => ({ field, message });
  if (!PLATFORMS.includes(a.platform)) return err('platform', 'Elegí la plataforma.');
  if (!ACCESS_STATUS.includes(a.status)) return err('status', 'Elegí el estado del acceso.');
  if (a.account_ref && a.account_ref.length > 300) return err('account_ref', 'La cuenta puede tener hasta 300 caracteres.');
  if (a.notes && a.notes.length > 1000) return err('notes', 'Las notas pueden tener hasta 1000 caracteres.');
  for (const f of ['account_ref', 'notes']) if (PASSWORD_RX.test(a[f] || ''))
    return err(f, 'No guardes contraseñas acá: anotá solo la cuenta y guardá la clave en el gestor de contraseñas de la agencia.');
  return null;
}

export function validateItemTitle(t) {
  const s = String(t ?? '').trim();
  return !s ? 'Escribí el ítem del checklist.' : s.length > 200 ? 'El ítem puede tener hasta 200 caracteres.' : '';
}

export function validateActivity(a, now = Date.now()) {
  const body = String(a.body ?? '').trim();
  if (!KINDS.includes(a.kind)) return 'Elegí el tipo de registro.';
  if (!body) return 'Escribí qué pasó (un resumen alcanza).';
  if (body.length > 4000) return 'El registro puede tener hasta 4000 caracteres.';
  const t = Date.parse(a.happened_at);
  if (!Number.isFinite(t)) return 'Revisá la fecha y la hora.';
  if (t > now + 5 * 60e3) return 'La fecha no puede ser futura.';
  return '';
}

// ---------------------------------------------------------------- eliminar un cliente
const DELETE_BLOCKERS = [['invoices', 'factura', 'facturas'], ['time_entries', 'carga de horas', 'cargas de horas'], ['expenses', 'gasto', 'gastos']];

const DELETE_GOES = [['projects', 'proyecto', 'proyectos'], ['tasks', 'tarea', 'tareas'], ['content_items', 'contenido', 'contenidos'], ['contacts', 'contacto', 'contactos'],
  ['accesses', 'acceso registrado', 'accesos registrados'], ['onboarding_items', 'ítem de onboarding', 'ítems de onboarding'], ['activities', 'nota de actividad', 'notas de actividad'],
  ['kpi_snapshots', 'mes de KPIs', 'meses de KPIs'], ['share_links', 'link compartido', 'links compartidos'], ['strategy', 'estrategia', 'estrategias']];

const DELETE_STAYS = [['deals', 'oportunidad', 'oportunidades'], ['proposals', 'propuesta', 'propuestas']];

/** Los conteos en palabras, para la confirmación: { blockers, deletes, unlinks } → listas de «2 facturas», «1 proyecto»… (sin los ceros). */
export const deleteImpactText = imp => ({ blockers: countList(imp?.blockers, DELETE_BLOCKERS), deletes: countList(imp?.deletes, DELETE_GOES), unlinks: countList(imp?.unlinks, DELETE_STAYS) });

export const FEES = 'proyectos:fees';
