// reports: reglas, textos y datos que comparten la pantalla (apps/app/features/reports/) y la demo. Sin red.
import { LABELS, cfg } from '../../../ui/src/core.js';
import { demoDb } from '../demo/db.js';

// ================================================================ cálculos puros (sin DOM)
/** Porcentaje con un decimal; null si no hay base (∞, NaN o null). */
export const r1 = v => (v == null || !Number.isFinite(v) ? null : Math.round(v * 10) / 10);

export const KPI_CHANNELS = Object.keys(LABELS.kpiChannel);

// ================================================================ datos
export const reportCurrency = () => cfg.REPORT_CURRENCY || demoDb.settings.report_currency || 'USD';

export const dupMsg = 'Ya hay KPIs de ese canal para ese mes. Editá ese registro en lugar de crear otro.';
