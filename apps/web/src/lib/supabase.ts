// El cliente de Supabase con la clave pública (anon). En la demo o sin backend no se crea: packages/client usa la base en memoria.
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { cfg, demo, hasBackend } from './env.ts';

export const db: SupabaseClient | null = !demo && hasBackend ? createClient(cfg.SUPABASE_URL!, cfg.SUPABASE_ANON_KEY!) : null;
