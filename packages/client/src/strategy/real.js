// strategy: implementación real (Supabase: tablas, RPC y Edge Functions). Misma interfaz que ./demo.js (lo vigila tests/client-contract.test.mjs).
import { app, check, db, functionError } from '../../../ui/src/core.js';

export const realApi = {
  async list(tid) {
    const none = Promise.resolve({ data: [] });
    const [clients, strategies, members, projects, items] = await Promise.all([
      db.from('client').select('id, name, status, owner_id, industry, website, archived_at, is_internal').eq('tenant_id', tid).eq('is_internal', false).order('name'),
      db.from('client_strategy').select('*').eq('tenant_id', tid),
      db.from(app().memberTable).select('id, name, active').eq('tenant_id', tid).eq('kind', 'human').order('name'),   // sin los agentes de IA
      app().has('proyectos:view') ? db.from('project').select('id, client_id, kind, status, archived_at').eq('tenant_id', tid).eq('kind', 'retainer') : none,
      app().has('contenidos:view') ? db.from('content_item').select('client_id').eq('tenant_id', tid).limit(5000) : none,
    ]).then(r => r.map(check));
    return { clients, strategies, members, projects, contentClients: [...new Set(items.map(i => i.client_id))] };
  },
  /** ¿El cliente tiene un link de portal activo (no revocado ni vencido)? Sin él no puede ver ni aprobar la estrategia. */
  async portalLink(tid, cid) {
    const rows = check(await db.from('share_link').select('id, expires_at').eq('tenant_id', tid).eq('client_id', cid).eq('kind', 'portal').is('revoked_at', null));
    return rows.some(l => !l.expires_at || l.expires_at > new Date().toISOString());
  },
  async createPortalLink(tid, cid, label) { return check(await db.rpc('create_share_link', { p_kind: 'portal', p_client_id: cid, p_proposal_id: null, p_label: label, p_expires_at: null })); },
  async revisions(tid, cid) { return check(await db.from('strategy_revision').select('*').eq('tenant_id', tid).eq('client_id', cid).order('version', { ascending: false })); },
  async save(_, cid, fields, note) { return check(await db.rpc('save_strategy', { p_client_id: cid, p_fields: fields, p_note: note || null })); },
  async setStatus(_, cid, status) { return check(await db.rpc('set_strategy_status', { p_client_id: cid, p_status: status })); },
  async restore(_, cid, version) { return check(await db.rpc('restore_strategy', { p_client_id: cid, p_version: version })); },
  // Estudio Creativo IA: catálogo de productos, públicos estructurados e investigación IA
  async products(tid, cid) { return check(await db.from('client_product').select('*').eq('tenant_id', tid).eq('client_id', cid).order('created_at')); },
  async saveProduct(tid, id, values) {
    const q = id ? db.from('client_product').update(values).eq('tenant_id', tid).eq('id', id)
                 : db.from('client_product').insert({ ...values, tenant_id: tid });
    return check(await q.select().single());
  },
  async saveProductsBulk(tid, rows) {
    if (!rows.length) return [];
    return check(await db.from('client_product').insert(rows.map(r => ({ ...r, tenant_id: tid }))).select());
  },
  async deleteProduct(tid, id) { check(await db.from('client_product').delete().eq('tenant_id', tid).eq('id', id).select('id').single()); },
  async audiences(tid, cid) { return check(await db.from('client_audience').select('*').eq('tenant_id', tid).eq('client_id', cid).order('created_at')); },
  async saveAudience(tid, id, values) {
    const q = id ? db.from('client_audience').update(values).eq('tenant_id', tid).eq('id', id)
                 : db.from('client_audience').insert({ ...values, tenant_id: tid });
    return check(await q.select().single());
  },
  async saveAudiencesBulk(tid, rows) {
    if (!rows.length) return [];
    return check(await db.from('client_audience').insert(rows.map(r => ({ ...r, tenant_id: tid }))).select());
  },
  async deleteAudience(tid, id) { check(await db.from('client_audience').delete().eq('tenant_id', tid).eq('id', id).select('id').single()); },
  async researchBrand(_, cid, url, screenshots = []) {
    const { data, error } = await db.functions.invoke('creative-studio', {
      body: { action: 'research_brand', client_id: cid, ...(url ? { url } : {}), ...(screenshots.length ? { screenshots } : {}) },
    });
    if (error) {
      const e = await functionError(error, 'creative-studio');
      throw new Error(e.message || 'No se pudo investigar la marca.');
    }
    return data;
  },
  async researchProduct(_, cid, productId) {
    const { data, error } = await db.functions.invoke('creative-studio', { body: { action: 'research_product', client_id: cid, product_id: productId } });
    if (error) {
      const e = await functionError(error, 'creative-studio');
      throw new Error(e.message || 'No se pudieron investigar públicos para el producto.');
    }
    return data;
  },
  // Estudio Visual (Fase 2): biblioteca de activos creativos + Supabase Storage
  async creativeAssets(tid, cid) {
    const rows = check(await db.from('creative_asset').select('*').eq('tenant_id', tid).eq('client_id', cid).order('created_at', { ascending: false }));
    const withPath = rows.filter(r => r.storage_path);
    if (withPath.length) {
      try {
        const { data: signedList } = await db.storage.from('creative-assets').createSignedUrls(withPath.map(r => r.storage_path), 60 * 60 * 24 * 365);
        const byPath = new Map((signedList || []).filter(s => s?.path && s?.signedUrl).map(s => [s.path, s.signedUrl]));
        for (const r of rows) if (r.storage_path && byPath.has(r.storage_path)) r.image_url = byPath.get(r.storage_path);
      } catch { /* conservar image_url previo */ }
    }
    return rows;
  },
  async saveCreativeAsset(tid, id, values) {
    const q = id ? db.from('creative_asset').update(values).eq('tenant_id', tid).eq('id', id)
                 : db.from('creative_asset').insert({ ...values, tenant_id: tid });
    return check(await q.select().single());
  },
  async deleteCreativeAsset(tid, id) { check(await db.from('creative_asset').delete().eq('tenant_id', tid).eq('id', id).select('id').single()); },
  async uploadAssetImage(tid, cid, file) {
    const mimeToExt = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
    const ext = mimeToExt[String(file?.type || '').toLowerCase()];
    if (!ext) throw new Error('Subí una imagen PNG, JPG o WebP (no se permiten archivos SVG).');
    const path = `${tid}/${cid}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
    const { error } = await db.storage.from('creative-assets').upload(path, file, { contentType: file.type, upsert: false });
    if (error) throw new Error(error.message);
    const { data: signed } = await db.storage.from('creative-assets').createSignedUrl(path, 60 * 60 * 24 * 365);
    return { storage_path: path, image_url: signed?.signedUrl || null };
  },
};
