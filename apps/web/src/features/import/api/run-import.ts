// Importar lo revisado (runImport de packages/client: tandas atómicas y, si falla, se deshace todo) y deshacer una importación.
import { useMutation } from '@tanstack/react-query';
import { api } from '@growthfy/client/import/index.js';
import { CHANGED_TABLES, runImport } from '@growthfy/client/import/model.js';
import { emitChange } from '@growthfy/client/runtime.js';
import type { ImportKind, Progress, ReviewResult, Summary } from '../types.ts';

const changed = () => { for (const t of CHANGED_TABLES) emitChange(t, 'import'); };

export interface RunInput { kind: ImportKind; result: ReviewResult; fileName: string; today: string; num: (n: number, max?: number) => string; onProgress: (p: Progress) => void }

export function useRunImport() {
  return useMutation({
    mutationFn: async (input: RunInput) => (await runImport({ api: api(), ...input })) as Summary,
    onSuccess: s => { if (s.ok || (s.rolled && s.batch)) changed(); },
  });
}

export function useUndoImport() {
  return useMutation({
    mutationFn: (batch: string) => api().undo(batch) as Promise<Record<string, number> | null>,
    onSuccess: changed,
  });
}
