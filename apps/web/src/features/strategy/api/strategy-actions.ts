// Escrituras de Estrategia: guardar (versiona), cambiar el estado, restaurar una versión, el link del portal, la investigación con IA y el
// catálogo de productos, públicos y activos. La base (RPC y RLS) y la demo validan todo de nuevo. Al terminar se avisa el cambio (emitChange)
// y lib/client.ts invalida la caché.
import { useMemo } from 'react';
import { api } from '@growthfy/client/strategy/index.js';
import { emitChange } from '@growthfy/client/runtime.js';
import { MIGRATION } from '@growthfy/client/strategy/model.js';
import { errorText, missingFeature } from '../../../lib/errors.ts';
import type { Asset, Audience, Product, Research, Strategy } from '../types.ts';

/** El error en palabras: «falta la migración», sin conexión o el texto que vino. */
export function explain(e: unknown): string {
  const t = missingFeature(e, MIGRATION) || errorText(e);
  return /fetch|network/i.test(t) ? 'No hay conexión con el servidor. Revisá internet y volvé a intentar.' : t;
}

const changed = (table: string) => emitChange(table, 'strategy');

export function useStrategyActions(tid: string) {
  return useMemo(() => {
    const a = api();
    const after = async <T>(p: Promise<unknown>, table: string) => { const r = await p as T; changed(table); return r; };
    return {
      save: (cid: string, fields: Record<string, unknown>, note: string | null) => after<Strategy>(a.save(tid, cid, fields, note), 'client_strategy'),
      setStatus: (cid: string, status: string) => after<Strategy>(a.setStatus(tid, cid, status), 'client_strategy'),
      restore: (cid: string, version: number) => after<Strategy>(a.restore(tid, cid, version), 'client_strategy'),
      portalLink: (cid: string) => a.portalLink(tid, cid) as Promise<boolean>,
      createPortalLink: (cid: string, label: string) => after<unknown>(a.createPortalLink(tid, cid, label), 'share_link'),
      researchBrand: (cid: string, url: string, shots: string[]) => a.researchBrand(tid, cid, url, shots) as Promise<{ research: Research; source_url?: string }>,
      researchProduct: (cid: string, productId: string) => a.researchProduct(tid, cid, productId) as Promise<{ audiences?: Research['audiences'] }>,
      saveProduct: (id: string | null, values: Record<string, unknown>) => after<Product>(a.saveProduct(tid, id, values), 'client_product'),
      saveProductsBulk: (rows: Record<string, unknown>[]) => after<Product[]>(a.saveProductsBulk(tid, rows), 'client_product'),
      deleteProduct: (id: string) => after<void>(a.deleteProduct(tid, id), 'client_product'),
      saveAudience: (id: string | null, values: Record<string, unknown>) => after<Audience>(a.saveAudience(tid, id, values), 'client_audience'),
      saveAudiencesBulk: (rows: Record<string, unknown>[]) => after<Audience[]>(a.saveAudiencesBulk(tid, rows), 'client_audience'),
      deleteAudience: (id: string) => after<void>(a.deleteAudience(tid, id), 'client_audience'),
      saveAsset: (id: string | null, values: Record<string, unknown>) => after<Asset>(a.saveCreativeAsset(tid, id, values), 'creative_asset'),
      deleteAsset: (id: string) => after<void>(a.deleteCreativeAsset(tid, id), 'creative_asset'),
      uploadAssetImage: (cid: string, file: File) => a.uploadAssetImage(tid, cid, file) as Promise<{ storage_path: string; image_url: string | null }>,
    };
  }, [tid]);
}
export type StrategyActions = ReturnType<typeof useStrategyActions>;
