// Las formas de Propuestas (packages/client/src/proposals). packages/client es JS: acá se tipan.
export type Status = 'draft' | 'sent' | 'viewed' | 'accepted' | 'rejected' | 'expired';
export type ItemKind = 'retainer' | 'one_off';

export interface Proposal {
  id: string; number: number | null; title: string; status: Exclude<Status, 'expired' | 'viewed'> | 'viewed'; currency: string; valid_until: string | null;
  deal_id: string | null; client_id: string | null; tax_pct: number | string | null; intro: string | null; terms: string | null;
  monthly_cents: number; one_off_cents: number; created_at: string; sent_at: string | null; viewed_at: string | null; accepted_at: string | null; rejected_at: string | null;
  accepted_by_name: string | null; accepted_by_email: string | null; reject_reason: string | null; converted_at?: string | null;
  duplicated_from?: string | null; superseded_at?: string | null;
}
export interface Item {
  id: string; proposal_id: string; position: number; kind: ItemKind; title: string; description: string | null; quantity: number; unit_cents: number; amount_cents: number;
  hours_minutes: number | null; rollover: string; adjust_index: string; adjust_every_months: number | null; duration_months: number | null;
}
export interface Deal {
  id: string; title: string; company_name: string | null; client_id: string | null; owner_id: string | null; stage: string; contact_name: string | null; contact_email: string | null;
  currency: string | null; value_cents: number | null; value_kind: string | null; archived_at: string | null;
}
export interface Client { id: string; name: string; currency: string | null; is_internal?: boolean; archived_at?: string | null }
export interface Person { id: string; name: string; active: boolean }
export interface Link { id: string; kind: string; proposal_id: string; token: string; label: string | null; expires_at: string | null; revoked_at: string | null; last_viewed_at: string | null; view_count: number; created_at: string }

export interface ProposalsData { proposals: Proposal[]; items: Item[]; deals: Deal[]; clients: Client[]; members: Person[]; links: Link[] }

/** Una fila de la lista: la propuesta con su estado visible, para quién es y quién es responsable. */
export interface Row extends Proposal { st: Status; party: string; prospect: boolean; owner: string }

/** Ítem del formulario: importes y horas como texto, tal cual se escriben. */
export interface FormItem {
  key: string; kind: ItemKind; title: string; description: string; qty: string; unit: string; hours: string; rollover: string; adjust_index: string; every: string | number; duration: string | number;
}
export interface Form { id: string | null; title: string; deal_id: string; client_id: string; currency: string; valid_until: string; tax_pct: number | string; intro: string; terms: string; items: FormItem[] }

export interface TotalRow { l: string; v: string; first?: boolean; strong?: boolean }
export interface Kpis { open: number; openByCurrency: { currency: string; monthly: number; one_off: number }[]; accepted: number; decided: number; acceptance_pct: number | null; avg_days: number | null; responses: number }

export interface DeleteImpact {
  can_delete: boolean; confirm_required: boolean; proposal: { id: string; number: number; title: string };
  deletes: Record<string, number> & { share_links?: number }; unlinks: Record<string, number>;
}
/** Lo que vuelve de «Marcar aceptada»: el cliente y los proyectos que se crearon. */
export interface Converted { proposal_id: string; client_id: string; project_ids: string[]; client_created: boolean }
