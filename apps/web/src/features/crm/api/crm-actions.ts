// Escrituras de Oportunidades: crear, editar, mover (move_deal), ganar (crea el cliente), archivar, actividad y eliminar.
// La base (RLS y RPC) y la demo validan todo de nuevo. Cada escritura deja la fila nueva en la caché (la tarjeta no salta) y avisa el cambio.
import { useMemo } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { api } from '@growthfy/client/crm/index.js';
import { emitChange } from '@growthfy/client/runtime.js';
import { NO_EDIT, movePatch } from '@growthfy/client/crm/model.js';
import { isDenied } from '@growthfy/core/errors.js';
import { MIGRATION as DELETE_MIGRATION } from '@growthfy/core/delete.js';
import { errorText, missingFeature } from '../../../lib/errors.ts';
import { crmKeys } from './get-crm.ts';
import type { Activity, Client, CrmData, Deal, DeleteImpact, Stage } from '../types.ts';

/** El error en palabras: sin permiso, «falta la migración», sin conexión o el texto que vino. */
export function explain(e: unknown, migration = 'fase2'): string {
  if (isDenied(e)) return NO_EDIT;
  const t = missingFeature(e, migration) || errorText(e);
  return /fetch|network/i.test(t) ? 'No hay conexión con el servidor. Revisá internet y volvé a intentar.' : t;
}
export const explainDelete = (e: unknown) => explain(e, DELETE_MIGRATION);

const changed = (...tables: string[]) => { for (const t of tables) emitChange(t, 'crm'); };

export function useDealActions(tid: string) {
  const qc = useQueryClient();
  return useMemo(() => {
    const key = crmKeys.detail(tid);
    const edit = (fn: (d: CrmData) => CrmData) => qc.setQueryData<CrmData>(key, d => (d ? fn(d) : d));
    /** Reemplaza (o agrega) la oportunidad en la caché. */
    const put = (row: Deal) => edit(d => ({ ...d, deals: d.deals.some(x => x.id === row.id) ? d.deals.map(x => (x.id === row.id ? { ...x, ...row } : x)) : [...d.deals, row] }));
    return {
      put,
      async create(row: Record<string, unknown>) { const r = await api().create(tid, row) as Deal; put(r); changed('deal'); return r; },
      async update(id: string, row: Record<string, unknown>) { const r = await api().update(tid, id, row) as Deal; put(r); changed('deal'); return r; },
      /** Mueve con la tarjeta ya en su lugar (optimista); si la base no deja, vuelve. */
      async move(deal: Deal, stage: Stage, position: number, lostReason: string | null) {
        put({ ...deal, ...movePatch(deal, stage, position, lostReason) } as Deal);
        try { const r = await api().move(tid, deal.id, stage, position, lostReason) as Deal; put(r); changed('deal'); return r; }
        catch (e) { put(deal); throw e; }
      },
      async win(deal: Deal, position: number, createClient: boolean) {
        const r = await api().win(tid, deal.id, position, { createClient }) as { deal: Deal; client: (Client & { id: string; name: string }) | null };
        put(r.deal);
        if (r.client) { const c = r.client; edit(d => ({ ...d, clients: [...d.clients, { id: c.id, name: c.name, currency: c.currency, archived_at: null }] })); changed('client'); }
        changed('deal');
        return r;
      },
      async setArchived(id: string, archived: boolean) { const r = await api().setArchived(tid, id, archived) as Deal; put(r); changed('deal'); return r; },
      async addActivity(row: Omit<Activity, 'id' | 'author_id'>, meId: string | undefined) {
        const a = await api().addActivity(tid, row, meId) as Activity;
        qc.setQueryData<Activity[]>([...key, 'activity', row.deal_id], l => [...(l ?? []), a]);
        try { put(await api().reload(tid, row.deal_id) as Deal); } catch { /* la fecha de la última actividad llega con la próxima lectura */ }
        changed('activity', 'deal');
        return a;
      },
      deletePreview: (id: string) => api().deletePreview(tid, id) as Promise<DeleteImpact>,
      async remove(id: string, confirm: string) {
        await api().remove(tid, id, confirm);
        edit(d => ({ ...d, deals: d.deals.filter(x => x.id !== id), proposals: d.proposals.filter(p => p.deal_id !== id) }));
        changed('deal', 'proposal', 'activity');
      },
    };
  }, [qc, tid]);
}
