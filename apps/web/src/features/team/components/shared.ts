// Lo que comparten la pantalla y sus paneles: quién puede qué, qué módulos están encendidos y los grupos de permisos que se ofrecen.
import { useMemo } from 'react';
import { AI_ADMIN_PERMS, GROUPS } from '@growthfy/core/rbac.js';
import { moduleOn } from '@growthfy/client/session/model.js';
import { MANAGE, aiRoles, countShown, permGroups, totalShown } from '@growthfy/client/team/model.js';
import { demo } from '../../../lib/env.ts';
import { useCurrentSession } from '../../../lib/session-context.ts';
import type { PermGroup, Role, TeamData, TeamState } from '../types.ts';

export interface TeamView {
  tid: string;
  meId: string;
  canView: boolean;
  canManage: boolean;
  /** Suma y configura IA (equipo:manage, o ia:manage: solo IA de un rol con sus mismos permisos o menos; la base lo vuelve a validar). En la demo no hay IA reales. */
  canManageAI: boolean;
  /** Módulo Horas encendido: sin él no hay utilización, costo ni tarifa por hora, y el grupo de permisos de horas no se ofrece. */
  hoursOn: boolean;
  /** La capacidad semanal sirve a Horas (utilización) y a Capacidad (planificación). */
  showCapacity: boolean;
  canSeeCosts: boolean;
  canSeeUtil: boolean;
  groups: PermGroup[];
  total: number;
  shown: (codes: string[] | null | undefined) => number;
  weeklyDefault: number;
  currency: string;
}

export function useTeamView(): TeamView {
  const session = useCurrentSession();
  return useMemo(() => {
    const has = session.has, hoursOn = session.hoursOn, groups = permGroups(GROUPS, { hours: hoursOn }) as PermGroup[];
    const settings = session.settings as { weekly_hours_default?: number; currency?: string } | null;
    return {
      tid: (session.tenant as { id: string }).id,
      meId: (session.me as { id: string } | null)?.id ?? '',
      canView: session.hasAny('equipo:view', MANAGE),
      canManage: has(MANAGE),
      canManageAI: !demo && session.hasAny(...(AI_ADMIN_PERMS as string[])),
      hoursOn,
      showCapacity: hoursOn || moduleOn(settings, 'capacity'),
      canSeeCosts: hoursOn && (has('finanzas:view') || has(MANAGE)),
      canSeeUtil: hoursOn && has('horas:view_all'),
      groups,
      total: totalShown(groups),
      shown: codes => countShown(codes, groups),
      weeklyDefault: settings?.weekly_hours_default || 40,
      currency: settings?.currency || 'ARS',
    };
  }, [session]);
}

/** Los permisos de quien mira (para saber qué roles puede darle a una IA). */
export function useMyPerms(): string[] {
  const session = useCurrentSession();
  return (session.me as { permissions?: string[] } | null)?.permissions ?? [];
}

export const stateOf = (data: TeamData): TeamState => ({ members: data.members, roles: data.roles });

/** Roles que se le pueden dar a una IA (packages/client/src/team/model.js → aiRoles). */
export const allowedAiRoles = (roles: Role[], canManage: boolean, mine: string[]) => aiRoles(roles, { canManage, mine }) as Role[];

/** Copia al portapapeles con su aviso. */
export async function copyText(text: string, what: string, toast: (c: 'success' | 'error', t: string, d?: string) => void) {
  try { await navigator.clipboard.writeText(text); toast('success', what); }
  catch { toast('error', 'No se pudo copiar', 'Seleccionalo y copialo a mano.'); }
}
