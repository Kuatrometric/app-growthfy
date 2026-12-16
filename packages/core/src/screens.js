// Las pantallas de la app y cómo se arma el menú: lo mismo para el shell de Alpine (apps/app/js/routes.js y shell.js) y el de React (apps/web).
// Puro: sin DOM. Los contadores del menú y lo que es propio de Alpine (dataName, badge) los suma cada app.
import { CONNECTIONS_PERMS } from './rbac.js';

/**
 * Cada pantalla: id (carpeta en apps/app/features/), path (#/<path>), label, icon (packages/ui/src/icons.svg), group del menú
 * (o una función de la sesión, `{ has }`), order, permission (alcanza con uno; null = cualquiera) y banderas:
 * menu: false (no va en el menú, solo por URL), parent (a qué ítem del menú pertenece), hidden (panel, no pantalla),
 * alwaysOn (no se apaga), devOnly (solo desarrolladores), demoOnly (solo en ?demo), soon (todavía no está),
 * web (ya vive en apps/web, React: el menú de las dos apps abre /web/#/<path> y la app de Alpine redirige ahí).
 */
export const SCREENS = [
  { id: 'home', path: 'inicio', label: 'Inicio', icon: 'home', group: 'General', order: 10, web: true },
  { id: 'bots', path: 'bots', label: 'Bots', icon: 'sparkles', group: 'General', order: 11, alwaysOn: true, permission: null, demoOnly: true },
  { id: 'crm', path: 'comercial', label: 'Oportunidades', icon: 'funnel', group: 'Comercial', order: 12, permission: ['crm:view'], web: true },
  { id: 'proposals', path: 'propuestas', label: 'Propuestas', icon: 'file-text', group: 'Comercial', order: 14, permission: ['crm:view'], web: true },
  { id: 'clients', path: 'clientes', label: 'Clientes', icon: 'building', group: 'Clientes', order: 20, permission: ['clientes:view'], web: true },
  { id: 'strategy', path: 'estrategia', label: 'Estrategia', icon: 'target', group: 'Clientes', order: 25, menu: false, parent: 'clients', permission: ['clientes:view', 'contenidos:view'], web: true },
  { id: 'projects', path: 'proyectos', label: 'Proyectos', icon: 'briefcase', group: 'Clientes', order: 30, permission: ['proyectos:view'] },
  { id: 'tasks', path: 'tareas', label: 'Tareas', icon: 'tasks', group: 'Operación', order: 40, permission: ['tareas:view', 'tareas:manage', 'horas:own'] },
  { id: 'content', path: 'contenidos', label: 'Contenidos', icon: 'calendar-check', group: 'Operación', order: 45, permission: ['contenidos:view'] },
  { id: 'time', path: 'horas', label: 'Horas', icon: 'timer', group: 'Operación', order: 50, permission: ['horas:own', 'horas:view_all'] },
  { id: 'capacity', path: 'capacidad', label: 'Capacidad', icon: 'gauge', group: 'Operación', order: 55, permission: ['equipo:view', 'capacidad:manage'], web: true },
  { id: 'invoices', path: 'facturacion', label: 'Facturación', icon: 'receipt', group: 'Finanzas', order: 60, permission: ['facturacion:view'] },
  { id: 'expenses', path: 'gastos', label: 'Gastos', icon: 'wallet', group: 'Finanzas', order: 70, permission: ['gastos:view'], web: true },
  { id: 'reports', path: 'reportes', label: 'Reportes', icon: 'bar-chart', group: a => (a.has('finanzas:view') ? 'Finanzas' : 'Clientes'), order: 75, permission: ['finanzas:view', 'reportes:view'], web: true },
  { id: 'team', path: 'equipo', label: 'Equipo', icon: 'users', group: 'Agencia', order: 80, permission: ['equipo:view'], web: true },
  { id: 'agency', path: 'agencia', label: 'Configuración', icon: 'settings', group: 'Agencia', order: 90, permission: ['agencia:manage'], web: true },
  { id: 'import', path: 'importar', label: 'Importar datos', icon: 'import', group: 'Agencia', order: 92, permission: ['clientes:manage', 'proyectos:manage', 'horas:own', 'horas:manage_all', 'facturacion:manage'], web: true },
  { id: 'connections', path: 'conexiones', label: 'Conexiones', icon: 'link', group: 'Agencia', order: 93, permission: CONNECTIONS_PERMS, web: true },
  { id: 'assistant', label: 'Conectar con IA', icon: 'key', group: 'Agencia', order: 95, hidden: true },
  { id: 'notifications', label: 'Notificaciones', icon: 'bell', group: 'Agencia', order: 96, hidden: true },
  { id: 'dev', path: 'dev', label: 'Consola de desarrollo', icon: 'terminal', group: 'Desarrollo', order: 99, devOnly: true, web: true },
];

