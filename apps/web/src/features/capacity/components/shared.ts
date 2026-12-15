// Lo que comparten las vistas de Capacidad: el contexto que les pasa la pantalla y el texto de horas.
import { capacityBoard, hoursNum, toolOps } from '@growthfy/client/capacity/model.js';
import type { Format } from '../../../lib/format.ts';
import type { Allocation, Board, Member, Op, Project, Refs, Tool, ToolKind } from '../types.ts';

export interface CapacityContext {
  board: Board;
  weeks: string[];
  thisWeek: string;
  /** La semana que se ve en el teléfono (una por vez). */
  mW: string;
  canManage: boolean;
  meId: string;
  showReal: boolean;
  allocs: Allocation[];
  expanded: Record<string, boolean>;
  toggle: (memberId: string) => void;
  extra: Record<string, string[]>;
  addExtra: (memberId: string, projectId: string) => void;
  removeExtra: (memberId: string, projectId: string) => void;
  flash: string;
  openTool: (kind: ToolKind, preset?: Partial<Tool>) => void;
}

/** Horas para planificar (decimal): «32» o «28,5». Sin la «h». */
export const hText = (fmt: Format, min: number | null | undefined): string => hoursNum(fmt.num, min ?? 0) as string;

// packages/client es JS y TypeScript infiere sus parámetros de los valores por defecto: acá se les pone la forma de verdad.
export interface BoardInput extends Partial<Refs> {
  allocs: Allocation[]; weeks: string[]; real: Record<string, number> | null; realAll: boolean; meId: string; canViewTeam: boolean; thisWeek: string;
}
export const buildBoard = capacityBoard as unknown as (input: BoardInput) => Board;

interface ToolOpsInput { allocs: Allocation[]; rows: Member[]; projectById: (id: string) => Project | undefined; source: Allocation[]; fmtShort: (d: string) => string }
export const buildToolOps = toolOps as unknown as (tool: Tool, input: ToolOpsInput) => { ops: Op[] } | { error: string };
