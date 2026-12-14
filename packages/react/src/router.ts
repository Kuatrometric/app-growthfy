// Router de TanStack con el historial elegido por el proyecto y el QueryClient en el contexto de las rutas,
// para que cada `loader` precargue con `context.queryClient.ensureQueryData(...)`.
import {
  createRouter, createHashHistory, createBrowserHistory, createMemoryHistory,
  type AnyRoute, type RouterHistory, type RouterConstructorOptions, type TrailingSlashOption,
} from '@tanstack/react-router';
import type { QueryClient } from '@tanstack/react-query';

export type HistoryName = 'hash' | 'browser' | 'memory';

export const HISTORIES = Object.freeze({
  // Rutas en el # (#/clientes): funciona en cualquier hosting estático, sin reescrituras.
  hash: (): RouterHistory => createHashHistory(),
  // Rutas limpias (/clientes): el hosting tiene que devolver index.html en cada ruta.
  browser: (): RouterHistory => createBrowserHistory(),
  // Sin navegador: tests y renderizado en el servidor.
  memory: (initialEntries: string[] = ['/']): RouterHistory => createMemoryHistory({ initialEntries }),
});

export function resolveHistory(history: HistoryName | RouterHistory = 'hash'): RouterHistory {
  if (typeof history !== 'string') return history;
  if (!(history in HISTORIES)) throw new TypeError(`Historial desconocido: ${history} (hash, browser o memory)`);
  return HISTORIES[history]();
}

/** Lo que toda ruta recibe en `context`. Cada proyecto puede sumar lo suyo. */
export interface AppRouterContext {
  queryClient: QueryClient;
}

type BaseOptions<T extends AnyRoute> = RouterConstructorOptions<T, TrailingSlashOption, false, RouterHistory, Record<string, unknown>>;

export type CreateAppRouterOptions<T extends AnyRoute, C extends object = object> = Omit<BaseOptions<T>, 'routeTree' | 'history' | 'context'> & {
  routeTree: T;
  queryClient: QueryClient;
  history?: HistoryName | RouterHistory;
  context?: C;
};

export function createAppRouter<T extends AnyRoute, C extends object = object>({
  routeTree, queryClient, history = 'hash', context, ...options
}: CreateAppRouterOptions<T, C>) {
  if (!routeTree) throw new TypeError('createAppRouter necesita el routeTree');
  return createRouter({
    routeTree,
    history: resolveHistory(history),
    context: { queryClient, ...context },
    defaultPreload: 'intent',
    // La caché la maneja TanStack Query: el router no guarda su propia copia de lo que devuelven los loaders.
    defaultPreloadStaleTime: 0,
    scrollRestoration: true,
    ...options,
  } as BaseOptions<T>);
}
