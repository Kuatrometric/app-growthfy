// La sesión para cualquier feature: features/session la deja en el contexto (SessionGate) y el resto la lee con useCurrentSession.
// Vive en lib/ porque una feature no importa de otra.
import { createContext, useContext } from 'react';
import type { Session } from './client.ts';

export const SessionContext = createContext<Session | null>(null);

/** La sesión de quien está adentro. Solo se usa debajo de SessionGate, que no pinta nada sin sesión. */
export function useCurrentSession(): Session {
  const session = useContext(SessionContext);
  if (!session) throw new Error('useCurrentSession se usa debajo de SessionGate');
  return session;
}
