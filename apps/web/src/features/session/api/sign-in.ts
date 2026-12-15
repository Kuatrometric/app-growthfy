// Entrar y salir con email y contraseña (Supabase Auth). Después de cada uno se vuelve a leer la sesión y se tira la caché de datos.
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { setLogging } from '@growthfy/ui/devlog.js';
import { db } from '../../../lib/supabase.ts';
import { setSession } from '../../../lib/client.ts';
import { sessionKey } from './get-session.ts';

export interface Credentials { email: string; password: string }

/** Texto para la persona a partir del error de Supabase Auth. */
export function signInMessage(error: unknown): string {
  const text = error instanceof Error ? error.message : String(error);
  if (/invalid login credentials/i.test(text)) return 'El email o la contraseña no coinciden.';
  if (/email not confirmed/i.test(text)) return 'Falta confirmar el email: buscá el correo de Growthfy en tu bandeja.';
  if (/fetch|network/i.test(text)) return 'No hay conexión con el servidor. Revisá internet y volvé a intentar.';
  return 'No se pudo entrar: ' + text;
}

export function useSignIn() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ email, password }: Credentials) => {
      if (!db) throw new Error('No hay base de datos conectada');
      const { error } = await db.auth.signInWithPassword({ email: email.trim(), password });
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: sessionKey }),
  });
}

export function useSignOut() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => { if (db) await db.auth.signOut(); },
    onSuccess: () => {
      setSession(null);
      setLogging(false);
      queryClient.clear();   // los datos eran de esa persona: no quedan en memoria
    },
  });
}
