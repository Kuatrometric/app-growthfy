// Permisos y textos de Estrategia que dependen de la sesión y del idioma: los usan la lista y el editor.
// Las mismas reglas que los getters de apps/app/features/strategy/strategy.js; lo puro es de packages/client/src/strategy/model.js.
import { useMemo, type CSSProperties } from 'react';
import { avatarHue, personInitials } from '@growthfy/core/brand.js';
import { LABELS } from '@growthfy/core/labels.js';
import { strategyCompleteness, missingSections, validHex } from '@growthfy/core/strategy.js';
import { EDIT, VIEW, statusOf } from '@growthfy/client/strategy/model.js';
import { useFormat } from '../../../lib/format.ts';
import { useCurrentSession } from '../../../lib/session-context.ts';
import type { ListData, StClient, Strategy } from '../types.ts';

/** Texto de un valor de la base: lbl('contentChannel', 'instagram') → «Instagram». */
export const lbl = (group: string, value: string | null | undefined) => (LABELS as Record<string, Record<string, string>>)[group]?.[value ?? ''] ?? value ?? '';
export const hueStyle = (id: string | null | undefined) => ({ '--h': avatarHue(id || 'nuevo') }) as CSSProperties;
export const initials = (name: string | null | undefined) => personInitials(name || '') as string;

export interface Row extends StClient {
  s: Strategy | null; st: string; pct: number; missing: string[]; colors: { name: string; hex: string }[]; contentRetainer: boolean;
}

export function useStrategyView(data: ListData | undefined) {
  const session = useCurrentSession();
  const { fmt } = useFormat();
  return useMemo(() => {
    const hasAny = (...p: string[]) => p.some(x => session.has(x) as boolean);
    const members = data?.members ?? [], strategies = data?.strategies ?? [], projects = data?.projects ?? [], contentClients = data?.contentClients ?? [];
    const memberName = (id: string | null | undefined) => (id && members.find(m => m.id === id)?.name) || '';
    const strategyOf = (cid: string) => strategies.find(s => s.client_id === cid) ?? null;
    const hasContentRetainer = (cid: string) => projects.some(p => p.client_id === cid && p.kind === 'retainer' && p.status === 'active' && !p.archived_at) && contentClients.includes(cid);
    const rows: Row[] = (data?.clients ?? []).filter(c => !c.archived_at && !c.is_internal).map(c => {
      const s = strategyOf(c.id);
      return { ...c, s, st: statusOf(s), pct: s ? strategyCompleteness(s) as number : 0, missing: missingSections(s) as string[],
        colors: ((s?.brand_colors ?? []) as { name: string; hex: string }[]).filter(x => validHex(x.hex)).slice(0, 6), contentRetainer: hasContentRetainer(c.id) };
    });
    const me = session.me as { id?: string; name?: string } | null;
    return {
      session, fmt, me, tid: (session.tenant as { id: string }).id, today: session.today as string,
      canView: hasAny(...VIEW), canEdit: hasAny(...EDIT), canPortal: hasAny('clientes:portal', 'clientes:manage'),
      members, memberName, strategyOf, rows,
      clientName: (cid: string) => data?.clients.find(c => c.id === cid)?.name ?? '',
      updatedText: (s: Strategy | null) => { if (!s?.updated_at) return ''; const who = memberName(s.updated_by); return fmt.relTime(s.updated_at) + (who ? ' · ' + who.split(' ')[0] : ''); },
      ratioText: (r: number | null | undefined) => (r == null ? '' : fmt.num(r, 1) + ':1'),
    };
  }, [session, fmt, data]);
}
export type StrategyView = ReturnType<typeof useStrategyView>;
