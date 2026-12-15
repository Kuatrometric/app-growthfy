// Las formas de Conexiones (packages/client/src/connections y packages/connectors/src/connections.js). Son JS: acá se tipan.
export interface Tool { name: string; description?: string; read_only?: boolean }
export interface Connection {
  id: string; provider: string; name: string; endpoint_url: string | null; slug?: string;
  assistant_enabled?: boolean; assistant_write?: boolean; tools?: Tool[] | null;
  secret_set_at: string | null; secret_hint?: string | null; secret_expires_at?: string | null;
  last_check_at: string | null; last_check_ok: boolean | null; last_check_message: string | null;
  last_sync_at?: string | null; last_sync_ok?: boolean | null; last_sync_message?: string | null; account_label?: string | null;
}
export interface Account { id: string; connection_id: string; external_id: string; name: string | null; client_id: string | null }
export interface ClientRef { id: string; name: string; is_internal: boolean; archived_at: string | null }
export interface ConnectionsData { connections: Connection[]; accounts: Account[]; clients: ClientRef[] }

export interface Provider { id: string; label: string; icon: string; hint: string; available: boolean; auth: 'token' | 'oauth'; accountLabel: string; accountHint: string }
export type Status = 'needs_secret' | 'untested' | 'ok' | 'error';
export interface Summary {
  status: Status; statusText: string; tone: string; provider: string; accounts: number; unassigned: number; oauth: boolean;
  account: string; host: string; tools: number; counts: string; assistant: string; sync: string; syncAt: string | null;
}
export interface ToolRow { name: string; description: string; readOnly: boolean; offered: boolean; why: string; reason: string; aiName: string | null }
export interface Draft { id: string | null; provider: string; name: string; endpoint_url: string }
export interface AccountDraft { external_id: string; name: string; client_id: string }
export interface GoogleBack { result: 'ok' | 'cancelada' | 'error'; id: string | null; via?: 'meta' }
export interface CheckResult { ok: boolean; message: string; connection?: Connection }

/** Los textos de un proveedor (providerText de packages/client/src/connections/model.js). */
export interface ProviderText {
  brand: string; accountTitle: string; connectWith: string; opening: string; one: string; many: string; service: string;
  title: string; none: string; count: (n: number) => string;
  assignment: (unassigned: number, total: number) => string; listHelp: string; listEmpty: string; listOff: string;
  connectFirst: string; connectToRead: string; refresh: string; refreshed: string; refreshFailed: string; noAssigned: string;
  reconnectHelp: string; dataHelp: string; clientOf: (name: string) => string; removeLabel: (name: string) => string; removeTitle: string;
  removed: string; deleteText: (n: number) => string; connected: (total: number, unassigned: number) => string; connectLabel: string;
}
