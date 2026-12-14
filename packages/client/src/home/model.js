// home: reglas, textos y datos que comparten la pantalla (apps/app/features/home/) y la demo. Sin red.
import * as A from '../../../core/src/agency.js';
import { app } from '../../../ui/src/core.js';

// ================================================================ cálculos puros (sin DOM)
/** Porcentaje con un decimal; null si no hay base (∞, NaN o null). */
export const r1 = v => (v == null || !Number.isFinite(v) ? null : Math.round(v * 10) / 10);

const RISK = { over: 2, warn: 1, ok: 0 };

/** Más riesgosos primero: ritmo (over > warn > ok) y, dentro del mismo ritmo, cuánto se adelanta el consumo al mes transcurrido. */
export const byRisk = (a, b) => (RISK[b.pace] ?? 0) - (RISK[a.pace] ?? 0)
  || ((b.burn_pct ?? 999) - (b.elapsed_pct ?? 0)) - ((a.burn_pct ?? 999) - (a.elapsed_pct ?? 0));

/**
 * Retainers activos en `month` (sin clientes internos), con su consumo, más riesgosos primero.
 * data: { clients, projects, project_fee, time_entry } (los nombres de packages/client/src/demo/seed.js).
 */
export function buildRetainers(data, month, { today, config = {} } = {}) {
  const clients = new Map((data.clients || []).map(c => [c.id, c]));
  const entries = data.time_entry || [], fees = data.project_fee || [];
  const warnPct = config.burn_warn_pct ?? 80, critPct = config.burn_crit_pct ?? 100;
  return (data.projects || [])
    .filter(p => p.kind === 'retainer' && p.status === 'active' && !p.archived_at && !clients.get(p.client_id)?.is_internal && !clients.get(p.client_id)?.archived_at && A.retainerRunsIn(p, month))
    .map(p => {
      const r = A.retainerPeriod(p, month, entries, { today, fees, warnPct, critPct });
      return { project_id: p.id, client_id: p.client_id, name: p.name, client_name: clients.get(p.client_id)?.name || '', owner_id: p.owner_id ?? null, co_owner_id: p.co_owner_id ?? null,
        period: month, fee_cents: r.fee_cents, currency: p.currency, included: r.included, rollover_in: r.rollover_in, available: r.available, used: r.used,
        burn_pct: r1(r.burn_pct), elapsed_pct: r1(r.elapsed_pct), pace: r.pace };
    })
    .sort(byRisk);
}

/** Lunes y domingo de la semana de `today`. */
export function weekOf(today) {
  const dow = new Date(A.dayNum(today) * 864e5).getUTCDay(), from = A.addDays(today, -((dow + 6) % 7));
  return { from, to: A.addDays(from, 6) };
}

// ================================================================ datos
export const alertConfig = () => ({ ...(app().settings?.alert_config || {}) });
