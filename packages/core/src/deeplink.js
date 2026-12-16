// Links directos a una entidad: «#/<pantalla>/<uuid>» (los arman los avisos de Growthfy Watch, docs/WEBHOOKS.md). Sin DOM: probado con Node.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** { path, id } si el hash es «#/<pantalla>/<uuid>» (con o sin «?…» al final); si no, null. */
export function deepLink(hash) {
  const [path, id, extra] = String(hash || '').replace(/^#\/?/, '').split('?')[0].split('/');
  return path && id && extra === undefined && UUID.test(id) ? { path, id: id.toLowerCase() } : null;
}

/**
 * { path, id } si el hash es «#/<pantalla>?open=<id>»: así la app de React (que tiene ids de la demo que no son UUID) abre una entidad de una
 * pantalla que todavía vive en Alpine (la campana, Inicio). Solo letras, números, «-» y «_»; si no, null.
 * @param {string} hash
 */
export function openParam(hash) {
  const [route, q = ''] = String(hash || '').replace(/^#\/?/, '').split('?');
  const id = new URLSearchParams(q).get('open') || '';
  return route && !route.includes('/') && /^[\w-]{1,64}$/.test(id) ? { path: route, id } : null;
}

/** Acciones que React puede pedirle a una pantalla de Alpine por la dirección (#/<pantalla>?do=<método>&…): solo estas. */
export const ACTIONS = { clients: ['openCreate'], projects: ['openCreate'], invoices: ['openCreate'], time: ['openLog', 'startTimer', 'openTeam'] };

/**
 * { path, method, args } si el hash es «#/<pantalla>?do=<método>» y el método está en ACTIONS para `screenId`; si no, null.
 * El resto de los parámetros llega como un objeto (#/proyectos?do=openCreate&client_id=c1 → openCreate({ client_id: 'c1' })).
 * @param {string} hash @param {string} screenId
 */
export function actionParam(hash, screenId) {
  const [route, q = ''] = String(hash || '').replace(/^#\/?/, '').split('?');
  const params = new URLSearchParams(q), method = params.get('do') || '';
  if (!route || route.includes('/') || !(/** @type {Record<string, string[]>} */ (ACTIONS)[screenId] || []).includes(method)) return null;
  params.delete('do');
  /** @type {Record<string, string>} */ const args = {};
  for (const [k, v] of params) if (/^[\w-]{1,40}$/.test(k) && v.length <= 200) args[k] = v;
  return { path: route, method, args };
}
