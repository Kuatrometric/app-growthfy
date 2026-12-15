// Las formas de Equipo (packages/client/src/team y agents). packages/client es JS: acá se tipan.
export interface Member {
  id: string; name: string; email: string; title: string | null; role_id: string; grants: string[] | null; denies: string[] | null;
  weekly_capacity_minutes: number | null; cost_rate_cents?: number | null; bill_rate_cents?: number | null; rate_currency?: string | null;
  active: boolean; is_owner?: boolean; kind?: 'human' | 'ai'; auth_user_id?: string | null;
}
export interface Role { id: string; name: string; preset: string | null; perms: string[] }
export interface Util { member_id: string; capacity: number; logged: number; billable: number; utilization_pct: number; billable_pct: number }
export interface UtilTotal { capacity: number; logged: number; billable: number; utilization_pct: number; billable_pct: number }
export interface AgentToken { id?: string; last_used_at?: string | null }
export interface Agent {
  id: string; name: string; title?: string | null; active: boolean; owner: { id: string; name: string } | null; role: { id: string; name: string } | null;
  can_admin: boolean; endpoint?: { host: string } | null; tokens?: AgentToken[];
}

/** Lo que lee la pantalla: personas (sin las IA), roles, invitaciones pendientes, IA y la utilización de los últimos 30 días. */
export interface TeamData {
  members: Member[];
  roles: Role[];
  pendingIds: string[];
  agents: Agent[];
  agentsError: string;
  util: Record<string, Util>;
  utilTotal: UtilTotal | null;
}
export interface TeamState { members: Member[]; roles: Role[] }

export interface PermItem { code: string; label: string; module: string }
export interface PermGroup { module: string; label: string; items: PermItem[] }
export type PermState = '' | 'grant' | 'deny';

/** El borrador de la ficha de una persona (packages/client/src/team/model.js → memberDraft). */
export interface MemberDraft {
  id: string; name: string; email: string; title: string; role_id: string; hours: string; active: boolean;
  cost: string; bill: string; cur: string; state: Record<string, PermState>; extra: { p: string; effect: 'grant' | 'deny' }[]; showPerms: boolean;
}
export type MemberErrors = Partial<Record<'name' | 'hours' | 'cost' | 'bill' | 'general', string>>;
export type MemberPatch = Partial<Omit<Member, 'id'>>;

export interface RoleDraft { id: string | null; name: string; preset: string | null; perms: string[]; from: string }
export type RoleErrors = Partial<Record<'name' | 'perms' | 'general', string>>;

export interface InviteDraft { kind: 'human' | 'ai'; name: string; email: string; title: string; owner: string; role_id: string }
export type InviteErrors = Partial<Record<'name' | 'email' | 'owner' | 'role_id', string>>;
