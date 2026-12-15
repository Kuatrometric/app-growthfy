// Escrituras de Propuestas: guardar el borrador, enviar, links, aceptar (crea el cliente y los proyectos), rechazar, duplicar,
// marcar reemplazada y eliminar. La base (RPC) y la demo validan todo de nuevo; al terminar se avisa el cambio y se vuelve a leer.
import { useMutation } from '@tanstack/react-query';
import { api } from '@growthfy/client/proposals/index.js';
import { emitChange } from '@growthfy/client/runtime.js';
import { NO_PERM, formItems, linkExpiry, normalizeItem } from '@growthfy/client/proposals/model.js';
import { isDenied } from '@growthfy/core/errors.js';
import { MIGRATION as DELETE_MIGRATION } from '@growthfy/core/delete.js';
import { errorText, missingFeature } from '../../../lib/errors.ts';
import type { DeleteImpact, Form, Proposal } from '../types.ts';

/** El error en palabras: sin permiso, «falta la migración» o el texto que vino. */
export const explain = (e: unknown) => (isDenied(e) ? NO_PERM : missingFeature(e, 'phase2') || errorText(e));
export const explainDelete = (e: unknown) => missingFeature(e, DELETE_MIGRATION) || explain(e);

const changed = (...tables: string[]) => { for (const t of tables) emitChange(t, 'proposals'); };

/** Guarda el borrador (crea o actualiza): devuelve su id. */
export function useSaveDraft() {
  return useMutation({
    mutationFn: (f: Form) => api().save({ ...f, items: formItems(f).map((it, i) => normalizeItem(it, i)) }) as Promise<string>,
    onSuccess: () => changed('proposal'),
  });
}

/** Envía (genera el link) y, si se pidió, marca como reemplazada la versión anterior. */
export function useSend() {
  return useMutation({
    mutationFn: async ({ id, supersede }: { id: string; supersede?: string | null }) => {
      await api().send(id);
      if (supersede) await api().supersede(supersede, id);
    },
    onSuccess: () => changed('proposal', 'share_link', 'deal'),
  });
}

type LinkAction = { kind: 'create'; p: Proposal } | { kind: 'regenerate'; p: Proposal; old: string | null } | { kind: 'revoke'; id: string };
export function useLinkAction() {
  return useMutation({
    mutationFn: async (a: LinkAction) => {
      if (a.kind === 'revoke') { await api().revokeLink(a.id); return; }
      if (a.kind === 'regenerate' && a.old) await api().revokeLink(a.old);
      await api().createLink(a.p.id, `Propuesta #${a.p.number}`, linkExpiry(a.p.valid_until));
    },
    onSettled: () => changed('share_link'),
  });
}

export function useAccept() {
  return useMutation({
    mutationFn: ({ id, name, email }: { id: string; name: string; email: string }) =>
      api().accept(id, name.trim(), email.trim()) as Promise<{ client_id: string; project_ids?: string[]; client_created?: boolean }>,
    onSuccess: () => changed('proposal', 'deal', 'client', 'project'),
  });
}

export function useReject() {
  return useMutation({
    mutationFn: ({ id, code, detail, action }: { id: string; code: string; detail: string; action: string }) => api().reject(id, { reason: detail.trim(), code, action }) as Promise<void>,
    onSuccess: () => changed('proposal', 'share_link', 'deal'),
  });
}

export function useDuplicate() {
  return useMutation({ mutationFn: (id: string) => api().duplicate(id) as Promise<string>, onSuccess: () => changed('proposal') });
}

/** Marca `id` como reemplazada por `by`: se desactiva su link. */
export function useSupersede() {
  return useMutation({ mutationFn: ({ id, by }: { id: string; by: string }) => api().supersede(id, by) as Promise<void>, onSuccess: () => changed('proposal', 'share_link') });
}

export const deletePreview = (id: string) => api().deletePreview(id) as Promise<DeleteImpact>;
export function useRemove() {
  return useMutation({ mutationFn: ({ id, confirm }: { id: string; confirm: string }) => api().remove(id, confirm) as Promise<void>, onSuccess: () => changed('proposal', 'share_link') });
}
