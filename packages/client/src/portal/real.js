// portal: implementación real. RPC portal_get / portal_act con la clave pública (anon), sin sesión. Misma interfaz que ./demo.js
// (lo vigila tests/client-contract.test.mjs). Necesita supabase-js (UMD) cargado antes: lo carga apps/portal/js/main.js.
import { GENERIC_ERROR } from './model.js';

const cfg = (typeof window !== 'undefined' && window.APP_CONFIG) || {};
let client = null;
const rpc = async (fn, args) => {
  if (!client) {
    if (!cfg.SUPABASE_URL || !cfg.SUPABASE_ANON_KEY || !window.supabase) throw new Error('Este portal todavía no está disponible. Avisale a la agencia.');
    // Cliente propio, sin sesión: el portal siempre llama como anon aunque en este navegador haya alguien de la agencia logueado.
    client = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: 'gf-portal' } });
  }
  const { data, error } = await client.rpc(fn, args);
  if (error) { const e = new Error(error.message || GENERIC_ERROR); e.code = error.code; throw e; }
  return data;
};

export const realApi = {
  get: token => rpc('portal_get', { p_token: token }),
  act: (token, action, payload) => rpc('portal_act', { p_token: token, p_action: action, p_payload: payload }),
};
