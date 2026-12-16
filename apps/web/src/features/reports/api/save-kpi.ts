// Cargar, editar y eliminar KPIs de performance. Al terminar se avisa el cambio (emitChange) y lib/client.ts invalida la caché.
import { useMutation } from '@tanstack/react-query';
import { api } from '@growthfy/client/reports/index.js';
import { emitChange } from '@growthfy/client/runtime.js';

export function useSaveKpi() {
  return useMutation({
    mutationFn: (row: Record<string, unknown>) => api().saveKpi(row) as Promise<unknown>,
    onSuccess: () => emitChange('kpi_snapshot', 'reports'),
  });
}

export function useDeleteKpi() {
  return useMutation({
    mutationFn: (id: string) => api().deleteKpi(id) as Promise<void>,
    onSuccess: () => emitChange('kpi_snapshot', 'reports'),
  });
}
