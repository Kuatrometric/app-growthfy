// Las formas de Inicio (packages/client/src/home: agency_metrics, retainers, mi día, cobranzas). packages/client es JS: acá se tipan.
export interface Retainer {
  project_id: string; client_id: string; name: string; client_name: string; owner_id: string | null; co_owner_id: string | null; period: string;
  fee_cents: number; currency: string; included: number; rollover_in: number; available: number; used: number;
  burn_pct: number | null; elapsed_pct: number | null; pace: 'ok' | 'warn' | 'over';
  dl?: { planned: number; done: number; pct: number | null; elapsed_pct: number | null; pace: 'done' | 'ok' | 'behind' } | null;
}
export interface ClientMargin {
  client_id: string; name: string; revenue_cents: number; revenue_to_date_cents?: number; cost_cents: number; minutes: number;
  margin_cents: number; margin_pct: number | null; margin_to_date_cents?: number; margin_to_date_pct?: number | null;
}
export interface TeamUtil { member_id: string; name: string; logged: number; billable_pct: number | null; utilization_pct: number | null }
export interface Metrics {
  month: string; currency: string; in_progress: boolean; as_of: string;
  mrr_cents: number; mrr_prev_cents: number; active_retainers: number; revenue_cents: number; cost_cents: number;
  margin_cents: number; margin_pct: number | null; margin_to_date_cents: number; margin_to_date_pct: number | null;
  receivable_cents: number; overdue_cents: number; collected_cents: number;
  billable_pct: number | null; utilization_pct: number | null; churn_pct: number | null; active_clients: number;
  missing_fx?: boolean; missing_rates?: unknown[];
  mrr_series: { period: string; mrr_cents: number }[]; clients: ClientMargin[]; team: TeamUtil[]; retainers: Retainer[];
}
export interface DayTask { id: string; title: string; status: string; priority: string; end_date: string; project_name: string; client_name: string }
export interface MyDay { tasks: DayTask[]; entries: { minutes: number; billable?: boolean }[]; capacity: number }
export interface OverdueInvoice { id: string; number: string | null; client_name: string; due_date: string; currency: string; balance: number; days: number }
export interface Sample { count: number; ids: (table: string) => string[] }
export interface Setup { counts: Record<string, number> | null; sample: Sample | null; hidden: boolean }
