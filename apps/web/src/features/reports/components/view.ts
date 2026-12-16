// Lo que pinta Reportes, armado una vez: permisos, pestañas, rango, las lecturas y los formatos que comparten las pestañas.
// Las mismas reglas que reportsPage() de apps/app/features/reports/reports.js (packages/client/src/reports/model.js).
import { useState } from 'react';
import * as A from '@growthfy/core/agency.js';
import { cap } from '@growthfy/core/text.js';
import { LABELS } from '@growthfy/core/labels.js';
import { HINTS, PRESETS, TABS, dealBreakdowns, fmtMonth, kpiReport, rangeFor, reportCurrency, reportTabIds } from '@growthfy/client/reports/model.js';
import { demoDb } from '@growthfy/client/demo/db.js';
import { demo } from '../../../lib/env.ts';
import { errorText, missingFeature } from '../../../lib/errors.ts';
import { useFormat } from '../../../lib/format.ts';
import { canOpenScreen, screenLink } from '../../../lib/screens.ts';
import { useCurrentSession } from '../../../lib/session-context.ts';
import { useDeals, useKpiClients, useKpis, useRates, useReports } from '../api/get-reports.ts';
import type { Deal, KpiClient, KpiRow, Rate, ReportMonth } from '../types.ts';

export type ReportsView = ReturnType<typeof useReportsView>;
export type Preset = '6m' | '12m' | 'ytd' | 'custom';
const TAB_KEY = 'gf.reports.tab';

const labels = LABELS as Record<string, Record<string, string>>;
export const lbl = (group: string, key: string) => labels[group]?.[key] ?? key;

