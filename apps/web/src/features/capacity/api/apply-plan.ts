// Guardar la planificación: una o varias celdas (minutos 0 = borrar). La base y la demo validan todo antes de escribir.
// Al terminar se avisa el cambio (emitChange) y lib/client.ts invalida la caché: la grilla se vuelve a leer.
import { useMutation } from '@tanstack/react-query';
import { api } from '@growthfy/client/capacity/index.js';
import { emitChange } from '@growthfy/client/runtime.js';
import type { Allocation, Op } from '../types.ts';

export interface Applied { saved: Allocation[]; deleted: string[] }

export function useApplyPlan() {
  return useMutation({
    mutationFn: (ops: Op[]) => api().apply(ops) as Promise<Applied>,
    onSuccess: () => emitChange('allocation', 'capacity'),
  });
}
