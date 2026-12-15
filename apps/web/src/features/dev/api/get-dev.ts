// Lectura de la consola de desarrollo: los últimos reportes y logs de todas las empresas (la RLS solo deja leer a is_app_developer()).
import { queryOptions, useQuery } from '@tanstack/react-query';
import { createQueryKeys } from '@growthfy/react';
import { api } from '@growthfy/client/dev/index.js';
import type { DevData, Log, Report } from '../types.ts';

export const devKeys = createQueryKeys('dev');

export const devOptions = () => queryOptions({
  queryKey: devKeys.all,
  queryFn: async (): Promise<DevData> => {
    const [reports, logs] = await Promise.all([api().reports() as Promise<Report[]>, api().logs() as Promise<Log[]>]);
    return { reports, logs };
  },
});
export const useDev = (enabled: boolean) => useQuery({ ...devOptions(), enabled });
