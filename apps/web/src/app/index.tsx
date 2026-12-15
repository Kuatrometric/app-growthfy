// La app: proveedores, sesión y router. lib/client.ts conecta packages/client antes de que se pida nada.
import { RouterProvider } from '@tanstack/react-router';
import { AppProvider } from '@growthfy/react';
import '../lib/client.ts';
import { queryClient } from '../lib/query-client.ts';
import { SessionGate } from '../features/session/index.ts';
import { router } from './router.ts';
import { Toaster } from '../components/toaster.tsx';

export function App() {
  return (
    <AppProvider queryClient={queryClient}>
      <SessionGate>
        <RouterProvider router={router} />
      </SessionGate>
      <Toaster />
    </AppProvider>
  );
}
