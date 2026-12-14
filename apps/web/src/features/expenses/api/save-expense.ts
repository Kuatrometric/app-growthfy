// Cargar, editar y eliminar un gasto. Al terminar se avisa el cambio (emitChange) y lib/client.ts invalida la caché.
import { useMutation } from '@tanstack/react-query';
import { api } from '@growthfy/client/expenses/index.js';
import { emitChange } from '@growthfy/client/runtime.js';
import { LOCKED, NO_PERM } from '@growthfy/client/expenses/model.js';
import { isDenied } from '@growthfy/core/errors.js';

export interface ExpenseRow {
  id: string | null; kind: string; description: string; supplier: string | null; date: string; amount_cents: number | null; currency: string;
  fx_rate: number; client_id: string | null; project_id: string | null; pass_through: boolean; rebillable: boolean;
}

/** Texto para la persona a partir del error de la base o de la demo. */
export function expenseErrorText(e: unknown, editing: boolean): string {
  if (isDenied(e)) return NO_PERM;
  if ((e as { code?: string } | null)?.code === 'PGRST116' && editing) return LOCKED;   // la base no lo actualizó: ya está en una factura
  return e instanceof Error ? e.message : String(e);
}

export function useSaveExpense() {
  return useMutation({
    mutationFn: (row: ExpenseRow) => api().save(row) as Promise<unknown>,
    onSuccess: () => emitChange('expense', 'expenses'),
  });
}

export function useDeleteExpense() {
  return useMutation({
    mutationFn: (id: string) => api().remove(id) as Promise<void>,
    onSuccess: () => emitChange('expense', 'expenses'),
  });
}
