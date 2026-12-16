// Textos y permisos de Clientes que dependen de la sesión y del idioma: los usan la lista y la ficha.
// Las mismas reglas que los getters de apps/app/features/clients/clients.js; los cálculos son de packages/client/src/clients/model.js.
import { useMemo, type CSSProperties } from 'react';
import { avatarHue, personInitials } from '@growthfy/core/brand.js';
import { LABELS } from '@growthfy/core/labels.js';
import * as A from '@growthfy/core/agency.js';
import { FEES, MANAGE, PORTAL, balances, isClientAdmin, monthlyFees } from '@growthfy/client/clients/model.js';
import { moduleOn } from '@growthfy/client/session/model.js';
import { useFormat } from '../../../lib/format.ts';
import { screenLink } from '../../../lib/screens.ts';
import { demo } from '../../../lib/env.ts';
import { useCurrentSession } from '../../../lib/session-context.ts';
import type { Client, ClientsData, Money, Row } from '../types.ts';

/** Texto de un valor de la base: lbl('clientStatus', 'active') → «Activo». */
export const lbl = (group: string, value: string | null | undefined) => (LABELS as Record<string, Record<string, string>>)[group]?.[value ?? ''] ?? value ?? '';

/** Tono del avatar o de la marca del cliente (packages/core/src/brand.js → avatarHue). */
export const hueStyle = (id: string | null | undefined) => ({ '--h': avatarHue(id || 'nuevo') }) as CSSProperties;
export const initials = (name: string | null | undefined) => personInitials(name || '') as string;

export function useClientsView(data: ClientsData | undefined) {
  const session = useCurrentSession();
  const { fmt } = useFormat();
  return useMemo(() => {
    const has = (p: string) => session.has(p) as boolean;
    const today = session.today as string, period = A.periodOf(today) as string;
    const me = session.me as { id?: string } | null;
    const settings = session.settings as { alert_config?: Record<string, number> } | null;
    const alertCfg = settings?.alert_config ?? {};
    const grace = alertCfg.invoice_overdue_grace_days || 0;
    const members = data?.members ?? [], projects = data?.projects ?? [], fees = data?.fees ?? [], invoices = data?.invoices ?? [];
    const canManage = has(MANAGE);
    const perms = {
      canManage, canPortal: has(PORTAL) || canManage, canAdmin: isClientAdmin(has) as boolean,
      canBilling: has('facturacion:view'), canInvoice: has('facturacion:manage'), canFinance: has('finanzas:view'), canFees: has(FEES),
      canProjects: has('proyectos:view'), canNewProject: has('proyectos:manage'), canReports: has('reportes:view'),
      canStrategy: moduleOn(session.settings, 'strategy') && (has('clientes:view') || has('contenidos:view')),
      canStrategyEdit: has('clientes:manage') || has('contenidos:manage'),
    };
    const memberName = (id: string | null | undefined) => (id && members.find(m => m.id === id)?.name) || '';
    const decorate = (c: Client): Row => ({ ...c, fees: monthlyFees(projects, c.id, period, fees) as Money[], bal: balances(invoices, c.id, today, grace) as Row['bal'] });
    const moneyText = (list: Money[] | undefined, short = true) => (list?.length ? list.map(m => (short ? fmt.fmtCentsShort(m.cents, m.currency) : fmt.fmtCents(m.cents, m.currency))).join(' + ') : '—');
    const persona = demo ? me?.id ?? '' : '';
    const link = (id: string, opts?: Parameters<typeof screenLink>[2]) => screenLink(id, persona, opts);
    return { session, fmt, today, period, me, alertCfg, grace, hoursOn: session.hoursOn as boolean, persona, ...perms, memberName, decorate, moneyText, link };
  }, [session, fmt, data]);
}
export type ClientsView = ReturnType<typeof useClientsView>;
