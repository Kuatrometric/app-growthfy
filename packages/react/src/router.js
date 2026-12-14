// Router de TanStack con el historial elegido por el proyecto y el QueryClient en el contexto de las rutas,
// para que cada `loader` precargue con `context.queryClient.ensureQueryData(...)`.
import { createRouter, createHashHistory, createBrowserHistory, createMemoryHistory } from '@tanstack/react-router';

export const HISTORIES = Object.freeze({
  // Rutas en el # (#/clientes): funciona en cualquier hosting estático, sin reescrituras.
  hash: () => createHashHistory(),
  // Rutas limpias (/clientes): el hosting tiene que devolver index.html en cada ruta.
  browser: () => createBrowserHistory(),
  // Sin navegador: tests y renderizado en el servidor.
  memory: (initialEntries = ['/']) => createMemoryHistory({ initialEntries }),
});

export function resolveHistory(history = 'hash') {
  if (typeof history !== 'string') return history;
  if (!HISTORIES[history]) throw new TypeError(`Historial desconocido: ${history} (hash, browser o memory)`);
  return HISTORIES[history]();
}

export function createAppRouter({ routeTree, queryClient, history = 'hash', context = {}, ...options }) {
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
  });
}
