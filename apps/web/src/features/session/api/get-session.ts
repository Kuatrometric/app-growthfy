// La sesión: quién entró, de qué agencia y con qué permisos. Una sola consulta (['session']) que todo lo demás espera.
// Demo: la persona de la base en memoria. Real: la sesión guardada de Supabase y current_context (packages/client/src/session).
import { queryOptions, useQuery } from '@tanstack/react-query';
import { api as sessionApi } from '@growthfy/client/session/index.js';
import { sessionView } from '@growthfy/client/session/model.js';
import { cfg, demo } from '../../../lib/env.ts';
import { db } from '../../../lib/supabase.ts';
import { setSession, type Session } from '../../../lib/client.ts';

export const sessionKey = ['session'] as const;

/** null = nadie entró todavía (hay que mostrar el login). */
export async function getSession(): Promise<Session | null> {
  if (!demo) {
    if (!db) return null;
    const { data } = await db.auth.getSession();
    if (!data.session) { setSession(null); return null; }
  }
  const session = sessionView(await sessionApi().context(), { timezone: cfg.TIMEZONE });
  setSession(session);
  return session;
}

export const sessionQueryOptions = () => queryOptions({ queryKey: sessionKey, queryFn: getSession, staleTime: Infinity, retry: false });

export const useSession = () => useQuery(sessionQueryOptions());
