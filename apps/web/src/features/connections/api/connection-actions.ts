// Las escrituras de Conexiones: la conexión (crear, editar, quitar, token, prueba, sincronización, asistente, inicio de sesión) y sus cuentas.
// Cada una avisa el cambio (emitChange) y lib/client.ts invalida la caché: la pantalla vuelve a leer lo guardado.
import { useMutation } from '@tanstack/react-query';
import { api } from '@growthfy/client/connections/index.js';
import { emitChange } from '@growthfy/client/runtime.js';
import { writeError } from '@growthfy/client/connections/model.js';
import { missingFeature, errorText } from '../../../lib/errors.ts';
import type { Account, AccountDraft, CheckResult, Connection, Draft } from '../types.ts';

export const MIGRATION = '20261127000100_connections.sql';
export const ASSISTANT_MIGRATION = '20261128000100_assistant_external.sql';

/** Texto para la persona: permiso o duplicado, falta la migración, o el mensaje del error. */
export const explain = (e: unknown, kind: 'connection' | 'account' = 'connection'): string =>
  (writeError(e, kind) as string | null) || missingFeature(e, MIGRATION) || errorText(e);

const changed = (...tables: string[]) => () => { for (const t of tables) emitChange(t, 'connections'); };

export const useSaveConnection = () => useMutation({
  mutationFn: (d: Draft) => (d.id ? api().updateConnection(d.id, d) : api().createConnection(d)) as Promise<Connection>,
  onSuccess: changed('connection'),
});
export const useRemoveConnection = () => useMutation({ mutationFn: (id: string) => api().removeConnection(id) as Promise<void>, onSuccess: changed('connection', 'connection_account') });
export const useSetSecret = () => useMutation({ mutationFn: ({ id, token }: { id: string; token: string }) => api().setSecret(id, token) as Promise<Connection>, onSuccess: changed('connection') });
/** Probar (servidor MCP) o «Actualizar sitios» (inicio de sesión): el servidor también puede escribir las cuentas. */
export const useTestConnection = () => useMutation({ mutationFn: (id: string) => api().test(id) as Promise<CheckResult>, onSuccess: changed('connection', 'connection_account') });
export const useSyncConnection = () => useMutation({ mutationFn: (id: string) => api().sync(id) as Promise<CheckResult>, onSuccess: changed('connection', 'kpi_snapshot') });
export const useSetAssistant = () => useMutation({
  mutationFn: ({ id, patch }: { id: string; patch: { assistant_enabled: boolean; assistant_write: boolean } }) => api().setAssistant(id, patch) as Promise<Connection>,
  onSuccess: changed('connection'),
});
/** Inicio de sesión en Google o Meta: devuelve la dirección adonde ir; en la demo, la conexión ya creada (`demo: true`). */
export const useOauthStart = () => useMutation({
  mutationFn: (provider: string) => api().oauthStart(provider) as Promise<{ url?: string; demo?: boolean; connection?: Connection }>,
  onSuccess: r => { if (r?.demo) changed('connection', 'connection_account')(); },
});
export const useAddAccount = () => useMutation({
  mutationFn: (x: AccountDraft & { connection_id: string }) => api().addAccount(x) as Promise<Account>, onSuccess: changed('connection_account'),
});
export const useSetAccountClient = () => useMutation({
  mutationFn: ({ id, clientId }: { id: string; clientId: string | null }) => api().setAccountClient(id, clientId) as Promise<Account>, onSuccess: changed('connection_account'),
});
export const useRemoveAccount = () => useMutation({ mutationFn: (id: string) => api().removeAccount(id) as Promise<void>, onSuccess: changed('connection_account') });
