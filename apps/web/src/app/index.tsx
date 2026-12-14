// La app: proveedores y router. Los permisos se inyectan acá; cuando haya sesión, `has` sale de ella.
import { RouterProvider } from '@tanstack/react-router';
import { AppProvider, type Has } from '@growthfy/react';
import { queryClient } from '../lib/query-client.ts';
import { router } from './router.ts';

const has: Has = () => false;   // sin sesión todavía: ninguna acción protegida se muestra

export function App() {
  return (
    <AppProvider queryClient={queryClient} has={has}>
      <RouterProvider router={router} />
    </AppProvider>
  );
}
