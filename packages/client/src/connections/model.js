// connections: reglas, textos y datos que comparten la pantalla (apps/app/features/connections/ y apps/web/src/features/connections/) y la demo. Sin red.
import * as C from '../../../connectors/src/connections.js';
import { CONNECTIONS_PERMS } from '../../../core/src/rbac.js';
import { isDenied } from '../../../core/src/errors.js';
import { LABELS } from '../runtime.js';

// Las administra quien tiene conexiones:manage o agencia:manage (20261218000100_no_money): no hace falta configurar la agencia.
export const MANAGE = CONNECTIONS_PERMS;

export const NO_PERM = 'No tenés permiso para administrar las conexiones.';

export const DUP_NAME = 'Ya hay una conexión con ese nombre.';

export const DUP_ACCOUNT = 'Esa cuenta ya está cargada en esta conexión.';

export const MAX_CONN = `Llegaste al máximo de ${C.MAX_CONNECTIONS} conexiones. Quitá una para sumar otra.`;

/** Con quién se inicia sesión para ese proveedor («Google» si no dice otra cosa). */
export const brandOf = providerId => OAUTH_TEXT[providerId]?.brand || 'Google';

export const noAccount = providerId => `Falta conectar la cuenta de ${brandOf(providerId)}.`;

export const norm = s => String(s ?? '').trim().toLowerCase();

/**
 * Lo propio de cada servicio que se conecta iniciando sesión: cómo se llaman sus cuentas (`one`/`many`, `fem` = género), el servicio
 * (`service`), el nombre que la base le pone a la conexión (`prefix` + « · cuenta de Google»), qué datos trae (`data`) y a qué canal de KPIs. `writeScope`: el permiso que da Google no es de solo lectura. `brand`: con quién se inicia sesión («Google» si no lo dice). `expires`: el acceso vence y hay que renovarlo.
 * Los sustantivos son los mismos que usan los mensajes del servidor (SC_DRIVER / GA4_DRIVER).
 */
const OAUTH_TEXT = {
  search_console: { one: 'sitio', many: 'sitios', fem: false, service: 'Search Console', prefix: 'Search Console', data: 'los clics y las impresiones', channel: 'seo' },
  ga4: { one: 'propiedad', many: 'propiedades', fem: true, service: 'Google Analytics 4', prefix: 'Google Analytics', data: 'las sesiones, los eventos clave y los ingresos', channel: 'web' },
  google_ads: { one: 'cuenta', many: 'cuentas', fem: true, service: 'Google Ads', prefix: 'Google Ads', data: 'la inversión, las impresiones, los clics, las conversiones y su valor', channel: 'google', writeScope: true },
  meta_ads: { one: 'cuenta publicitaria', many: 'cuentas publicitarias', fem: true, service: 'Meta Ads', prefix: 'Meta Ads', data: 'la inversión, las impresiones, los clics en el enlace, los leads, las compras y su valor', channel: 'meta', brand: 'Meta', expires: true },
};

const ACCOUNT_TEXT = { one: 'cuenta', many: 'cuentas', fem: true, service: '', prefix: '', data: 'los datos', channel: '' };

const cap = s => s.charAt(0).toUpperCase() + s.slice(1);

/**
 * Textos de un proveedor para la pantalla, con el género resuelto («un sitio» / «una propiedad», «Todos los sitios…» / «Todas las propiedades…»).
 * Un proveedor sin entrada propia (un servidor MCP, uno desconocido) habla de «cuentas».
 */
