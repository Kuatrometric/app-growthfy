// La app: proveedores y router. Los permisos se inyectan acá; cuando haya sesión, `has` sale de ella.
import { RouterProvider } from '@tanstack/react-router';
import { AppProvider } from '@growthfy/react';
import { queryClient } from '../lib/query-client.js';
import { router } from './router.js';

const has = () => false;   // sin sesión todavía: ninguna acción protegida se muestra

export function App() {
  return (
    <AppProvider queryClient={queryClient} has={has}>
      <RouterProvider router={router} />
    </AppProvider>
  );
}
