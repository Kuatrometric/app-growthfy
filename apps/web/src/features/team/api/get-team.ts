// Lecturas de Equipo (packages/client/src/team y agents: real o demo): personas, roles, invitaciones pendientes, las IA del equipo
// y la utilización de los últimos 30 días (solo con el módulo Horas encendido).
import { queryOptions, useQuery } from '@tanstack/react-query';
import { createQueryKeys } from '@growthfy/react';
import { api } from '@growthfy/client/team/index.js';
import { api as agentsApi } from '@growthfy/client/agents/index.js';
import { UTIL_DAYS, teamErrorText } from '@growthfy/client/team/model.js';
import { addDays, utilization } from '@growthfy/core/agency.js';
import { demo } from '../../../lib/env.ts';
import { errorText } from '../../../lib/errors.ts';
import type { Session } from '../../../lib/client.ts';
import type { Agent, Member, Role, TeamData, Util, UtilTotal } from '../types.ts';

export const teamKeys = createQueryKeys('team');

export function teamOptions(session: Session) {
  const tid = (session.tenant as { id: string }).id, hoursOn = session.hoursOn, to = session.today, from = addDays(to, -(UTIL_DAYS - 1)) as string;
  return queryOptions({
    queryKey: teamKeys.list({ tid, hoursOn, to }),
    queryFn: async (): Promise<TeamData> => {
      const [all, roles, entries, pendingIds] = await Promise.all([
        api().members(tid) as Promise<Member[]>, api().roles(tid) as Promise<Role[]>,
        hoursOn ? api().entries(tid, from, to) as Promise<unknown[]> : Promise.resolve([]), api().pendingInvites() as Promise<string[]>,
      ]);
      // las IA no son personas del equipo (capacidad, utilización, último admin): van aparte, con sus datos de acceso
      const members = all.filter(m => m.kind !== 'ai');
      let agents: Agent[] = [], agentsError = '';
      if (!demo) {
        try { agents = ((await agentsApi().list()) as Agent[] | null) ?? []; }
        catch (e) { agentsError = 'No se pudieron leer los agentes. ' + (teamErrorText(e) || errorText(e)); }
      }
      const u = utilization(members, entries, from, to) as { rows: Util[]; total: UtilTotal };
      return { members, roles, pendingIds, agents, agentsError, util: Object.fromEntries(u.rows.map(r => [r.member_id, r])), utilTotal: u.total };
    },
  });
}
export const useTeam = (session: Session) => useQuery(teamOptions(session));
