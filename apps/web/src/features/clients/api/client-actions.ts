// Escrituras de Clientes: la ficha (crear, editar, archivar, eliminar), contactos, accesos, onboarding, historial y el link del portal.
// La base (RLS, triggers y RPC) y la demo validan todo de nuevo. Al terminar se avisa el cambio (emitChange) y lib/client.ts invalida la caché.
import { useMemo } from 'react';
import { api } from '@growthfy/client/clients/index.js';
import { emitChange } from '@growthfy/client/runtime.js';
import { isMissingColumn } from '@growthfy/client/clients/model.js';
import { isDenied } from '@growthfy/core/errors.js';
import { errorText, missingFeature } from '../../../lib/errors.ts';
import type { Access, Client, Contact, DeleteImpact, Item } from '../types.ts';

/** El error en palabras: sin permiso, «falta la migración», sin conexión o el texto que vino. */
export function explain(e: unknown, migration = 'fase1'): string {
  if (isDenied(e)) return 'No tenés permiso para cambiar clientes. Pedile a quien administra la agencia «Crear y editar clientes».';
  const t = missingFeature(e, migration) || errorText(e);
  return /fetch|network/i.test(t) ? 'No hay conexión con el servidor. Revisá internet y volvé a intentar.' : t;
}
/** Error al guardar la ficha: si la base todavía no tiene las columnas de la Factura E, lo dice en vez de mostrar el error crudo. */
export function saveErrorText(e: unknown): string {
  if (isMissingColumn(e) && /address|foreign_tax_id/.test((e as { message?: string })?.message || '')) {
    console.warn('Falta aplicar la migración 20261206000100_factura_e.sql en Supabase.');
    return 'Falta aplicar la actualización de la base para guardar el domicilio y la identificación tributaria (Factura E). Avisá a quien administra el sistema; el resto de la ficha se puede guardar dejando esos dos campos como estaban.';
  }
  return explain(e);
}
export const explainPortal = (e: unknown) => explain(e, 'de la Fase 2 (share_link)');

const changed = (...tables: string[]) => { for (const t of tables) emitChange(t, 'clients'); };

export function useClientActions(tid: string) {
  return useMemo(() => {
    const a = api();
    const after = async <T>(p: Promise<unknown>, ...tables: string[]) => { const r = await p as T; changed(...tables); return r; };
    return {
      create: (row: Record<string, unknown>) => after<Client>(a.create(tid, row), 'client'),
      update: (id: string, row: Record<string, unknown>) => after<Client>(a.update(tid, id, row), 'client'),
      setArchived: (id: string, archived: boolean) => after<Client>(a.setArchived(tid, id, archived), 'client'),
      deletePreview: (id: string) => a.deletePreview(tid, id) as Promise<DeleteImpact>,
      // Se van también sus proyectos, tareas y contenidos: que las otras pantallas se enteren.
      remove: (id: string, confirm: string) => after<void>(a.remove(tid, id, confirm), 'client', 'project', 'task', 'content_item', 'deal', 'proposal'),
      saveContact: (row: Record<string, unknown>) => after<Contact>(a.saveContact(tid, row), 'contact'),
      removeContact: (id: string) => after<void>(a.removeContact(tid, id), 'contact'),
      saveAccess: (row: Record<string, unknown>) => after<Access>(a.saveAccess(tid, row), 'client_access'),
      grantAccess: (id: string, today: string) => after<Access>(a.grantAccess(tid, id, today), 'client_access'),
      removeAccess: (id: string) => after<void>(a.removeAccess(tid, id), 'client_access'),
      addItem: (cid: string, title: string, position: number) => after<Item>(a.addItem(tid, cid, title, position), 'onboarding_item'),
      setItemDone: (id: string, done: boolean, meId: string | undefined) => after<Item>(a.setItemDone(tid, id, done, meId), 'onboarding_item'),
      renameItem: (id: string, title: string) => after<Item>(a.renameItem(tid, id, title), 'onboarding_item'),
      removeItem: (id: string) => after<void>(a.removeItem(tid, id), 'onboarding_item'),
      swapItems: (x: Pick<Item, 'id' | 'position'>, y: Pick<Item, 'id' | 'position'>) => after<void>(a.swapItems(tid, x, y), 'onboarding_item'),
      addActivity: (row: Record<string, unknown>, meId: string | undefined) => after<unknown>(a.addActivity(tid, row, meId), 'activity'),
      createPortal: (cid: string, label: string) => after<unknown>(a.createPortalLink(tid, cid, label), 'share_link'),
      revokePortal: (id: string) => after<void>(a.revokeLink(tid, id), 'share_link'),
      async regeneratePortal(cid: string, label: string, oldId: string) { await a.createPortalLink(tid, cid, label); await a.revokeLink(tid, oldId); changed('share_link'); },
    };
  }, [tid]);
}
export type ClientActions = ReturnType<typeof useClientActions>;