export function providerText(providerId) {
  const p = C.providerOf(providerId), b = OAUTH_TEXT[providerId] || ACCOUNT_TEXT, { one, many, fem } = b;
  const service = b.service || p?.label || 'el servicio', channel = LABELS.kpiChannel[b.channel] || '';
  const a = (fem ? 'una ' : 'un ') + one, the = (fem ? 'la ' : 'el ') + one, thePlural = (fem ? 'las ' : 'los ') + many, each = 'cada ' + one, eachOne = fem ? 'cada una' : 'cada uno';
  const count = n => (n === 1 ? '1 ' + one : n + ' ' + many), brand = b.brand || 'Google';
  return {
    brand, accountTitle: 'Cuenta de ' + brand, connectWith: 'Conectar con ' + brand, opening: `Abriendo ${brand}…`,
    one, many, fem, a, the, thePlural, each, eachOne, count, service, prefix: b.prefix || p?.label || '', channel,
    title: cap(many), none: 'Sin ' + many,
    /** «1 sitio sin asignar de 3: todavía no trae datos» / «Todas las propiedades están asignadas a un cliente». */
    assignment: (unassigned, total) => (unassigned ? `${count(unassigned)} sin asignar de ${total}: todavía no trae datos`
      : `${fem ? 'Todas' : 'Todos'} ${thePlural} están ${fem ? 'asignadas' : 'asignados'} a un cliente`),
    listHelp: `Son ${thePlural} de ${service} de esa cuenta: se leen ${fem ? 'solas' : 'solos'}. Asigná ${eachOne} a un cliente: solo ${thePlural} ${fem ? 'asignadas' : 'asignados'} traen datos.`,
    listEmpty: `Todavía no hay ${many}. Tocá «Actualizar ${many}» para ${fem ? 'leerlas' : 'leerlos'} de la cuenta de ${brand}.`,
    listOff: `${cap(thePlural)} aparecen acá cuando conectás la cuenta de ${brand}.`,
    connectFirst: `Conectá la cuenta para leer sus ${many}.`, connectToRead: `Conectá la cuenta de ${brand} para traer sus ${many}.`,
    refresh: 'Actualizar ' + many, refreshed: `${cap(many)} ${fem ? 'actualizadas' : 'actualizados'}`, refreshFailed: `No se pudieron leer ${thePlural}`,
    /** Los mismos mensajes que refreshSites y syncConnection con el driver del servicio. */
    checkMessage: n => `Conectó con ${brand}: ${count(n)}.`, noAssigned: `Asigná al menos ${a} a un cliente para traer sus datos.`,
    reconnectHelp: b.expires ? 'Meta solicita acceso a los datos de anuncios y permiso para publicar en Facebook e Instagram. El acceso vence cada 60 días aproximadamente. Si falta un destino o el acceso venció, volvé a conectar con la misma cuenta y autorizá las páginas que usás. Se conservan los clientes asignados.'
      : `${b.writeScope ? 'Google no ofrece un permiso de solo lectura para ' + service + ': Growthfy solo consulta datos y nunca cambia campañas.' : 'El permiso es de solo lectura.'} Volvé a conectar si Google dejó de reconocer el acceso (por ejemplo, si lo quitaste desde tu cuenta de Google): iniciá sesión con la misma cuenta y ${thePlural} y sus clientes quedan como están.`,
    dataHelp: `Guarda ${b.data} de cada mes (los últimos 12 y el mes en curso) en los KPIs del cliente${channel ? ', canal ' + channel : ''}: se ven en Reportes → KPIs y en la ficha del cliente. Nunca pisa un mes que alguien cargó a mano, y se actualiza sola todos los días.`,
    clientOf: name => `Cliente de${fem ? ' la' : 'l'} ${one} ${name}`, removeLabel: name => `Quitar ${the} ${name}`, removeTitle: `Quitar ${the} de la lista`,
    removed: `${cap(one)} ${fem ? 'quitada' : 'quitado'}`,
    /** Lo que se borra al quitar la conexión (va después de «Nombre: »). */
    deleteText: n => `se borran el acceso a la cuenta de ${brand} y sus ${many}${n ? ` (${count(n)}, con el cliente que tenían asignado)` : ''}, y se dejan de traer datos. Los que ya se guardaron en los KPIs de los clientes quedan.`,
    /** Toast al volver de Google con la cuenta conectada, según cuántas cuentas se leyeron y cuántas faltan asignar. */
    connected: (total, unassigned) => (!total ? `Todavía no se leyeron sus ${many}: tocá «Actualizar ${many}» y después asigná ${eachOne} a un cliente.`
      : unassigned ? `Ahora asigná ${each} a un cliente: solo ${thePlural} ${fem ? 'asignadas' : 'asignados'} traen datos.` : `${fem ? 'Todas' : 'Todos'} sus ${many} ya están ${fem ? 'asignadas' : 'asignados'} a un cliente.`),
    connectLabel: 'Conectar ' + (p?.label || 'el servicio'),
  };
}

