// Lectura y escrituras del panel «Notificaciones» de la persona: sus preferencias, la configuración de la agencia y sus últimos envíos.
// Cada persona edita solo lo suyo (RLS de notify_pref). Contrato: docs/DATA-MODEL.md → «Notificaciones fuera de la app».
import { queryOptions, useQuery } from '@tanstack/react-query';
import { createQueryKeys } from '@growthfy/react';
import { api } from '@growthfy/client/notifications/index.js';
import { MIGRATION } from '@growthfy/client/notifications/model.js';
import { emitChange } from '@growthfy/client/runtime.js';
import { isDenied } from '@growthfy/core/errors.js';
import { settingsWithDefaults } from '@growthfy/core/notify.js';
import { errorText, missingFeature } from '../../../lib/errors.ts';
import type { NotifyData, Pref } from '../types.ts';

export const notifyKeys = createQueryKeys('notifications');

export const notifyOptions = (meId: string, tid: string) => queryOptions({
  queryKey: [...notifyKeys.all, meId, tid],
  queryFn: async (): Promise<NotifyData> => {
    const d = await api().load(meId, tid) as { pref: Pref | null; settings: unknown; outbox: NotifyData['outbox'] | null };
    return { pref: d.pref, settings: settingsWithDefaults(d.settings), outbox: d.outbox ?? [] };
  },
});
export const useNotifications = (meId: string, tid: string, enabled: boolean) => useQuery({ ...notifyOptions(meId, tid), enabled });

export const explain = (e: unknown) => missingFeature(e, MIGRATION) || (isDenied(e) ? 'No tenés permiso para hacer este cambio.' : errorText(e));

export async function savePref(meId: string, row: Omit<Pref, 'member_id' | 'whatsapp_opt_in_at'>): Promise<Pref> {
  const saved = await api().savePref(meId, row) as Pref;
  emitChange('notify_pref', 'notifications');
  return saved;
}
export async function sendTest(): Promise<unknown> {
  const r = await api().sendTest();
  emitChange('notify_outbox', 'notifications');
  return r;
}
