// Núcleo de la app: lo compartido (packages/ui/src/core.js, que también usan el portal y el backoffice) más el registro de pantallas.
// Cada pantalla se registra y aparece sola en el menú y la paleta ⌘K.
import { demo } from '../../../packages/ui/src/core.js';
import { routes } from './routes.js';
export * from '../../../packages/ui/src/core.js';

export const modules = routes.filter(m => demo || !m.demoOnly).map(m => ({ ...m, template: '/apps/app/features/' + m.id + '/' + m.id + '.html' }));
// Los metadatos están en routes.js. El módulo aporta la lógica al importarse.
export function register(m) {
  const route = modules.find(x => x.id === m.id);
  if (!route) throw new Error('Falta la ruta del módulo ' + m.id);
  Object.assign(route, m);
}