/**
 * Dirección de una pantalla que vive en apps/web (bandera web). En la demo pasa la persona (`?demo=m3`) para que React entre como la misma.
 * `params` va como búsqueda de la ruta (`#/importar?kind=clients`): es cómo otra pantalla le pide una acción (docs/REACT.md → «Abrir una pantalla con una acción»).
 * @param {{ path?: string }} screen
 * @param {{ demo?: boolean, persona?: string, params?: Record<string, string | undefined | null> }} [opts]
 */
export function webHref(screen, { demo = false, persona = '', params = {} } = {}) {
  const q = new URLSearchParams(Object.entries(params || {}).filter(([, v]) => v != null && v !== '').map(([k, v]) => [k, String(v)])).toString();
  return '/web/' + (demo ? '?demo' + (persona ? '=' + encodeURIComponent(persona) : '') : '') + '#/' + (screen.path ?? '') + (q ? '?' + q : '');
}

/** La pantalla de un #/<path>, o undefined. */
export const screenByPath = (path, screens = SCREENS) => screens.find(s => s.path === path);

/**
 * Los grupos del menú lateral para una sesión: solo lo que está encendido en la agencia (`isOn`), lo de desarrollo si `isDev`,
 * y lo que la persona puede abrir con alguno de sus permisos (`has`). «Próximamente» va al final.
 * @param {object[]} screens
 * @param {{ has: (code: string) => boolean, isOn?: (screen: any) => boolean, isDev?: boolean }} options
 * @returns {{ label: string, items: any[] }[]}
 */
export function navGroups(screens, { has, isOn = () => true, isDev = false }) {
  const groups = [];
  for (const m of screens.filter(x => !x.hidden && x.menu !== false && isOn(x) && (!x.devOnly || isDev))) {
    if (!(m.soon || !m.permission || [].concat(m.permission).some(has))) continue;
    const label = m.soon ? 'Próximamente' : typeof m.group === 'function' ? m.group({ has }) : m.group;   // group({ has }): según los permisos
    let g = groups.find(x => x.label === label);
    if (!g) groups.push(g = { label, items: [] });
    g.items.push(m);
  }
  return groups.sort((a, b) => (a.label === 'Próximamente') - (b.label === 'Próximamente'));
}

/** Las pantallas de todos los días, en orden, para la barra del teléfono. */
export const TAB_PRIORITY = ['home', 'tasks', 'time', 'clients', 'projects', 'content', 'invoices'];

/**
 * Los cuatro accesos de la barra del teléfono, de los grupos del menú: primero los de TAB_PRIORITY que la persona puede abrir y,
 * si faltan, los siguientes del menú.
 * @template {{ id: string, soon?: boolean }} T
 * @param {{ items: T[] }[]} groups
 * @returns {T[]}
 */
export function tabItems(groups, priority = TAB_PRIORITY) {
  const all = groups.flatMap(g => g.items).filter(m => !m.soon);
  const pick = priority.map(id => all.find(m => m.id === id)).filter(Boolean);
  for (const m of all) if (pick.length < 4 && !pick.includes(m)) pick.push(m);
  return pick.slice(0, 4);
}
