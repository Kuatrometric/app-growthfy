// Inicio en React: la misma ruta que en la app de Alpine (#/inicio). La raíz (#/) lleva a Inicio, como en Alpine.
import { createRoute, redirect } from '@tanstack/react-router';
import { HomePage } from '../../features/home/index.ts';
import { rootRoute } from './root.tsx';

export const homeRoute = createRoute({ getParentRoute: () => rootRoute, path: '/inicio', component: HomePage });

export const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  beforeLoad: () => { throw redirect({ to: '/inicio', replace: true }); },
});
