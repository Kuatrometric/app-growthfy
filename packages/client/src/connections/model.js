// connections: reglas, textos y datos que comparten la pantalla (apps/app/features/connections/) y la demo. Sin red.
import * as C from '../../../connectors/src/connections.js';
import { CONNECTIONS_PERMS } from '../../../core/src/rbac.js';
import { LABELS } from '../../../ui/src/core.js';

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
