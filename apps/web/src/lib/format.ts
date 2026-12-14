// Idioma, moneda y zona horaria de la agencia (su configuración, o la de /config.js) y los formateadores de @growthfy/core.
import { useMemo } from 'react';
import { createFormat } from '@growthfy/core/format.js';
import { cfg } from './env.ts';
import type { Session } from './client.ts';
import { useCurrentSession } from './session-context.ts';

export interface AgencyConfig { locale: string; currency: string; reportCurrency: string; timezone: string }
export type Format = ReturnType<typeof createFormat>;

/** Lo mismo que applySettings en la app de Alpine: lo de la agencia gana a lo de /config.js. */
export function agencyConfig(session: Session | null): AgencyConfig {
  const s = (session?.settings ?? {}) as { locale?: string; currency?: string; report_currency?: string; timezone?: string };
  const currency = s.currency || cfg.CURRENCY || 'ARS';
  return {
    locale: s.locale || cfg.LOCALE || 'es-AR',
    currency,
    reportCurrency: s.report_currency || cfg.REPORT_CURRENCY || currency,
    timezone: s.timezone || cfg.TIMEZONE || 'America/Argentina/Buenos_Aires',
  };
}

/** Configuración de la agencia y sus formateadores (fmtCents, fmtShort, plural, figParts…). */
export function useFormat(): AgencyConfig & { fmt: Format } {
  const session = useCurrentSession();
  return useMemo(() => {
    const config = agencyConfig(session);
    return { ...config, fmt: createFormat(config) };
  }, [session]);
}
