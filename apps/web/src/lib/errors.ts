// Errores para mostrar: el texto del error y «falta la migración» (packages/core/src/errors.js), como missingFeature de la app de Alpine.
import { MISSING_TEXT, errorText, isMissing } from '@growthfy/core/errors.js';

export { errorText };

/** Si falta aplicar `migration` en la base, el texto para la persona (y el nombre de la migración en la consola); si no, null. */
export function missingFeature(e: unknown, migration: string): string | null {
  if (!isMissing(e)) return null;
  console.warn('Falta aplicar la migración ' + migration + ' en Supabase.');
  return MISSING_TEXT;
}
