// Conexiones de la agencia, sus cuentas y los clientes a los que se pueden asignar, en una sola lectura (packages/client/src/connections).
import { queryOptions, useQuery } from '@tanstack/react-query';
import { createQueryKeys } from '@growthfy/react';
import { api } from '@growthfy/client/connections/index.js';
import type { ConnectionsData } from '../types.ts';

export const connectionKeys = createQueryKeys('connections');

export const connectionsQueryOptions = () => queryOptions({ queryKey: connectionKeys.lists(), queryFn: () => api().load() as Promise<ConnectionsData> });

export const useConnections = (enabled: boolean) => useQuery({ ...connectionsQueryOptions(), enabled });
