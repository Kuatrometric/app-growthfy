// Lecturas de Estrategia (packages/client/src/strategy: real o demo): la lista de clientes con su estrategia, el historial de versiones de una y
// lo del Estudio Creativo de un cliente (catálogo de productos, públicos detallados y activos creativos).
import { useQuery } from '@tanstack/react-query';
import { createQueryKeys } from '@growthfy/react';
import { api } from '@growthfy/client/strategy/index.js';
import type { Session } from '../../../lib/client.ts';
import type { Asset, Audience, Creative, ListData, Product, Revision } from '../types.ts';

export const strategyKeys = createQueryKeys('strategy');

export const tidOf = (s: Session) => (s.tenant as { id: string }).id;

export function useStrategies(session: Session) {
  const tid = tidOf(session), projects = session.has('proyectos:view'), content = session.has('contenidos:view');
  return useQuery({
    queryKey: strategyKeys.list({ tid, projects, content }),
    queryFn: () => api().list(tid) as Promise<ListData>,
  });
}

/** Versiones anteriores (la más nueva primero): se piden al abrir el historial. */
export const useRevisions = (tid: string, cid: string, enabled: boolean) => useQuery({
  queryKey: [...strategyKeys.all, 'revisions', cid], enabled,
  queryFn: () => api().revisions(tid, cid) as Promise<Revision[]>,
});

/** Productos, públicos y activos del cliente. Los activos son opcionales (sin la migración del Estudio Visual, la lista queda vacía). */
export const useCreative = (tid: string, cid: string) => useQuery({
  queryKey: [...strategyKeys.all, 'creative', cid],
  queryFn: async (): Promise<Creative> => {
    const a = api();
    const [products, audiences, assets] = await Promise.all([
      a.products(tid, cid) as Promise<Product[]>, a.audiences(tid, cid) as Promise<Audience[]>, (a.creativeAssets(tid, cid) as Promise<Asset[]>).catch(() => []),
    ]);
    return { products: products ?? [], audiences: audiences ?? [], assets: assets ?? [] };
  },
});
