// Árbol de rutas. Cada ruta vive en app/routes/ y solo compone lo que exportan las features.
// Historial por hash (#/permisos): igual que la app de Alpine y sin reescrituras en el hosting.
import { createAppRouter } from '@growthfy/react';
import { queryClient } from '../lib/query-client.js';
import { rootRoute } from './routes/root.jsx';
import { homeRoute } from './routes/home.jsx';
import { permissionsRoute } from './routes/permissions.jsx';

const routeTree = rootRoute.addChildren([homeRoute, permissionsRoute]);

export const router = createAppRouter({ routeTree, queryClient, history: 'hash' });
