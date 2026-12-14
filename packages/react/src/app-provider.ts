// Todo lo que una app necesita alrededor de sus pantallas, en un solo componente: caché de datos, permisos y corte de errores.
// El router va adentro (como children) porque sus loaders usan el mismo QueryClient.
import { createElement as h, type ComponentType, type ErrorInfo, type ReactNode } from 'react';
import { QueryClientProvider, type QueryClient } from '@tanstack/react-query';
import { PermissionsProvider, type Has } from './permissions.ts';
import { ErrorBoundary, type FallbackProps } from './error-boundary.ts';

export interface AppProviderProps {
  queryClient: QueryClient;
  has?: Has;
  errorFallback?: ComponentType<FallbackProps>;
  onError?: (error: Error, info: ErrorInfo) => void;
  children?: ReactNode;
}

export function AppProvider({ queryClient, has = () => false, errorFallback, onError, children }: AppProviderProps) {
  if (!queryClient) throw new TypeError('AppProvider necesita un queryClient (createQueryClient())');
  return h(QueryClientProvider, { client: queryClient },
    h(PermissionsProvider, { has },
      h(ErrorBoundary, { fallback: errorFallback, onError }, children)));
}
