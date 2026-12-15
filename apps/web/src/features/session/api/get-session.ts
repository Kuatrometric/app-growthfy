// La sesión: quién entró, de qué agencia y con qué permisos. Una sola consulta (['session']) que todo lo demás espera.
// Demo: la persona de la base en memoria. Real: la sesión guardada de Supabase y current_context (packages/client/src/session).
import { queryOptions, useQuery } from '@tanstack/react-query';
import { api as sessionApi } from '@growthfy/client/session/index.js';
import { sessionView } from '@growthfy/client/session/model.js';
import { DEMO_PERSONAS, setDemoPersona } from '@growthfy/client/demo/db.js';
import { setLogging } from '@growthfy/ui/devlog.js';
import { cfg, demo, demoPersona } from '../../../lib/env.ts';
import { db } from '../../../lib/supabase.ts';
import { setSession, type Session } from '../../../lib/client.ts';

export const sessionKey = ['session'] as const;

/** null = nadie entró todavía (hay que mostrar el login). */
export async function getSession(): Promise<Session | null> {
  const persona = demoPersona();
  if (demo && persona && DEMO_PERSONAS.some((p: { id: string }) => p.id === persona)) setDemoPersona(persona);
  if (!demo) {
    if (!db) return null;
    const { data } = await db.auth.getSession();
    if (!data.session) { setSession(null); return null; }
  }
  const [ctx, isDev] = await Promise.all([sessionApi().context(), (sessionApi().isDeveloper() as Promise<boolean>).catch(() => false)]);   // sin la migración de la consola, nadie es desarrollador
  const session = sessionView(ctx, { timezone: cfg.TIMEZONE, isDev });
  setSession(session);
  setLogging(true);   // con sesión, los errores van a la consola de desarrollo (en la demo no sale nada)
  return session;
}

export const sessionQueryOptions = () => queryOptions({ queryKey: sessionKey, queryFn: getSession, staleTime: Infinity, retry: false });

export const useSession = () => useQuery(sessionQueryOptions());
