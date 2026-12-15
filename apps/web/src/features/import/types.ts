// Las formas de Importar (packages/core/src/import.js y packages/client/src/import). packages/client es JS: acá se tipan.
export type ImportKind = 'clients' | 'projects' | 'time' | 'invoices';
export type ReviewFilter = 'all' | 'ok' | 'error' | 'creates' | 'skip';
export type DateOrder = 'dmy' | 'mdy' | 'ymd';

export interface MemberRef { id: string; name: string }
export interface ImportContext { clients: unknown[]; projects: unknown[]; members: MemberRef[]; invoices: unknown[]; rates: unknown[] }
export interface Batch { id: string; kind: ImportKind; file_name: string | null; created_by: string | null; counts: Record<string, number> | null; undone_at: string | null; created_at: string }
export interface ReviewRow { line: number; status: 'ok' | 'error' | 'skip'; label: string; errors: string[]; warnings: string[]; creates: string[]; data: Record<string, unknown> }
export interface ReviewResult {
  rows: ReviewRow[];
  counts: { ok: number; error: number; skip: number; creates: number };
  newClients: unknown[];
  newProjects: unknown[];
  dateOrder: DateOrder;
}
export interface DateInfo { order: DateOrder; ambiguous: boolean; mixed: boolean }
export interface Sheet { fileName: string; encoding: string; headers: string[]; rows: string[][]; delimiter: string; preset: string | null; map: Record<string, number>; dateInfo: DateInfo }
export type Summary =
  | { ok: true; batch: string; kind: ImportKind; imported: number; skipped: number; errors: number; newClients: number; newProjects: number; file: string; undone?: boolean }
  | { ok: false; error: string; rolled: boolean; batch: string | null };
export interface Progress { done: number; total: number; label: string }
export type SheetRead = { error: string } | (Omit<Sheet, 'fileName' | 'encoding'> & { error?: undefined });
export interface KindCard { id: ImportKind; label: string; icon: string; ok: boolean; hint: string; denied: string }
