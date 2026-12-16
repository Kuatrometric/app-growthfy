// Lecturas de Clientes (packages/client/src/clients: real o demo): la lista con personas, proyectos, fees y facturas; la ficha (contactos, accesos,
// onboarding, historial); el consumo y la rentabilidad; el link del portal; el resumen de la estrategia; y qué clientes son de ejemplo.
import { useQuery } from '@tanstack/react-query';
import { createQueryKeys } from '@growthfy/react';
import { api } from '@growthfy/client/clients/index.js';
import { clientWorkQuery } from '@growthfy/client/clients/model.js';
import { sampleInfo } from '@growthfy/client/sample/index.js';
import { table } from '@growthfy/client/demo/db.js';
import { mergeDemoLinks } from '@growthfy/client/demo/links.js';
import { demo } from '../../../lib/env.ts';
import type { Session } from '../../../lib/client.ts';
import type { ClientsData, Detail, Fee, Invoice, Member, PortalLink, Project, Strategy, Work, Client } from '../types.ts';

export const clientKeys = createQueryKeys('clients');

if (demo) mergeDemoLinks(table('share_link').rows());   // links del portal creados en esta demo (la pestaña del portal los ve igual)

const tidOf = (s: Session) => (s.tenant as { id: string }).id;

export function useClients(session: Session) {
  const tid = tidOf(session), projects = session.has('proyectos:view'), billing = session.has('facturacion:view');
  return useQuery({
    queryKey: clientKeys.list({ tid, projects, billing }),
    queryFn: async (): Promise<ClientsData> => {
      const a = api();
      const [clients, members, prj, fees, invoices] = await Promise.all([
        a.list(tid) as Promise<Client[]>, (a.members(tid) as Promise<Member[]>).catch(() => []),
        projects ? (a.projects(tid) as Promise<Project[]>).catch(() => []) : [], projects ? (a.fees(tid) as Promise<Fee[]>).catch(() => []) : [],
        billing ? (a.invoices(tid) as Promise<Invoice[]>).catch(() => []) : [],
      ]);
      return { clients, members, projects: prj, fees, invoices };
    },
  });
}

/** Filas de ejemplo (marca «Ejemplo»): null sin la migración. */
export const useSample = () => useQuery({
  queryKey: [...clientKeys.all, 'sample'],
  queryFn: () => (sampleInfo({ fresh: true }) as Promise<{ has: (t: string, id: string) => boolean } | null>).catch(() => null),
});

export const useDetail = (tid: string, cid: string | null) => useQuery({
  queryKey: [...clientKeys.all, 'detail', cid], enabled: !!cid,
  queryFn: () => api().detail(tid, cid) as Promise<Detail>,
});

/** Consumo de horas (o entregables, sin el módulo Horas) y rentabilidad: se pide al abrir Proyectos o Rentabilidad. */
export function useWork(session: Session, cid: string | null, projects: Project[], enabled: boolean) {
  const tid = tidOf(session), today = session.today as string, hours = session.hoursOn as boolean, finance = session.has('finanzas:view');
  const mine = projects.filter(p => p.client_id === cid);
  return useQuery({
    queryKey: [...clientKeys.all, 'work', cid, hours, finance, mine.map(p => p.id).join(',')], enabled: !!cid && enabled,
    queryFn: async (): Promise<Work> => {
      const query = clientWorkQuery(mine, today, { hours, finance });
      const [w, dv] = await Promise.all([api().work(tid, cid, query) as Promise<Omit<Work, 'deliverables' | 'logs'>>,
        hours ? null : api().deliverables(tid, query.ids as string[]) as Promise<Pick<Work, 'deliverables' | 'logs'>>]);
      return { ...w, deliverables: dv?.deliverables ?? [], logs: dv?.logs ?? [] };
    },
  });
}

export const usePortal = (tid: string, cid: string | null, enabled: boolean) => useQuery({
  queryKey: [...clientKeys.all, 'portal', cid], enabled: !!cid && enabled, retry: false,
  queryFn: () => api().portalLink(tid, cid) as Promise<PortalLink | null>,
});

export const useStrategy = (tid: string, cid: string | null, enabled: boolean) => useQuery({
  queryKey: [...clientKeys.all, 'strategy', cid], enabled: !!cid && enabled, retry: false,
  queryFn: () => api().strategy(tid, cid) as Promise<Strategy | null>,
});
