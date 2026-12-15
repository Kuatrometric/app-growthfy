// Las formas de Oportunidades (packages/client/src/crm). packages/client es JS: acá se tipan.
export type Stage = 'lead' | 'qualified' | 'proposal' | 'negotiation' | 'won' | 'lost';

export interface Deal {
  id: string; title: string; client_id: string | null; company_name: string | null; contact_name: string | null; contact_email: string | null; contact_phone: string | null;
  source: string; stage: Stage; position: number; value_cents: number; currency: string; value_kind: 'monthly' | 'one_off'; probability: number;
  expected_close_on: string | null; owner_id: string | null; notes: string | null; created_at: string; last_activity_at: string | null;
  won_at: string | null; lost_at: string | null; lost_reason: string | null; archived_at: string | null;
}
export interface Member { id: string; name: string; title?: string | null; active?: boolean }
export interface Client { id: string; name: string; currency: string | null; archived_at: string | null }
export interface Proposal {
  id: string; number: number | null; title: string | null; status: string; currency: string; deal_id: string | null; valid_until: string | null;
  monthly_cents: number; one_off_cents: number; created_at: string; sent_at?: string | null; viewed_at?: string | null;
}
export interface Rate { currency: string; on_date: string; rate: number }
export interface CrmData { deals: Deal[]; members: Member[]; clients: Client[]; proposals: Proposal[]; rates: Rate[] }

export interface Activity { id: string; deal_id: string; kind: string; body: string; happened_at: string; author_id: string | null }

/** Formulario de la oportunidad: el valor y la probabilidad como se escriben. */
export interface Draft {
  title: string; client_id: string; company_name: string; contact_name: string; contact_email: string; contact_phone: string; source: string; stage: Stage;
  value: string; currency: string; value_kind: 'monthly' | 'one_off'; probability: number | string; expected_close_on: string; owner_id: string; notes: string;
}
export interface Filters { q: string; owner: string; source: string; kind: string; archived: boolean }

export interface Kpis {
  open_count: number; open_monthly_cents: number; open_one_off_cents: number; weighted_monthly_cents: number; weighted_one_off_cents: number;
  won_month_monthly_cents: number; won_month_one_off_cents: number; won_month_count: number; win_rate_pct: number | null; won_90: number; closed_90: number;
  avg_days_to_close: number | null; window_days: number; window_from: string; missing_fx: boolean; open_approx: boolean; won_month_approx: boolean;
}
export interface ColStats { count: number; monthly_cents: number; one_off_cents: number; weighted_monthly_cents: number | null; weighted_one_off_cents: number | null; approx: boolean; missing_fx: boolean }
export interface ValueDiff { proposal: Proposal; value_cents: number; value_kind: 'monthly' | 'one_off'; currency: string; monthly_cents: number; one_off_cents: number; drops_one_off: boolean }

/** Qué pasa si se borra (deal_delete_preview). */
export interface DeleteImpact {
  can_delete: boolean; confirm_required: boolean; deal: { id: string; title: string; archived: boolean };
  deletes: Record<string, number>; unlinks: Record<string, number>;
}
