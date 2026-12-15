// Consola de desarrollo en React: la misma ruta que en la app de Alpine (#/dev). Solo la ven las cuentas de app_developer.
import { createRoute } from '@tanstack/react-router';
import { DevPage } from '../../features/dev/index.ts';
import { rootRoute } from './root.tsx';

export const devRoute = createRoute({ getParentRoute: () => rootRoute, path: '/dev', component: DevPage });
