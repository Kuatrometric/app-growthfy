// Errores de la base: funciones puras que comparten la app (core.js) y las páginas que no la cargan.

/** Códigos de PostgREST/Postgres cuando falta una función (PGRST202, 42883) o una tabla (PGRST205, 42P01): la migración no está aplicada. */
export const MISSING_CODES = ['PGRST202', '42883', 'PGRST205', '42P01'];
export const isMissing = e => MISSING_CODES.includes(e?.code);

/** Devuelve `data` o lanza el error de Supabase, para encadenar con await. */
export const check = ({ data, error }) => { if (error) throw error; return data; };

/**
 * Error de una Edge Function (`db.functions.invoke`) → { message, status }. message es lo que respondió la función; si no respondió nada
 * y da 404, cómo desplegarla; si no, null (el llamador elige su texto). Async: el cuerpo de la respuesta se lee una sola vez.
 */
export async function functionError(error, name) {
  const status = error?.context?.status;
  let body = null; try { body = (await error?.context?.json?.())?.error || null; } catch (_) { /* sin detalle */ }
  if (body) return { message: body, status };
  if (status === 404) return { message: `Falta desplegar la función ${name} en Supabase (ver apps/api/supabase/functions/README.md).`, status };
  return { message: null, status };
}

/** Error de permisos de la base (RLS o 42501). */
export const isDenied = e => e?.code === '42501' || /row-level security|permission denied/i.test(e?.message || '');