/** ¿La conexión se autoriza iniciando sesión en el proveedor (sin dirección ni token)? */
export const isOauth = c => C.providerOf(c?.provider)?.auth === 'oauth';

/** Lo que se guarda al mover un interruptor del asistente: solo esos dos campos, y «modificar» nunca queda encendido con la conexión apagada. */
export function assistantPatch(cur, x = {}) {
  const enabled = !!(x.assistant_enabled ?? cur?.assistant_enabled);
  return { assistant_enabled: enabled, assistant_write: enabled && !!(x.assistant_write ?? cur?.assistant_write) };
}

const SEP = '\u00a0· ';
/** Ícono de cada estado de una conexión. */
export const STATUS_ICON = { needs_secret: 'key', untested: 'clock', ok: 'circle-check', error: 'alert' };

/** Por qué el asistente no ofrece una herramienta (toolRow().why → texto). */
export const TOOL_WHY = { name: 'el nombre no es compatible', disabled: 'la conexión no está habilitada', write: 'no se permite modificar datos',
  token: 'falta cargar el token', check: 'la última prueba falló' };
/** Por qué el asistente no ve una conexión aunque esté habilitada (assistantBlock() → texto). */
export const BLOCK_TEXT = { token: 'falta cargar el token', check: 'la última prueba falló' };

// ================================================================ funciones puras (apps/app/features/connections/connections.test.mjs)
/** Host de una dirección («mcp.windsor.ai»); '' si no se puede leer. */
export function hostOf(url) { try { return new URL(String(url ?? '').trim()).host; } catch { return ''; } }
/** Cuentas por conexión: { [connection_id]: { total, unassigned } }. */
export function accountCounts(accounts = []) {
  const m = {};
  for (const a of accounts) { const k = (m[a.connection_id] ||= { total: 0, unassigned: 0 }); k.total++; if (!a.client_id) k.unassigned++; }
  return m;
}
/** «3 herramientas · 3 cuentas · 1 sin asignar» (sin herramientas no las nombra; sin cuentas lo dice). */
export function countsText({ tools = 0, accounts = 0, unassigned = 0 } = {}) {
  const n = (v, one, other) => v + ' ' + (v === 1 ? one : other);
  return [tools ? n(tools, 'herramienta', 'herramientas') : '', accounts ? n(accounts, 'cuenta', 'cuentas') : 'Sin cuentas', unassigned ? unassigned + ' sin asignar' : ''].filter(Boolean).join(SEP);
}
/** Proveedores que hoy se conectan iniciando sesión (para el menú «Conectar», el estado vacío y ⌘K). */
export const oauthProviders = () => C.PROVIDERS.filter(p => p.available && p.auth === 'oauth');
/** «3 sitios · 1 sin asignar» / «2 propiedades»; sin ninguna lo dice. */
export function sitesText({ accounts = 0, unassigned = 0 } = {}, providerId = 'search_console') {
  const t = providerText(providerId);
  return [accounts ? t.count(accounts) : t.none, unassigned ? unassigned + ' sin asignar' : ''].filter(Boolean).join(SEP);
}
/**
 * Resultado de la vuelta de Google leído de la ruta («#/conexiones?google=ok&id=…»): { result: 'ok' | 'cancelada' | 'error', id } o null si la
 * ruta no trae ninguno. Un valor desconocido cuenta como error; el `id` solo acompaña a `ok`.
 */
