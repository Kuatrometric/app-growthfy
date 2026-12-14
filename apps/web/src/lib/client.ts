// Conecta packages/client con esta app: base, demo, config, sesión y aviso de cambios (packages/client/src/runtime.js).
// Se importa una vez, antes de usar cualquier api(). La sesión la deja features/session cuando entra alguien.
import { createClient } from '@supabase/supabase-js';
import { configureClient } from '@growthfy/client/runtime.js';
import { sessionView } from '@growthfy/client/session/model.js';
import { cfg, demo } from './env.ts';
import { db } from './supabase.ts';
import { queryClient } from './query-client.ts';

export type Session = ReturnType<typeof sessionView>;

let current: Session | null = null;

/** Deja la sesión que leen los dominios con app() (o null al salir). */
export function setSession(session: Session | null): void { current = session; }

configureClient({
  db, demo, cfg,
  origin: location.origin,
  appUrl: location.origin + location.pathname,
  supabase: { createClient },
  session: () => {
    if (!current) throw new Error('Todavía no hay sesión');
    return current;
  },
  // Una escritura invalida todo lo leído: las claves de las features no siguen el nombre de las tablas.
  onChange: () => { void queryClient.invalidateQueries(); },
});
