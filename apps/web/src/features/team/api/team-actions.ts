// Escrituras de Equipo: invitar, reenviar, la ficha de una persona, roles, la matriz de permisos y las IA del equipo.
// La base (RLS y triggers) y la demo validan todo de nuevo; al terminar se avisa el cambio (emitChange) y lib/client.ts invalida la caché,
// también la sesión: si alguien cambia su propio rol, sus permisos se vuelven a leer.
import { useMutation } from '@tanstack/react-query';
import { api } from '@growthfy/client/team/index.js';
import { api as agentsApi } from '@growthfy/client/agents/index.js';
import { emitChange } from '@growthfy/client/runtime.js';
import { MIGRATION, teamErrorText } from '@growthfy/client/team/model.js';
import { sortPerms } from '@growthfy/core/rbac.js';
import { routineInstructions } from '@growthfy/core/agents.js';
import { errorText, missingFeature } from '../../../lib/errors.ts';
import type { Agent, InviteDraft, Member, MemberPatch, Role } from '../types.ts';

/** El error en palabras: las reglas del equipo, «falta la migración» o el texto que vino. */
export const explain = (e: unknown) => teamErrorText(e) || missingFeature(e, MIGRATION) || errorText(e);

const changed = (table: 'member' | 'role') => emitChange(table, 'team');

/** Lo que se muestra después de invitar: la persona y su email, o la IA con su token (una sola vez) y sus instructions. */
export type Invited = { kind: 'human'; name: string; email: string } | { kind: 'ai'; name: string; token: string; instructions: string };

export function useInvite() {
  return useMutation({
    mutationFn: async (v: InviteDraft): Promise<Invited> => {
      const name = v.name.trim();
      if (v.kind === 'ai') {
        // una IA: se crea el integrante y su acceso por MCP (token) en el mismo paso
        const a = await agentsApi().create({ name, owner: v.owner, role: v.role_id }) as Agent;
        const t = await agentsApi().createToken(a.id) as { token: string };
        return { kind: 'ai', name, token: t.token, instructions: routineInstructions(name) };
      }
      const email = v.email.trim().toLowerCase();
      await api().invite({ name, email, role_id: v.role_id, title: v.title.trim() || null });
      return { kind: 'human', name, email };
    },
    onSuccess: () => changed('member'),
  });
}

export const useResendInvite = () => useMutation({ mutationFn: (id: string) => api().resendInvite(id) as Promise<void> });

export function useUpdateMember(tid: string) {
  return useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: MemberPatch }) => api().updateMember(tid, id, patch) as Promise<Member>,
    onSuccess: () => changed('member'),
  });
}

export function useSaveRole(tid: string) {
  return useMutation({
    mutationFn: ({ id, name, perms }: { id: string | null; name: string; perms: string[] }) => {
      const v = { name: name.trim(), perms: sortPerms(perms) as string[] };
      return (id ? api().updateRole(tid, id, v) : api().createRole(tid, v)) as Promise<Role>;
    },
    onSuccess: () => changed('role'),
  });
}

export function useDeleteRole(tid: string) {
  return useMutation({ mutationFn: (id: string) => api().deleteRole(tid, id) as Promise<void>, onSuccess: () => changed('role') });
}

/** Los roles que cambiaron en la matriz, uno por uno (si uno falla, se vuelve a leer todo y se muestra el error). */
export function useSaveMatrix(tid: string) {
  return useMutation({
    mutationFn: async (list: { id: string; perms: string[] }[]) => { for (const r of list) await api().updateRole(tid, r.id, { perms: sortPerms(r.perms) }); },
    onSettled: () => changed('role'),
  });
}

// ---- IA del equipo
export interface AgentPatch { name: string | null; role: string | null; owner: string | null; active?: boolean }
type AgentAction =
  | { kind: 'update'; id: string; patch: Partial<AgentPatch> }
  | { kind: 'token'; id: string }
  | { kind: 'revoke'; id: string }
  | { kind: 'endpoint'; id: string; body: { url: string; auth: string } | { clear: true } };

export function useAgentAction() {
  return useMutation({
    mutationFn: async (a: AgentAction): Promise<{ token?: string } | null> => {
      if (a.kind === 'update') return agentsApi().update(a.id, a.patch) as Promise<null>;
      if (a.kind === 'token') return agentsApi().createToken(a.id) as Promise<{ token: string }>;
      if (a.kind === 'revoke') return agentsApi().revokeTokens(a.id) as Promise<null>;
      return agentsApi().endpoint(a.id, a.body) as Promise<null>;
    },
    onSuccess: () => changed('member'),
  });
}
