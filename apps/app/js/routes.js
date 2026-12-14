// La navegación, los permisos y los contadores funcionan sin descargar las pantallas.
// El catálogo es de packages/core/src/screens.js (lo comparte apps/web); acá se suma lo propio de Alpine: contadores y nombres de x-data.
import { SCREENS } from '../../../packages/core/src/screens.js';

const count = key => () => window.Alpine?.store('counts')?.[key] ?? null;
const ALPINE = {
  bots: { badge: count('bots') },
  crm: { badge: count('deals') },
  proposals: { badge: count('proposals') },
  clients: { badge: count('clients') },
  projects: { badge: count('projects') },
  tasks: { badge: count('tasks') },
  content: { badge: count('content') },
  invoices: { badge: count('invoices') },
  import: { dataName: 'importPage' },
  dev: { badge: count('devNew') },
};

export const routes = SCREENS.map(s => ({ ...s, ...ALPINE[s.id] }));
