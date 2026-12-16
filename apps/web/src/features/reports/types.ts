// Forma de agency_reports(p_from, p_to) (docs/DATA-MODEL.md → «Reportes») y de los KPIs de performance, en lo que usa la pantalla.
export interface ReportMonth {
  period: string; missing_rates?: string[]; in_progress?: boolean;
  revenue_cents: number; cost_cents: number; margin_cents: number; margin_pct: number | null;
  revenue_to_date_cents: number; margin_to_date_cents: number; margin_to_date_pct: number | null;
  mrr_cents: number; mrr_new_cents: number; mrr_expansion_cents: number; mrr_contraction_cents: number; mrr_churned_cents: number;
  clients_start: number; clients_lost: number; churn_pct: number | null;
  logged_minutes: number; billable_minutes: number; realization_pct: number | null;
}
export interface ReportClient {
  client_id: string; name: string; status: string; started_on: string | null; months_active: number;
  revenue_cents: number; margin_cents: number; margin_pct: number | null; revenue_to_date_cents?: number | null; margin_to_date_cents?: number | null;
  ltv_cents: number; avg_mrr_cents: number; overservice_minutes: number;
}
export interface ReportMember {
  member_id: string; name: string; logged_minutes: number; billable_minutes: number; cost_cents: number; billable_value_cents: number; realized_cents: number | null;
}
export interface Pipeline {
  open_count: number; open_monthly_cents: number; open_one_off_cents: number; weighted_monthly_cents: number; weighted_one_off_cents: number;
  won_count: number; lost_count: number; won_monthly_cents: number; won_one_off_cents: number; win_rate_pct: number | null; avg_days_to_close: number | null;
}
export interface Reports { currency: string; missing_fx?: boolean; months: ReportMonth[]; clients: ReportClient[]; members: ReportMember[]; pipeline: Pipeline | null }
export interface Rate { currency: string; on_date: string; rate: number }
export interface Deal { id: string; stage: string; source: string | null; value_cents: number; currency: string; value_kind: string; lost_reason: string | null; won_at: string | null; lost_at: string | null; created_at: string }
export interface KpiClient { id: string; name: string; currency: string | null; status: string }
export interface Kpi {
  id: string; client_id: string; period: string; channel: string; currency: string; spend_cents: number | null; impressions: number | null; clicks: number | null;
  sessions: number | null; leads: number | null; conversions: number | null; revenue_cents: number | null; notes: string | null; source?: string | null; synced_at?: string | null;
}
/** Una fila de KPIs con sus derivados (A.kpiDerived). */
export interface KpiRow extends Kpi { ctr_pct: number | null; cpc_cents: number | null; cpl_cents: number | null; cpa_cents: number | null; roas: number | null }
export interface KpiDraft {
  id: string | null; client_id: string; month: string; channel: string; currency: string;
  spend: string; impressions: string | number; clicks: string | number; sessions: string | number; leads: string | number; conversions: string | number; revenue: string; notes: string;
}
