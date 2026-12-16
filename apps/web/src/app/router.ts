// Árbol de rutas. Cada ruta vive en app/routes/ y solo compone lo que exportan las features.
// Historial por hash (#/permisos): igual que la app de Alpine y sin reescrituras en el hosting.
import { createAppRouter } from '@growthfy/react';
import { queryClient } from '../lib/query-client.ts';
import { rootRoute } from './routes/root.tsx';
import { homeRoute, indexRoute } from './routes/home.tsx';
import { permissionsRoute } from './routes/permissions.tsx';
import { expensesRoute } from './routes/expenses.tsx';
import { importRoute } from './routes/import.tsx';
import { capacityRoute } from './routes/capacity.tsx';
import { connectionsRoute } from './routes/connections.tsx';
import { teamRoute } from './routes/team.tsx';
import { proposalsRoute } from './routes/proposals.tsx';
import { crmRoute } from './routes/crm.tsx';
import { agencyRoute } from './routes/agency.tsx';
import { devRoute } from './routes/dev.tsx';
import { reportsRoute } from './routes/reports.tsx';
import { clientsRoute } from './routes/clients.tsx';
import { strategyRoute } from './routes/strategy.tsx';

const routeTree = rootRoute.addChildren([indexRoute, homeRoute, permissionsRoute, expensesRoute, importRoute, capacityRoute, connectionsRoute, teamRoute, proposalsRoute, crmRoute, agencyRoute, devRoute, reportsRoute, clientsRoute, strategyRoute]);

export const router = createAppRouter({ routeTree, queryClient, history: 'hash' });

// Tipos de las rutas en toda la app: <Link to="…"> y navigate() solo aceptan rutas que existen.
declare module '@tanstack/react-router' {
  interface Register { router: typeof router }
}
