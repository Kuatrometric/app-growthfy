// Raíz de todas las rutas: el marco (app/layout) y la página de «no existe».
import { createRootRouteWithContext } from '@tanstack/react-router';
import type { AppRouterContext } from '@growthfy/react';
import { NotFound } from '../../components/not-found.tsx';
import { AppLayout } from '../layout/app-layout.tsx';

export const rootRoute = createRootRouteWithContext<AppRouterContext>()({ component: AppLayout, notFoundComponent: NotFound });
