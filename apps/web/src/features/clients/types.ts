// Las formas de Clientes (packages/client/src/clients). packages/client es JS: acá se tipan.
export interface Client {
  id: string; name: string; legal_name: string | null; cuit: string | null; tax_condition: string; country: string; currency: string;
  status: 'onboarding' | 'active' | 'paused' | 'churned'; health: 'good' | 'watch' | 'risk'; owner_id: string | null; industry: string | null;
  website: string | null; notes: string | null; started_on: string | null; churned_on: string | null; address: string | null; foreign_tax_id: string | null;
  created_at: string; archived_at: string | null;
}
export interface Member { id: string; name: string; email?: string | null; title?: string | null; active?: boolean }
export interface Project {
  id: string; client_id: string; name: string; kind: 'retainer' | 'one_off'; status: string; currency: string; pricing: string; fee_cents?: number | null;
  hours_budget_minutes: number | null; start_on: string; end_on: string | null; archived_at: string | null;
}
export interface Fee { project_id: string; effective_on: string; fee_cents: number }
export interface Invoice {
  id: string; client_id: string; number: number | null; status: string; issue_date: string | null; due_date: string | null; currency: string;
  total_cents: number; paid_cents: number; created_at: string;
}
export interface ClientsData { clients: Client[]; members: Member[]; projects: Project[]; fees: Fee[]; invoices: Invoice[] }

export interface Money { currency: string; cents: number }
export interface Balances { open: Money[]; overdue: Money[]; openCount: number; overdueCount: number }
/** El cliente con su fee mensual y su saldo (para la lista y la ficha). */
export interface Row extends Client { fees: Money[]; bal: Balances }

export interface Contact { id: string; client_id: string; name: string; role: string | null; email: string | null; phone: string | null; whatsapp: boolean; is_primary: boolean; notes: string | null }
export interface Access { id: string; client_id: string; platform: string; account_ref: string | null; status: string; granted_on: string | null; notes: string | null }
export interface Item { id: string; client_id: string; title: string; position: number; done_at: string | null; done_by: string | null }
export interface ActivityRow { id: string; client_id: string; kind: string; body: string; happened_at: string; author_id: string | null }
export interface Detail { contacts: Contact[]; access: Access[]; items: Item[]; activity: ActivityRow[] }

/** Formulario del cliente: todo como texto. */
export interface Draft {
  name: string; legal_name: string; cuit: string; tax_condition: string; country: string; currency: string; status: Client['status']; health: Client['health'];
  owner_id: string; industry: string; website: string; notes: string; started_on: string; churned_on: string; address: string; foreign_tax_id: string;
}
export interface ContactDraft { id: string | null; client_id: string; name: string; role: string; email: string; phone: string; whatsapp: boolean; is_primary: boolean; notes: string }
export interface AccessDraft { id: string | null; client_id: string; platform: string; account_ref: string; status: string; granted_on: string; notes: string }

export interface Burn { used: number; total: number; pct: number; elapsed: number | null; pace: string; fee: number | null; rollover: number }
export interface Delivery { done: number; planned: number; pct: number; elapsed: number | null; pace: string | null; tone: string; label: string }
export interface ProfitRow {
  period: string; current: boolean; revenue: number; revenue_to_date: number; cost: number; labor: number; expenses: number; margin: number; margin_to_date: number;
  margin_pct: number | null; margin_to_date_pct: number | null; effective_rate: number | null; rate_to_date: number | null;
}
export interface Profit {
  currency: string; converted: boolean; missing: string[]; any: boolean; rows: ProfitRow[];
  closed: { revenue: number; cost: number; margin: number; margin_pct: number | null; effective_rate: number | null; minutes: number };
}
export interface Work {
  entries: unknown[]; profit: Profit | null; financeError?: unknown;
  deliverables: { id: string; project_id: string; name: string; quantity: number; position: number }[];
  logs: { id: string; deliverable_id: string; period: string; done: number }[];
}

export interface PortalLink { id: string; token: string; label: string | null; view_count: number | null; last_viewed_at: string | null; created_at: string }
export interface Strategy { client_id: string; status: string; version: number; updated_at: string; [k: string]: unknown }
export interface BrandGuide {
  empty: boolean; tone: string; colors: { name: string; hex: string }[]; fonts: { name: string; usage: string }[];
  pillars: { name: string; share_pct: number }[]; dos: string[]; donts: string[];
}

/** Qué pasa si se borra (client_delete_preview). */
export interface DeleteImpact {
  can_delete: boolean; client: { id: string; name: string; archived: boolean };
  blockers: Record<string, number>; deletes: Record<string, number>; unlinks: Record<string, number>;
}