export function useReportsView({ tab: wantedTab, kpiClient: wantedClient }: { tab?: string; kpiClient?: string }) {
  const session = useCurrentSession();
  const { fmt, locale, currency: base } = useFormat();
  const has = session.has;
  const today = session.today as string;
  const hoursOn = session.hoursOn !== false;
  const canFin = has('finanzas:view'), canSales = canFin && has('crm:view'), canKpi = has('reportes:view'), canKpiManage = has('clientes:manage');
  const canOpen = (id: string) => canOpenScreen(session, id);
  const link = (id: string, opts?: Parameters<typeof screenLink>[2]) => screenLink(id, session.me.id, opts);

  // ---- pestañas
  const tabIds = reportTabIds({ fin: canFin, sales: canSales, kpi: canKpi, hours: hoursOn }) as string[];
  const tabs = (TABS as { id: string; label: string; icon: string }[]).filter(t => tabIds.includes(t.id));
  const [tabPick, setTabPick] = useState(() => { if (wantedTab) return wantedTab; try { return localStorage.getItem(TAB_KEY) || 'revenue'; } catch { return 'revenue'; } });
  const activeTab = tabIds.includes(tabPick) ? tabPick : tabIds[0] ?? '';
  const setTab = (id: string) => { setTabPick(id); try { localStorage.setItem(TAB_KEY, id); } catch { /* nada */ } };

  // ---- rango
  const [preset, setPresetState] = useState<Preset>('6m');
  const [custom, setCustom] = useState({ from: '', to: '' });
  const range = rangeFor(preset, today, custom) as { from: string; to: string };
  const setPreset = (id: Preset) => {
    if (id === 'custom' && !custom.from) setCustom({ from: range.from.slice(0, 7), to: range.to.slice(0, 7) });
    setPresetState(id);
  };
  const setCustomPart = (k: 'from' | 'to', v: string) => { if (/^\d{4}-\d{2}$/.test(v || '')) setCustom(c => ({ ...c, [k]: v })); };
  const fm = (p: string, opts: Intl.DateTimeFormatOptions) => fmtMonth(p, opts, locale) as string;
  const rangeLabel = range.from === range.to ? cap(fm(range.from, { month: 'long', year: 'numeric' })) as string
    : cap(fm(range.from, { month: 'short', year: 'numeric' })) + ' – ' + fm(range.to, { month: 'short', year: 'numeric' });

  // ---- lecturas
  const rep = useReports(range.from, range.to, canFin);
  const needRates = canSales || canKpi;
  const rates = useRates(needRates);
  const deals = useDeals(canSales);
  const kpiClients = useKpiClients(canKpi && activeTab === 'kpis');
  const clients = kpiClients.data ?? [];
  const [kpiPick, setKpiPick] = useState(wantedClient ?? '');
  const kpiClientId = clients.some(c => c.id === kpiPick) ? kpiPick : defaultKpiClient(clients);
  const kpis = useKpis(activeTab === 'kpis' ? kpiClientId : '');
  const [kpiChannel, setKpiChannel] = useState('');
  const setKpiClient = (id: string) => { if (id !== kpiClientId) { setKpiPick(id); setKpiChannel(''); } };

  const d = rep.data ?? null;
  const months: ReportMonth[] = d?.months ?? [];
  const cur = d?.currency || (session.settings as { report_currency?: string } | null)?.report_currency || reportCurrency() as string;
  const rateList: Rate[] = rates.data ?? [];

  // ---- formatos
  const money = (c: number | null | undefined, c2 = cur) => (c == null ? '—' : fmt.fmtCentsShort(c, c2) as string);
  const signed = (c: number | null | undefined, c2 = cur) => (c == null ? '—' : (c > 0 ? '+' : c < 0 ? '−' : '') + fmt.fmtCentsShort(Math.abs(c), c2));
  const sign = (c: number) => (c > 0 ? '+' : c < 0 ? '−' : '');
  const signed0 = (c: number | null | undefined) => (c != null && c < 0 ? signed(c) : money(c));
  const pctOr = (v: number | null | undefined, max = 1) => (v == null ? '—' : fmt.pctText(v, max) as string);
  const hrs = (min: number) => fmt.hoursText(min, 0) as string;
  const hrs1 = (min: number) => fmt.hoursText(min, min && Math.abs(min) < 600 ? 1 : 0) as string;
  const mLong = (p: string) => cap(fm(p, { month: 'long', year: 'numeric' })) as string;
  const mName = (p: string) => fm(p, { month: 'long', year: 'numeric' }).replace(' de ', ' ');
  const mMonth = (p: string) => fm(p, { month: 'long' });
  const mMonthCap = (p: string) => cap(fm(p, { month: 'long' })) as string;
  const mMed = (p: string) => cap(fm(p, { month: 'short', year: 'numeric' })) as string;
  const cats = (list: { period: string }[], year = true) => list.map((x, i) => fm(x.period, { month: 'short' }) + (year && x.period.endsWith('-01-01') && i > 0 ? ' ' + x.period.slice(2, 4) : ''));
  /** Monto de eje: «US$ 8k», «−US$ 1,2k». */
  const compact = (v: number, c2 = cur) => {
    const [pre, , post] = fmt.figParts(fmt.fmtCentsShort(Math.abs(v), c2)) as string[];
    let n: string;
    try { n = new Intl.NumberFormat(locale, { notation: 'compact', maximumFractionDigits: 1 }).format(Math.abs(v) / 100).replace(/\s*k$/i, 'k').replace(/\s+(\D+)$/, ' $1'); }
    catch { return signed0(v); }
    return (v < 0 ? '−' : '') + pre + n + post;
  };
  const curveX = () => ({ type: 'date', fmtMonth: (y: number, mo: number) => fm(`${y}-${String(mo + 1).padStart(2, '0')}-01`, { month: 'short' }) });

  // ---- comercial y KPIs
  const dealData = dealBreakdowns(deals.data ?? [], range.from, range.to, cur, { rates: rateList, base, today }) as DealData;
  const kpiClient = clients.find(c => c.id === kpiClientId) ?? null;
  const kpiCur = kpiClient?.currency || base;
  const kr = kpiReport(kpis.data ?? [], { currency: kpiCur, rates: rateList, base, from: range.from, to: range.to, channel: kpiChannel }) as KpiReport;

  return {
    session, fmt, locale, base, today, hoursOn, canFin, canSales, canKpi, canKpiManage, canOpen, link, hints: HINTS as Record<string, string>,
    tabs, activeTab, setTab, presets: PRESETS as { id: Preset; label: string }[], preset, setPreset, range, setCustom: setCustomPart, rangeLabel,
    maxMonth: (A.periodOf(today) as string).slice(0, 7),
    rep, repError: rep.error ? missingFeature(rep.error, 'agency_reports') || errorText(rep.error) : '', d, months, cur,
    deals, dealData, kpiClients, clients, kpiClientId, kpiClient, kpiCur, setKpiClient, kpis, kr, kpiChannel, setKpiChannel,
    money, signed, sign, signed0, pctOr, hrs, hrs1, mLong, mName, mMonth, mMonthCap, mMed, cats, compact, curveX,
    closedRangeLabel: rangeLabel.toLowerCase().replace('–', 'a'),
    liveMonth: months.find(m => m.in_progress) ?? null,
  };
}

/** En la demo, el primer cliente con KPIs cargados; si no, el primero activo. */
function defaultKpiClient(list: KpiClient[]) {
  const snaps = demo ? (demoDb as { kpi_snapshot: { client_id: string }[] }).kpi_snapshot : [];
  return (list.find(c => snaps.some(k => k.client_id === c.id)) ?? list.find(c => c.status === 'active') ?? list[0])?.id ?? '';
}

export interface DealData {
  months: { period: string; won_count: number; won_monthly_cents: number; won_one_off_cents: number; lost_count: number; lost_monthly_cents: number; lost_one_off_cents: number }[];
  reasons: { reason: string; count: number; monthly_cents: number; one_off_cents: number }[];
  sources: { source: string; count: number; won_count: number; lost_count: number; won_monthly_cents: number; won_one_off_cents: number; win_rate_pct: number | null }[];
  missing_fx: boolean;
}
export interface KpiTotal { spend_cents: number | null; impressions: number | null; clicks: number | null; sessions: number | null; leads: number | null; conversions: number | null;
  revenue_cents: number | null; ctr_pct: number | null; cpc_cents: number | null; cpl_cents: number | null; cpa_cents: number | null; roas: number | null; currency: string }
export interface KpiReport {
  periods: { period: string; rows: KpiRow[]; total: KpiTotal }[]; total: KpiTotal; series: (KpiTotal & { period: string })[]; channels: string[]; missing_fx: boolean; mixed: boolean;
}
export type { Deal };
