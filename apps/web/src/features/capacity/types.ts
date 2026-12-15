// Las formas de Capacidad (packages/client/src/capacity). packages/client es JS: acá se tipan.
export interface Member { id: string; name: string; title: string | null; weekly_capacity_minutes: number | null; active: boolean; auth_user_id: string | null }
export interface Client { id: string; name: string; is_internal: boolean }
export interface Project {
  id: string; client_id: string | null; name: string; kind: string; status: string; archived_at: string | null;
  hours_budget_minutes: number | null; start_on: string | null; end_on: string | null;
}
export interface Allocation { id?: string; member_id: string; project_id: string; week_start: string; minutes: number; note?: string | null }
export interface Refs { members: Member[]; clients: Client[]; projects: Project[] }
export interface Plan { allocs: Allocation[]; real: Record<string, number> | null; realAll: boolean }
export interface Op { member_id: string; project_id: string; week_start: string; minutes: number }

export type CellState = 'free' | 'ok' | 'full' | 'over';
export interface Cell { planned: number; capacity: number; free: number; over: boolean }
export interface Total { capacity: number; planned: number; free: number; pct: number }
export interface MonthCheck { period: string; planned: number; included: number; over: boolean; pct: number | null }
export interface ProjectGroup { label: string; projects: Project[] }

/** El tablero de packages/client/src/capacity/model.js (capacityBoard). */
export interface Board {
  rows: Member[];
  byKey: Record<string, Allocation>;
  projectGroups: ProjectGroup[];
  retainers: Project[];
  projectRows: Project[];
  memberById: (id: string) => Member | undefined;
  projectById: (id: string) => Project | undefined;
  isInternal: (p: Project) => boolean;
  clientLabel: (id: string) => string;
  projectName: (id: string) => string;
  c: (mid: string, w: string) => Cell;
  st: (mid: string, w: string) => CellState;
  fill: (mid: string, w: string) => number;
  realMin: (mid: string, w: string) => number | null;
  realPos: (mid: string, w: string) => number;
  overCount: (w: string) => number;
  total: (w: string) => Total;
  memberProjects: (mid: string, extra?: string[]) => Project[];
  rowTotal: (mid: string, pid: string) => number;
  addOptions: (mid: string, extra?: string[]) => ProjectGroup[];
  pw: (pid: string, w: string) => number;
  monthChecks: (p: Project) => MonthCheck[];
  allocMinutes: (mid: string, pid: string, w: string) => number;
  kpi: Total & { week: string; over: number };
  overRetainers: number;
}

export type ToolKind = 'copy' | 'repeat' | 'retainer';
export interface Tool {
  kind: ToolKind; scope: 'all' | 'member'; member_id: string; target: string; project_id: string;
  from: string; until: string; hours: string; period: string; people: string[];
}
export type ToolErrors = Partial<Record<'target' | 'member_id' | 'project_id' | 'hours' | 'until' | 'people', string>>;
export interface RetainerPreview { weeks: string[]; rows: Op[]; min: number; others: number; per: Record<string, number> }
