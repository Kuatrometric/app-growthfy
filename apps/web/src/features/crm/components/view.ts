// Textos de Oportunidades que dependen del idioma y la moneda de la agencia: los usan el tablero, la lista y el panel.
// Las mismas reglas que los getters de apps/app/features/crm/crm.js; los cálculos son de packages/client/src/crm/model.js.
import { useMemo } from 'react';
import { LABELS } from '@growthfy/core/labels.js';
import * as A from '@growthfy/core/agency.js';
import { idleDays, isCloseOverdue, isStale, parseLostReason } from '@growthfy/client/crm/model.js';
import { useFormat } from '../../../lib/format.ts';
import type { CrmData, Deal } from '../types.ts';

export const STAGE_LABEL = LABELS.dealStage as Record<string, string>;
export const SOURCE_LABEL = LABELS.dealSource as Record<string, string>;
export const REASON_LABEL = LABELS.lostReason as Record<string, string>;
export const ACT_LABEL = LABELS.activityKind as Record<string, string>;
export const PROPOSAL_LABEL = LABELS.proposalStatus as Record<string, string>;
export const ACT_ICON: Record<string, string> = { note: 'pencil', call: 'phone', meeting: 'users', email: 'mail', whatsapp: 'message' };
export const PROP_CLASS: Record<string, string> = { draft: 'muted', sent: '', viewed: 'accent', accepted: 'ok', rejected: 'bad', expired: 'warn' };


export function useCrmView(data: CrmData | undefined, today: string) {
  const { fmt, currency: base, reportCurrency } = useFormat();
  return useMemo(() => {
    const members = data?.members ?? [], clients = data?.clients ?? [], rates = data?.rates ?? [];
    const memberName = (id: string | null | undefined) => (id && members.find(m => m.id === id)?.name) || '';
    const clientName = (id: string | null | undefined) => (id && clients.find(c => c.id === id)?.name) || '';
    const who = (d: Deal) => (d.client_id && clientName(d.client_id)) || d.company_name || '';
    const valueText = (d: Deal) => fmt.fmtCentsShort(d.value_cents, d.currency) as string;
    const valueFull = (d: Deal) => valueText(d) + (d.value_kind === 'monthly' ? '/mes' : ' única vez');
    /** «US$ 1.800/mes» y «US$ 6.500 única vez» como dos cifras (los que valen 0 no van; si los dos son 0, «US$ 0»). */
    const parts = (monthly: number | null | undefined, oneOff: number | null | undefined, cur = reportCurrency) => {
      const out: string[] = [];
      if (monthly) out.push(fmt.fmtCentsShort(monthly, cur) + '/mes');
      if (oneOff) out.push(fmt.fmtCentsShort(oneOff, cur) + ' única vez');
      return out.length ? out : [fmt.fmtCentsShort(0, cur) as string];
    };
    const approxParts = (monthly: number, oneOff: number, approx: boolean) => { const out = parts(monthly, oneOff); if (approx) out[0] = '≈ ' + out[0]; return out; };
    const fx = { rates, base, today };
    const conv = (d: Deal) => A.convert(Number(d.value_cents) || 0, d.currency, reportCurrency, { rates, date: today, base }) as number | null;
    const overdue = (d: Deal) => isCloseOverdue(d, today) as boolean;
    const closeText = (d: Deal) => {
      if (d.stage === 'won') return d.won_at ? 'Ganada ' + fmt.fmtShort(fmt.dayIn(d.won_at)) : 'Ganada';
      if (d.stage === 'lost') return d.lost_at ? 'Perdida ' + fmt.fmtShort(fmt.dayIn(d.lost_at)) : 'Perdida';
      if (!d.expected_close_on) return '';
      if (overdue(d)) return 'Venció hace ' + fmt.plural(A.dayNum(today) - A.dayNum(d.expected_close_on), 'día', 'días');
      return 'Cierra ' + fmt.fmtShort(d.expected_close_on);
    };
    const idle = (d: Deal) => idleDays(d, today) as number;
    const stale = (d: Deal) => isStale(d, today) as boolean;
    const lostLabel = (d: Deal) => (parseLostReason(d.lost_reason) as { label: string }).label;
    const cardLabel = (d: Deal) => [d.title, who(d), STAGE_LABEL[d.stage], valueFull(d), d.probability + ' %', closeText(d),
      stale(d) ? 'Sin actividad hace ' + idle(d) + ' días' : ''].filter(Boolean).join('. ');
    return { fmt, currency: reportCurrency, base, fx, memberName, clientName, who, valueText, valueFull, parts, approxParts, conv, overdue, closeText, idle, stale, lostLabel, cardLabel };
  }, [data, today, fmt, base, reportCurrency]);
}
export type CrmView = ReturnType<typeof useCrmView>;
