// Cliente de TanStack Query con valores por defecto para apps de gestión, y la fábrica de claves de caché de cada dominio.
// Agnóstico: no sabe de qué backend vienen los datos. Cada proyecto le pasa sus propias funciones a queryOptions().
import { QueryClient, type QueryClientConfig } from '@tanstack/react-query';

/** Lo mínimo que se mira de un error para decidir si reintentar. */
export interface ErrorLike {
  status?: number | string;
  statusCode?: number | string;
  retryable?: boolean;
}

/** Un error que repetir no arregla: falta permiso, no existe o los datos están mal (HTTP 4xx, o `retryable: false`). */
export function isPermanentError(error: unknown): boolean {
  const e = (error ?? {}) as ErrorLike;
  if (e.retryable === false) return true;
  const status = Number(e.status ?? e.statusCode);
  return status >= 400 && status < 500;
}

/** Hasta dos reintentos, solo para errores que pueden ser pasajeros (red, 5xx). */
export const retryTransient = (failureCount: number, error: unknown): boolean => failureCount < 2 && !isPermanentError(error);

export const QUERY_DEFAULTS = Object.freeze({
  queries: { staleTime: 30_000, gcTime: 5 * 60_000, retry: retryTransient, refetchOnWindowFocus: false },
  mutations: { retry: false },
});

/** QueryClient con QUERY_DEFAULTS; lo que pase el proyecto pisa campo por campo. */
export function createQueryClient({ defaultOptions = {}, ...options }: QueryClientConfig = {}): QueryClient {
  return new QueryClient({
    ...options,
    defaultOptions: {
      queries: { ...QUERY_DEFAULTS.queries, ...defaultOptions.queries },
      mutations: { ...QUERY_DEFAULTS.mutations, ...defaultOptions.mutations },
    },
  });
}

/**
 * Claves de caché jerárquicas de un dominio, para invalidar de lo general a lo particular:
 * invalidar `keys.all` borra todo el dominio; `keys.lists()` solo los listados.
 */
export function createQueryKeys<S extends string>(scope: S) {
  if (typeof scope !== 'string' || !scope) throw new TypeError('createQueryKeys necesita el nombre del dominio');
  return Object.freeze({
    all: [scope] as const,
    lists: () => [scope, 'list'] as const,
    list: <P extends object = Record<string, unknown>>(params: P = {} as P) => [scope, 'list', params] as const,
    details: () => [scope, 'detail'] as const,
    detail: <I extends string | number>(id: I) => [scope, 'detail', id] as const,
  });
}
