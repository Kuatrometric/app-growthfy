// Las formas de Gastos (contrato: docs/DATA-MODEL.md → expense, fx_rate). packages/client es JS: acá se tipan.
export interface Expense {
  id: string;
  kind: string;
  description: string;
  supplier: string | null;
  date: string;
  amount_cents: number;
  currency: string;
  fx_rate: number | null;
  client_id: string | null;
  project_id: string | null;
  pass_through: boolean;
  rebillable: boolean;
  invoice_id: string | null;
  created_at?: string;
}
export interface ClientRef { id: string; name: string; is_internal?: boolean; archived_at: string | null }
export interface ProjectRef { id: string; client_id: string; name: string; archived_at: string | null }
export interface InvoiceRef { id: string; number: number | null; status: string }
export interface Rate { currency: string; on_date: string; rate: number }
export interface ExpensesData { expenses: Expense[]; clients: ClientRef[]; projects: ProjectRef[]; rates: Rate[]; invoices: InvoiceRef[] }

/** El borrador del panel: importe y cambio como los escribe la persona. */
export interface ExpenseDraft {
  id: string | null;
  kind: string;
  description: string;
  supplier: string;
  date: string;
  amount: string;
  currency: string;
  fx: string;
  fxTouched: boolean;
  client_id: string;
  project_id: string;
  pass_through: boolean;
  rebillable: boolean;
  invoice_id: string | null;
  kindTouched: boolean;
}

export interface ExpenseFilters { month: string; q: string; kind: string; client: string; project: string; pass: string }
