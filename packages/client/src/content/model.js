// content: reglas, textos y datos que comparten la pantalla (apps/app/features/content/) y la demo. Sin red.
import { LABELS, cfg, dayNum } from '../../../ui/src/core.js';

export const VIEW = 'contenidos:view', MANAGE = 'contenidos:manage';

export const NO_EDIT = 'No tenés permiso para editar este contenido.';

export const DONE = ['approved', 'scheduled', 'published'];

/** Transiciones válidas de estado (las mismas que valida set_content_status). */
export const TRANSITIONS = {
  idea: ['in_progress'],
  in_progress: ['idea', 'internal_review'],
  internal_review: ['in_progress', 'client_review'],
  client_review: ['approved', 'changes_requested', 'internal_review'],
  changes_requested: ['in_progress', 'internal_review', 'client_review'],
  approved: ['scheduled', 'published', 'in_progress', 'client_review'],
  scheduled: ['published', 'approved'],
  published: [],
};

/** Estados a los que puede mover su pieza la persona asignada sin contenidos:manage. */
export const ASSIGNEE_TARGETS = ['in_progress', 'internal_review'];

// ---- funciones puras
export const isHttps = v => { if (!v) return true; try { const u = new URL(String(v).trim()); return u.protocol === 'https:' && !!u.hostname; } catch (_) { return false; } };

export const canTransition = (from, to) => !!TRANSITIONS[from]?.includes(to);

/** '' si la persona puede pasar la pieza a `to`; si no, el motivo (mismo texto que la base). */
export function statusError(item, to, { canManage = false, meId = null } = {}) {
  if (!LABELS.contentStatus[to]) return 'Estado de contenido inválido.';
  if (!canManage && !(item?.assigned_to && item.assigned_to === meId && ASSIGNEE_TARGETS.includes(to))) return NO_EDIT;
  if (!canTransition(item?.status, to)) return `No se puede pasar de «${LABELS.contentStatus[item?.status] || item?.status}» a «${LABELS.contentStatus[to]}».`;
  return '';
}

/** ¿Pide acción de la persona asignada? Cambios pedidos, o se publica en ≤ 2 días y no está aprobada. */
export const needsAction = (ci, today) => ci.status === 'changes_requested'
  || (!!ci.publish_on && !DONE.includes(ci.status) && dayNum(ci.publish_on) - dayNum(today) <= 2);

/** ¿Editar estos campos de una pieza aprobada la vuelve a revisión interna? (trigger de la base) */
export const clearsApproval = (prev, patch) => prev?.status === 'approved'
  && (('copy' in patch && (patch.copy || null) !== (prev.copy || null))
    || ('asset_url' in patch && (patch.asset_url || null) !== (prev.asset_url || null))
    || ('asset_urls' in patch && JSON.stringify(patch.asset_urls || []) !== JSON.stringify(prev.asset_urls || [])));

/** Valida una pieza completa. Devuelve el primer error o ''. */
export function itemErrors(ci) {
  const title = String(ci.title || '').trim(), e = {};
  if (!ci.client_id) e.client_id = 'Elegí el cliente.';
  if (!title || title.length > 200) e.title = 'Escribí un título (hasta 200 caracteres).';
  if (!LABELS.contentChannel[ci.channel]) e.channel = 'Elegí el canal.';
  if (!LABELS.contentFormat[ci.format]) e.format = 'Elegí el formato.';
  if (ci.publish_on && !/^\d{4}-\d{2}-\d{2}$/.test(ci.publish_on)) e.publish_on = 'La fecha de publicación no es válida.';
  if (ci.publish_time && !/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(ci.publish_time)) e.publish_time = 'La hora tiene que tener la forma 18:30.';
  else if (ci.publish_time && !ci.publish_on) e.publish_on = 'Elegí la fecha antes de la hora.';
  if (ci.copy && ci.copy.length > 10000) e.copy = 'El texto es demasiado largo (máximo 10.000 caracteres).';
  if (!isHttps(ci.asset_url)) e.asset_url = 'El link del material tiene que empezar con https:// (Drive, Canva, Figma…).';
  if (Array.isArray(ci.asset_urls) && ci.asset_urls.some(u => !u || !isHttps(u))) e.asset_url = 'Todos los links de láminas tienen que empezar con https://.';
  if (!isHttps(ci.published_url)) e.published_url = 'El link de la publicación tiene que empezar con https://.';
  return e;
}

export const WRITABLE = ['client_id', 'project_id', 'title', 'channel', 'format', 'publish_on', 'publish_time', 'copy', 'asset_url', 'asset_urls', 'assigned_to', 'task_id', 'published_url'];

export const EMPTY = { id: null, client_id: '', project_id: '', title: '', channel: 'instagram', format: 'post', publish_on: '', publish_time: '', status: 'idea',
  copy: '', asset_url: '', asset_urls: [], assigned_to: '', task_id: '', published_url: '' };

const fmtCache = new Map();

export const fmt = (opts, d) => {
  const k = JSON.stringify(opts);
  if (!fmtCache.has(k)) { try { fmtCache.set(k, new Intl.DateTimeFormat(cfg.LOCALE || 'es-AR', { ...opts, timeZone: 'UTC' })); } catch (_) { fmtCache.set(k, new Intl.DateTimeFormat('es-AR', { ...opts, timeZone: 'UTC' })); } }
  return fmtCache.get(k).format(new Date(dayNum(d) * 864e5)).replace(/\./g, '').replace(/ de /g, ' ');
};
