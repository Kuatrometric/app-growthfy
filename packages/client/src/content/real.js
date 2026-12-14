// content: implementación real (Supabase: tablas, RPC y Edge Functions). Misma interfaz que ./demo.js (lo vigila tests/client-contract.test.mjs).
import { MANAGE, needsAction } from './model.js';
import { app, check, db, functionError } from '../../../ui/src/core.js';

// ---------------------------------------------------------------------------
// Datos: Supabase real o demo en memoria (misma interfaz y mismos errores)
// ---------------------------------------------------------------------------
export const realApi = {
  async load(tid) {
    const none = Promise.resolve({ data: [] });
    const [items, clients, projects, members, tasks, links] = await Promise.all([
      db.from('content_item').select('*').eq('tenant_id', tid).order('publish_on', { nullsFirst: false }),
      db.from('client').select('id, name, is_internal, archived_at, owner_id').eq('tenant_id', tid).order('name'),
      db.from('project').select('id, name, client_id, kind, status, archived_at').eq('tenant_id', tid).order('name'),
      db.from(app().memberTable).select('id, name, title, active').eq('tenant_id', tid).eq('kind', 'human').order('name'),   // sin los agentes de IA
      app().hasAny('tareas:view', 'tareas:manage') ? db.from('task').select('id, title, project_id, status').eq('tenant_id', tid).order('created_at', { ascending: false }).limit(1000) : none,
      app().has(MANAGE) ? db.from('share_link').select('*').eq('tenant_id', tid).eq('kind', 'content').is('revoked_at', null).order('created_at', { ascending: false }) : none,
    ]).then(r => r.map(check));
    return { items, clients, projects, members, tasks, links };
  },
  async myActionCount(tid, meId) {
    const rows = check(await db.from('content_item').select('id, status, publish_on').eq('tenant_id', tid).eq('assigned_to', meId).not('status', 'in', '(approved,scheduled,published)'));
    return rows.filter(r => needsAction(r, app().today)).length;
  },
  async save(tid, id, values) {
    const q = id ? db.from('content_item').update(values).eq('tenant_id', tid).eq('id', id)
                 : db.from('content_item').insert({ ...values, tenant_id: tid });
    return check(await q.select().single());
  },
  async saveBulk(tid, rows) {
    if (!rows.length) return [];
    return check(await db.from('content_item').insert(rows.map(r => ({ ...r, tenant_id: tid }))).select());
  },
  async setStatus(_, id, status, comment) { return check(await db.rpc('set_content_status', { p_item_id: id, p_status: status, p_comment: comment || null })); },
  async remove(tid, id) { check(await db.from('content_item').delete().eq('tenant_id', tid).eq('id', id).select('id').single()); },
  async comments(tid, id) { return check(await db.from('content_comment').select('*').eq('tenant_id', tid).eq('content_item_id', id).order('created_at')); },
  async addComment(tid, id, body) {
    return check(await db.from('content_comment').insert({ tenant_id: tid, content_item_id: id, member_id: app().me.id, author_name: null, kind: 'comment', body }).select().single());
  },
  async createLink(_, client_id, label) {
    return check(await db.rpc('create_share_link', { p_kind: 'content', p_client_id: client_id, p_proposal_id: null, p_label: label, p_expires_at: null }));
  },
  async revokeLink(_, id) { check(await db.rpc('revoke_share_link', { p_id: id })); },
  // Guía de marca: la estrategia del cliente (docs/DATA-MODEL.md → «Estrategia de cliente»)
  async strategy(tid, cid) { return check(await db.from('client_strategy').select('*').eq('tenant_id', tid).eq('client_id', cid).maybeSingle()); },
  // Estudio Creativo IA: productos, públicos, ideas, activos, packs visuales y biblioteca de anuncios ganadores
  async creativeContext(tid, cid) {
    const [products, audiences, ideas, assets, packs, references] = await Promise.all([
      db.from('client_product').select('*').eq('tenant_id', tid).eq('client_id', cid).eq('active', true).order('name'),
      db.from('client_audience').select('*').eq('tenant_id', tid).eq('client_id', cid).order('created_at'),
      db.from('content_idea').select('*').eq('tenant_id', tid).eq('client_id', cid).order('created_at', { ascending: false }).limit(50),
      db.from('creative_asset').select('*').eq('tenant_id', tid).eq('client_id', cid).eq('active', true).order('created_at', { ascending: false }),
      db.from('creative_pack').select('*').eq('tenant_id', tid).eq('client_id', cid).order('created_at', { ascending: false }).limit(40),
      db.from('ad_reference').select('*').eq('tenant_id', tid).order('created_at', { ascending: false }).limit(80),
    ]).then(r => r.map(x => (x.error && /does not exist|42P01/i.test(x.error.message) ? [] : check(x))));
    const withPath = (assets || []).filter(a => a.storage_path);
    if (withPath.length) {
      try {
        const { data: signedList } = await db.storage.from('creative-assets').createSignedUrls(withPath.map(a => a.storage_path), 60 * 60 * 24 * 365);
        const byPath = new Map((signedList || []).filter(s => s?.path && s?.signedUrl).map(s => [s.path, s.signedUrl]));
        for (const a of assets) if (a.storage_path && byPath.has(a.storage_path)) a.image_url = byPath.get(a.storage_path);
      } catch { /* mantener URLs existentes */ }
    }
    return { products, audiences, ideas, assets, packs, references };
  },
  async suggestHeadlines(_, cid, { product_id, topic, count = 25 }) {
    const { data, error } = await db.functions.invoke('creative-studio', { body: { action: 'suggest_headlines', client_id: cid, product_id: product_id || null, topic, count } });
    if (error) {
      const e = await functionError(error, 'creative-studio');
      throw new Error(e.message || 'No se pudieron proponer titulares.');
    }
    return data;
  },
  async generateRepurpose(_, payload) {
    const { data, error } = await db.functions.invoke('creative-studio', { body: { action: 'generate_repurpose', ...payload } });
    if (error) {
      const e = await functionError(error, 'creative-studio');
      throw new Error(e.message || 'No se pudo generar la idea en 7 formatos.');
    }
    return data;
  },
  async updateIdea(tid, id, patch) {
    return check(await db.from('content_idea').update(patch).eq('tenant_id', tid).eq('id', id).select().single());
  },
  async deleteIdea(tid, id) {
    check(await db.from('content_idea').delete().eq('tenant_id', tid).eq('id', id).select('id').single());
  },
  async generateVisualPack(_, payload) {
    const actionByKind = {
      carousel_visual: 'generate_carousel_visual',
      post_pack: 'generate_post_pack',
      story_pack: 'generate_story_pack',
      ad_pack: 'generate_ad_pack',
    };
    const action = actionByKind[payload.kind] || 'generate_ad_pack';
    const { data, error } = await db.functions.invoke('creative-studio', { body: { action, ...payload } });
    if (error) {
      const e = await functionError(error, 'creative-studio');
      throw new Error(e.message || 'No se pudo generar el pack visual.');
    }
    return data;
  },
  async generateVisualImage(_, payload) {
    const { data, error } = await db.functions.invoke('creative-studio', { body: { action: 'generate_visual_image', ...payload } });
    if (error) {
      const e = await functionError(error, 'creative-studio');
      throw new Error(e.message || 'No se pudo generar la imagen con IA.');
    }
    return data;
  },
  async updatePack(tid, id, patch) {
    return check(await db.from('creative_pack').update(patch).eq('tenant_id', tid).eq('id', id).select().single());
  },
  async deletePack(tid, id) {
    check(await db.from('creative_pack').delete().eq('tenant_id', tid).eq('id', id).select('id').single());
  },
  // Fase 3: Clonador de Anuncios + Biblioteca por rubro
  async saveAdReference(tid, id, values) {
    const q = id ? db.from('ad_reference').update(values).eq('tenant_id', tid).eq('id', id)
                 : db.from('ad_reference').insert({ ...values, tenant_id: tid, created_by: app().me?.id || null });
    return check(await q.select().single());
  },
  async deleteAdReference(tid, id) {
    check(await db.from('ad_reference').delete().eq('tenant_id', tid).eq('id', id).select('id').single());
  },
  async analyzeAd(_, payload) {
    const { data, error } = await db.functions.invoke('creative-studio', { body: { action: 'analyze_ad', ...payload } });
    if (error) {
      const e = await functionError(error, 'creative-studio');
      throw new Error(e.message || 'No se pudo analizar el anuncio.');
    }
    return data;
  },
  async cloneAd(_, payload) {
    const { data, error } = await db.functions.invoke('creative-studio', { body: { action: 'clone_ad', ...payload } });
    if (error) {
      const e = await functionError(error, 'creative-studio');
      throw new Error(e.message || 'No se pudo clonar el anuncio.');
    }
    return data;
  },
  // Fase 4: Publicación directa en redes y Meta Ads
  async metaPublishContext(tid, cid) {
    const safe = r => (r.error && /does not exist|42P01|42501/i.test(r.error.message) ? [] : check(r));
    const history = () => db.from('publish_job').select('*').eq('tenant_id', tid).eq('client_id', cid).order('created_at', { ascending: false });
    const [connections, accounts, pending, recent] = await Promise.all([
      db.from('connection').select('id, name, provider').eq('tenant_id', tid).eq('provider', 'meta_ads').not('secret_set_at', 'is', null),
      db.from('connection_account').select('id, connection_id, external_id, name, client_id').eq('tenant_id', tid),
      history().in('status', ['sending', 'uncertain']),
      history().not('status', 'in', '(sending,uncertain)').limit(5),
    ]).then(r => r.map(safe));
    const connIds = new Set(connections.map(c => c.id));
    return { connections, accounts: accounts.filter(a => connIds.has(a.connection_id) && a.client_id === cid), jobs: [...pending, ...recent] };
  },
  async reconcilePublish(_, payload) {
    const { data, error } = await db.functions.invoke('meta-publish', { body: { action: 'reconcile', ...payload } });
    if (error) {
      const e = await functionError(error, 'meta-publish');
      throw new Error(e.message || 'No se pudo conciliar el envío. Actualizá el historial.');
    }
    return data;
  },
  async listMetaTargets(_, { connection_id, client_id }) {
    if (!connection_id) return { pages: [], ig_accounts: [] };
    const { data, error } = await db.functions.invoke('meta-publish', { body: { action: 'list_targets', connection_id, client_id } });
    if (error) {
      const e = await functionError(error, 'meta-publish');
      throw new Error(e.message || 'No se pudieron consultar los destinos autorizados en Meta.');
    }
    return { pages: data?.pages || [], ig_accounts: data?.ig_accounts || [], campaigns_enabled: data?.campaigns_enabled === true };
  },
  async publishSocial(_, payload) {
    const { data, error } = await db.functions.invoke('meta-publish', { body: { action: 'publish_social', ...payload } });
    if (error) {
      const e = await functionError(error, 'meta-publish');
      throw new Error(e.message || 'No se pudo publicar en Meta.');
    }
    return data;
  },
  async createMetaCampaign(_, payload) {
    const { data, error } = await db.functions.invoke('meta-publish', { body: { action: 'create_campaign', ...payload } });
    if (error) {
      const e = await functionError(error, 'meta-publish');
      throw new Error(e.message || 'No se pudo crear la campaña en Meta Ads.');
    }
    return data;
  },
};
