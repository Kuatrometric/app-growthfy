// Las formas de la consola de desarrollo (packages/client/src/dev). packages/client es JS: acá se tipan.
export interface LogEntry { at?: string; level: string; source?: string; message: string; page?: string | null }
export interface Report {
  id: string; created_at: string; updated_at?: string; reporter_name: string | null; reporter_email: string | null; tenant_name: string | null; page: string | null;
  status: string; dev_note: string | null; message: string; auth_user_id?: string | null; context?: Record<string, any> & { errors?: LogEntry[]; module?: string };
}
export interface Log {
  id: number | string; created_at: string; level: string; source: string; message: string; page: string | null; user_name: string | null; tenant_name: string | null;
  auth_user_id?: string | null; detail?: unknown;
}
export interface DevData { reports: Report[]; logs: Log[] }
