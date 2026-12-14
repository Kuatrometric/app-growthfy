// Todo lo que una app necesita alrededor de sus pantallas, en un solo componente: caché de datos, permisos y corte de errores.
// El router va adentro (como children) porque sus loaders usan el mismo QueryClient.
import { createElement as h } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import { PermissionsProvider } from './permissions.js';
import { ErrorBoundary } from './error-boundary.js';

export function AppProvider({ queryClient, has = () => false, errorFallback, onError, children }) {
  if (!queryClient) throw new TypeError('AppProvider necesita un queryClient (createQueryClient())');
  return h(QueryClientProvider, { client: queryClient },
    h(PermissionsProvider, { has },
      h(ErrorBoundary, { fallback: errorFallback, onError }, children)));
}
