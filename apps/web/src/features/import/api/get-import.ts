// Lecturas del importador: los datos actuales de la agencia para un tipo (con eso se revisan las filas) y las importaciones anteriores.
import { queryOptions, useQuery } from '@tanstack/react-query';
import { createQueryKeys } from '@growthfy/react';
import { api } from '@growthfy/client/import/index.js';
import type { Batch, ImportContext, ImportKind } from '../types.ts';

export const importKeys = createQueryKeys('import');

export const importContextOptions = (kind: ImportKind) => queryOptions({
  queryKey: importKeys.detail('context:' + kind),
  queryFn: () => api().context(kind) as Promise<ImportContext>,
});
export const useImportContext = (kind: ImportKind | '', enabled: boolean) => useQuery({ ...importContextOptions((kind || 'clients') as ImportKind), enabled: enabled && !!kind });

/** Las últimas 20 importaciones, con quién las hizo (la lista de personas sale del contexto de clientes). */
export const importHistoryOptions = () => queryOptions({
  queryKey: importKeys.lists(),
  queryFn: async () => {
    const [batches, ctx] = await Promise.all([api().batches() as Promise<Batch[]>, (api().context('clients') as Promise<ImportContext>).catch(() => null)]);
    return { batches, members: ctx?.members ?? [] };
  },
});
export const useImportHistory = (enabled: boolean) => useQuery({ ...importHistoryOptions(), enabled });