export function googleReturn(hash) {
  const [path, query = ''] = String(hash ?? '').replace(/^#\/?/, '').split('?');
  if (path.split('/')[0] !== 'conexiones') return null;
  const q = new URLSearchParams(query);
  if (!q.has('google')) return null;
  const result = ['ok', 'cancelada'].includes(q.get('google')) ? q.get('google') : 'error';
  return { result, id: result === 'ok' ? q.get('id') || null : null, ...(q.get('via') === 'meta' ? { via: 'meta' } : {}) };   // `via`: la vuelta fue de Meta, no de Google
}
/** La misma ruta sin el resultado de Google (para que no se repita al refrescar); lo demás de la dirección se conserva. */
export function withoutGoogleReturn(hash) {
  const [path, query = ''] = String(hash ?? '').split('?');
  const q = new URLSearchParams(query); q.delete('google'); q.delete('id'); q.delete('via');
  const rest = q.toString();
  return path + (rest ? '?' + rest : '');
}
/**
 * Última sincronización para mostrar: { ok, label, message, at } con la palabra del resultado («Sincronizó bien» / «Falló»); null si nunca corrió.
 */
export function lastSync(c) {
  if (!c?.last_sync_at) return null;
  const ok = c.last_sync_ok === true;
  return { ok, label: ok ? 'Sincronizó bien' : 'Falló', message: c.last_sync_message || (ok ? 'Se guardaron los datos.' : 'No se pudieron traer los datos.'), at: c.last_sync_at };
}
/**
 * ¿Se puede sincronizar? { can, reason, assigned }: hace falta la cuenta conectada y al menos un sitio (o propiedad) asignado a un cliente sin archivar
 * (las mismas reglas y textos que syncConnection). `clients` es opcional: sin la lista, todo cliente asignado cuenta.
 */
/** @param {any} conn @param {any[]} [accounts] @param {any[] | null} [clients] */
export function syncState(conn, accounts = [], clients = null) {
  const archived = new Set((clients || []).filter(c => c.archived_at).map(c => c.id));
  const assigned = accounts.filter(a => a.connection_id === conn?.id && a.client_id && !archived.has(a.client_id)).length;
  const reason = !conn?.secret_set_at ? noAccount(conn?.provider) : !assigned ? providerText(conn.provider).noAssigned : '';
  return { can: !reason, reason, assigned };
}
/**
 * Vencimiento del acceso para mostrar: { expired, soon, text } o null si la conexión no vence (Google) o no lo dice.
 * `soon`: faltan 7 días o menos (la renovación automática ya debería haber pasado: conviene volver a conectar).
 */
export function accessExpiry(c, now = Date.now()) {
  const at = Date.parse(c?.secret_expires_at || ''); if (!c?.secret_set_at || !Number.isFinite(at)) return null;
  const days = Math.ceil((at - now) / 86400000), brand = brandOf(c.provider);
  if (days <= 0) return { expired: true, soon: false, text: `El acceso de ${brand} venció. Volvé a conectar la cuenta para seguir trayendo datos.` };
  return { expired: false, soon: days <= 7, text: days <= 7 ? `El acceso de ${brand} vence ${days === 1 ? 'mañana' : 'en ' + days + ' días'}. Volvé a conectar la cuenta para no dejar de traer datos.`
    : `El acceso de ${brand} vence en ${days} días; Growthfy intenta renovarlo solo.` };
}
/** ¿La fila trae las columnas del asistente? (false = la base todavía no tiene la migración 20261128000100_assistant_external). */
export const hasAssistant = c => typeof c?.slug === 'string' && !!c.slug && typeof c.assistant_enabled === 'boolean';
/** ¿El error dice que falta una columna? (Postgres 42703, PostgREST PGRST204): la migración del asistente no está aplicada. */
export const isMissingColumn = e => ['42703', 'PGRST204'].includes(e?.code);
/** Por qué el asistente no ve la conexión aunque esté habilitada: 'token' (no tiene) · 'check' (la última prueba falló) · '' (la ve). */
export const assistantBlock = c => (!c?.secret_set_at ? 'token' : c.last_check_ok === false ? 'check' : '');
/**
 * Fila de una herramienta para mostrar: { name, description, readOnly, offered, why, reason, aiName }.
 * `offered`: el asistente la ofrece hoy (a un token de IA con los permisos que hagan falta). Si no, `why` es la clave del motivo y `reason` su texto.
 * `aiName`: el nombre con el que la ve la IA; null si no se ofrece.
 */
export function toolRow(conn, tool) {
  const name = String(tool?.name ?? ''), readOnly = tool?.read_only === true, ai = conn?.slug ? C.externalToolName(conn.slug, name) : null;
  const why = !ai ? 'name' : !conn.assistant_enabled ? 'disabled' : !C.toolOffered(conn, tool) ? 'write' : assistantBlock(conn);
  return { name, description: tool?.description || '', readOnly, offered: !why, why, reason: why ? TOOL_WHY[why] : '', aiName: why ? null : ai };
}
export const toolRows = conn => (Array.isArray(conn?.tools) ? conn.tools : []).map(t => toolRow(conn, t));
/** Renglón del asistente en la lista: «Asistente: sí · 3 herramientas»; '' si la conexión no está habilitada (o la base no tiene la función). */
export function assistantSummary(c) {
  if (!hasAssistant(c) || !c.assistant_enabled) return '';
  const block = assistantBlock(c);
  if (block) return 'Asistente: no la ve (' + BLOCK_TEXT[block] + ')';
  const n = toolRows(c).filter(t => t.offered).length;
  return 'Asistente: sí' + SEP + (n ? n + (n === 1 ? ' herramienta' : ' herramientas') : 'sin herramientas');
}
/**
 * Lo que muestra la lista de una conexión: estado (palabra + tono), proveedor, host, contadores y el renglón del asistente.
 * Una conexión con inicio de sesión (`oauth: true`: Search Console, GA4) muestra la cuenta (`account`), sus sitios o propiedades y la última sincronización
 * (`sync`, con la palabra del resultado adelante si falló) en vez de dirección y herramientas; el asistente no aplica.
 */
export function connectionSummary(c, counts = {}) {
  const status = C.connectionStatus(c), k = counts[c.id] || { total: 0, unassigned: 0 }, tools = Array.isArray(c.tools) ? c.tools.length : 0;
  const base = { status, statusText: C.statusText(c), tone: C.STATUS_TONE[status], provider: C.providerOf(c.provider)?.label || c.provider, accounts: k.total, unassigned: k.unassigned };
  if (isOauth(c)) {
    const s = lastSync(c);
    return { ...base, oauth: true, account: c.account_label || '', host: '', tools: 0, counts: sitesText({ accounts: k.total, unassigned: k.unassigned }, c.provider), assistant: '',
      sync: status === 'needs_secret' ? providerText(c.provider).connectToRead : !s ? 'Todavía no se sincronizó.' : (s.ok ? '' : 'La última sincronización falló: ') + s.message, syncAt: s?.at || null };
  }
  return { ...base, oauth: false, account: '', host: hostOf(c.endpoint_url), tools, counts: countsText({ tools, accounts: k.total, unassigned: k.unassigned }), assistant: assistantSummary(c), sync: '', syncAt: null };
}
/** Clientes a los que se puede asignar una cuenta: ni internos ni archivados, por nombre. El ya asignado se conserva aunque esté archivado. */
/** @param {any[]} [clients] @param {string | null} [currentId] */
export function clientChoices(clients = [], currentId = null) {
  return clients.filter(c => !c.is_internal && (!c.archived_at || c.id === currentId))
    .sort((a, b) => String(a.name).localeCompare(String(b.name), 'es'))
    .map(c => ({ id: c.id, label: c.name + (c.archived_at ? ' (archivado)' : '') }));
}
/** ¿Guardar este borrador borra el token y la última prueba? (cambió la dirección de una conexión que ya tiene token). */
export function losesToken(saved, draft) {
  return !!saved?.secret_set_at && String(draft?.endpoint_url ?? '').trim() !== String(saved.endpoint_url ?? '').trim();
}
/** Texto de un error al escribir (`kind`: 'connection' | 'account'): permiso, duplicado, o null si es otro error. */
export function writeError(e, kind = 'connection') {
  if (isDenied(e)) return NO_PERM;
  if (e?.code === '23505') return kind === 'account' ? DUP_ACCOUNT : DUP_NAME;
  return null;
}
/** Cuentas de una conexión: primero las sin asignar, después por nombre o identificador. */
export function sortAccounts(accounts = [], connectionId) {
  const key = a => norm(a.name || a.external_id);
  return accounts.filter(a => a.connection_id === connectionId).sort((a, b) => (!!a.client_id - !!b.client_id) || key(a).localeCompare(key(b), 'es'));
}

