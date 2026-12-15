// Pinta un componente con lo mismo que le da la app: QueryClient, permisos y la sesión de una persona de la demo.
// Personas (packages/client/src/demo/db.js → DEMO_PERSONAS): m1 dirección (ve todo), m3 especialista, m5 sin montos, m6 finanzas.
import type { ReactElement } from 'react';
import { render } from '@testing-library/react';
import { QueryClientProvider } from '@tanstack/react-query';
import { PermissionsProvider } from '@growthfy/react';
import { api as sessionApi } from '@growthfy/client/session/index.js';
import { sessionView } from '@growthfy/client/session/model.js';
import { setDemoPersona } from '@growthfy/client/demo/db.js';
import { setSession, type Session } from '../lib/client.ts';
import { queryClient } from '../lib/query-client.ts';
import { SessionContext } from '../lib/session-context.ts';

/** La sesión de una persona de la demo, como la arma features/session al entrar. */
export async function demoSession(persona = 'm1', { isDev = false } = {}): Promise<Session> {
  setDemoPersona(persona);
  const session = sessionView(await sessionApi().context(), { isDev });
  setSession(session);
  return session;
}

/** render de Testing Library con los proveedores de la app y la sesión de `persona`. */
export async function renderAs(ui: ReactElement, persona = 'm1', opts: { isDev?: boolean } = {}) {
  const session = await demoSession(persona, opts);
  // El QueryClient de la app, vacío: lib/client.ts lo invalida después de cada escritura (emitChange), como en la app.
  queryClient.clear();
  const result = render(
    <QueryClientProvider client={queryClient}>
      <PermissionsProvider has={session.has}>
        <SessionContext.Provider value={session}>{ui}</SessionContext.Provider>
      </PermissionsProvider>
    </QueryClientProvider>,
  );
  return { ...result, session, queryClient };
}
