// content: implementación de la demo (?demo) sobre la base en memoria. Devuelve y falla igual que ./real.js.
import { EMPTY, MANAGE, NO_EDIT, VIEW, WRITABLE, clearsApproval, fmt, itemErrors, needsAction, statusError } from './model.js';
import { adReferenceError, ideaError, metaCampaignError, normalizeAssetUrls, packError, packTargetFormat, publishSocialError, renderVisualCardDataUrl, simulateAdAnalysis, simulateAdClone, simulateAdPack, simulateCarouselVisual, simulateHeadlines, simulateMetaPublish, simulateMetaTargets, simulatePostPack, simulateRepurpose, simulateStoryPack } from '../../../core/src/creative.js';
import { app, pick } from '../../../ui/src/core.js';
import { delay, demoHas, demoMeId, deny, fail, nowIso, table, uid } from '../demo/db.js';
import { mergeImage } from '../../../core/src/creative-images.js';
import { newToken } from '../../../core/src/share.js';

export function validateItem(ci) { return Object.values(itemErrors(ci))[0] || ''; }

const CI = () => table('content_item');

const demoIntent = (target, payload) => JSON.stringify([target, ...Object.keys(payload).sort().map(k => [k, payload[k]])]);

const demoGet = id => { if (!demoHas(VIEW)) fail('No existe o no tenés acceso.', 'P0002'); const r = CI().get(id); if (!r) fail('No existe o no tenés acceso.', 'P0002'); return r; };

function demoCheck(next) {
  const err = validateItem(next); if (err) fail(err);
  const cl = table('client').get(next.client_id); if (!cl) fail('El cliente no existe.', 'P0002');
  if (next.project_id) { const p = table('project').get(next.project_id); if (!p) fail('El proyecto no existe.', 'P0002'); if (p.client_id !== next.client_id) fail('El proyecto no es de ese cliente.'); }
  if (next.assigned_to && !table('member').get(next.assigned_to)) fail('La persona no existe.', 'P0002');
  if (next.task_id && !table('task').get(next.task_id)) fail('La tarea no existe.', 'P0002');
}

const clean = v => { const o = { ...v }; for (const k of ['project_id', 'publish_on', 'publish_time', 'copy', 'asset_url', 'assigned_to', 'task_id', 'published_url']) if (k in o && !o[k]) o[k] = null; return o; };

export const demoApi = {
  async load() {
    await delay(300);
    if (!demoHas(VIEW)) deny('No tenés permiso para ver los contenidos.');
    return {
      items: CI().list(),
      clients: table('client').list().map(({ id, name, is_internal, archived_at, owner_id }) => ({ id, name, is_internal, archived_at, owner_id })),
      projects: table('project').list().map(({ id, name, client_id, kind, status, archived_at }) => ({ id, name, client_id, kind, status, archived_at })),
      members: table('member').list(m => m.kind !== 'ai').map(({ id, name, title, active }) => ({ id, name, title, active })),
      tasks: demoHas('tareas:view') || demoHas('tareas:manage') ? table('task').list().map(({ id, title, project_id, status }) => ({ id, title, project_id, status })) : [],
      links: demoHas(MANAGE) ? table('share_link').list(l => l.kind === 'content' && !l.revoked_at).sort((a, b) => b.created_at.localeCompare(a.created_at)) : [],
    };
  },
  async myActionCount() { return CI().list(c => c.assigned_to === demoMeId() && needsAction(c, app().today)).length; },
  async save(_, id, values) {
    await delay();
    if (!demoHas(MANAGE)) deny(NO_EDIT);
    const v = clean(pick(values, WRITABLE));
    if ('title' in v) v.title = String(v.title).trim();
    if ('asset_urls' in v || 'asset_url' in v) {
      const prevRow = id ? CI().get(id) : null;
      const effUrl = 'asset_url' in v ? v.asset_url : prevRow?.asset_url;
      const effList = 'asset_urls' in v ? v.asset_urls : prevRow?.asset_urls;
      const normList = normalizeAssetUrls(effList, effUrl);
      v.asset_urls = normList;
      if (!effUrl && normList.length) v.asset_url = normList[0];
    }
    const prev = id ? demoGet(id) : null, next = { ...(prev || { ...EMPTY, id: undefined }), ...v };
    demoCheck(next);
    if (!prev) {
      const status = ['idea', 'in_progress'].includes(values.status) ? values.status : 'idea';
      const { id: _x, ...blank } = clean(EMPTY);
      return CI().insert({ ...blank, asset_urls: [], ...v, status, sent_to_client_at: null, approved_at: null, approved_by_name: null });
    }
    if (clearsApproval(prev, v)) Object.assign(v, { status: 'internal_review', approved_at: null, approved_by_name: null });   // trigger de la base
    return CI().update(id, v);
  },
  async saveBulk(tid, rows) {
    const out = [];
    for (const r of rows) out.push(await this.save(tid, null, r));
    return out;
  },
  async setStatus(_, id, status, comment) {
    await delay(180);
    const ci = demoGet(id), me = table('member').get(demoMeId());
    const err = statusError(ci, status, { canManage: demoHas(MANAGE), meId: demoMeId() });
    if (err) err === NO_EDIT ? deny(err) : fail(err);
    const body = String(comment || '').trim();
    if (status === 'changes_requested' && !body) fail('Escribí qué cambios hacen falta.');
    if (body.length > 2000) fail('El comentario es demasiado largo (máximo 2000 caracteres).');
    const patch = { status };
    if (status === 'client_review') patch.sent_to_client_at = nowIso();
    if (status === 'approved' && ci.status === 'client_review') Object.assign(patch, { approved_at: nowIso(), approved_by_name: me.name });
    if (['idea', 'in_progress', 'internal_review', 'client_review', 'changes_requested'].includes(status)) Object.assign(patch, { approved_at: null, approved_by_name: null });
    const row = CI().update(id, patch);
    const kind = status === 'changes_requested' ? 'changes' : status === 'approved' && ci.status === 'client_review' ? 'approval' : body ? 'comment' : null;
    if (kind) table('content_comment').insert({ content_item_id: id, member_id: me.id, author_name: null, kind, body: body || null });
    return row;
  },
  async remove(_, id) {
    await delay(); if (!demoHas(MANAGE)) deny(NO_EDIT); demoGet(id);
    const cc = table('content_comment').rows(); for (let i = cc.length - 1; i >= 0; i--) if (cc[i].content_item_id === id) cc.splice(i, 1);   // ON DELETE CASCADE
    CI().remove(id);
  },
  async comments(_, id) { await delay(120); demoGet(id); return table('content_comment').list(c => c.content_item_id === id).sort((a, b) => a.created_at.localeCompare(b.created_at)); },
  async addComment(_, id, body) {
    await delay(150);
    const ci = demoGet(id);
    if (!demoHas(MANAGE) && ci.assigned_to !== demoMeId()) deny('No tenés permiso para comentar este contenido.');
    const b = String(body || '').trim();
    if (!b) fail('Escribí el comentario.');
    if (b.length > 2000) fail('El comentario es demasiado largo (máximo 2000 caracteres).');
    return table('content_comment').insert({ content_item_id: id, member_id: demoMeId(), author_name: null, kind: 'comment', body: b });
  },
  async createLink(_, client_id, label) {
    await delay(); if (!demoHas(MANAGE)) deny('No tenés permiso para compartir contenidos.');
    const cl = table('client').get(client_id); if (!cl) fail('El cliente no existe.', 'P0002');
    if (cl.is_internal) fail('El cliente interno no tiene link de aprobación.');
    return table('share_link').insert({ id: uid('sl'), kind: 'content', client_id, proposal_id: null, token: newToken(), label: label || null, expires_at: null, revoked_at: null,
      last_viewed_at: null, view_count: 0, created_by: demoMeId() });
  },
  async revokeLink(_, id) {
    await delay(); if (!demoHas(MANAGE)) deny('No tenés permiso para compartir contenidos.');
    const l = table('share_link').get(id); if (!l || l.kind !== 'content') fail('No existe o no tenés acceso.', 'P0002');
    table('share_link').update(id, { revoked_at: nowIso() });
  },
  async strategy(_, cid) { await delay(120); if (!demoHas(VIEW)) deny('No tenés permiso para ver la estrategia.'); return table('client_strategy').find(s => s.client_id === cid); },
  // Estudio Creativo IA en modo demo (100 % funcional sin backend)
  async creativeContext(_, cid) {
    await delay(120);
    if (!demoHas(VIEW)) deny('No tenés permiso para ver los contenidos.');
    return {
      products: table('client_product').list(p => p.client_id === cid && p.active !== false),
      audiences: table('client_audience').list(a => a.client_id === cid),
      ideas: table('content_idea').list(i => i.client_id === cid).sort((a, b) => String(b.created_at).localeCompare(String(a.created_at))),
      assets: table('creative_asset').list(a => a.client_id === cid && a.active !== false),
      packs: table('creative_pack').list(p => p.client_id === cid).sort((a, b) => String(b.created_at).localeCompare(String(a.created_at))),
      references: table('ad_reference').list().sort((a, b) => String(b.created_at).localeCompare(String(a.created_at))),
    };
  },
  async suggestHeadlines(_, cid, { product_id = null, topic = '', count = 25 } = {}) {
    await delay(360);
    if (!demoHas(MANAGE)) deny(NO_EDIT);
    if (!String(topic || '').trim()) fail('Escribí un tema u objetivo para proponer titulares.', '22023');
    const cl = table('client').get(cid); if (!cl) fail('El cliente no existe.', 'P0002');
    const product = product_id ? table('client_product').get(product_id) : null;
    const headlines = simulateHeadlines(cl, { topic, product, count });
    table('creative_job').insert({ member_id: demoMeId(), client_id: cid, kind: 'suggest_headlines', status: 'done', provider: 'demo', model: 'demo-sim', tokens_in: 420, tokens_out: 960, error: null });
    return { headlines, provider: 'demo', model: 'demo-sim' };
  },
  async generateRepurpose(_, payload) {
    await delay(460);
    if (!demoHas(MANAGE)) deny(NO_EDIT);
    const err = ideaError(payload); if (err) fail(err, '22023');
    const cl = table('client').get(payload.client_id); if (!cl) fail('El cliente no existe.', 'P0002');
    const strategy = table('client_strategy').find(s => s.client_id === cl.id);
    const product = payload.product_id ? table('client_product').get(payload.product_id) : null;
    const audience = payload.audience_id ? table('client_audience').get(payload.audience_id) : null;
    const outputs = simulateRepurpose(cl, strategy, {
      title: String(payload.title).trim(),
      brief: String(payload.brief || '').trim(),
      angle: payload.angle || 'auto',
      product,
      audience,
      source_url: payload.source_url || null,
    });
    const idea = table('content_idea').insert({
      client_id: cl.id,
      product_id: product?.id || null,
      audience_id: audience?.id || null,
      source_kind: payload.source_kind || 'free',
      source_url: payload.source_url || null,
      angle: payload.angle || 'auto',
      title: String(payload.title).trim(),
      brief: String(payload.brief || '').trim() || null,
      outputs,
      created_by: demoMeId(),
      updated_at: nowIso(),
    });
    table('creative_job').insert({ member_id: demoMeId(), client_id: cl.id, kind: 'generate_repurpose', status: 'done', provider: 'demo', model: 'demo-sim', tokens_in: 980, tokens_out: 2150, error: null });
    return { idea, provider: 'demo', model: 'demo-sim' };
  },
  async updateIdea(_, id, patch) {
    await delay(140);
    if (!demoHas(MANAGE)) deny(NO_EDIT);
    return table('content_idea').update(id, { ...patch, updated_at: nowIso() });
  },
  async deleteIdea(_, id) {
    await delay(120);
    if (!demoHas(MANAGE)) deny(NO_EDIT);
    table('content_idea').remove(id);
  },
  // Estudio Visual (Fase 2 + Posts e Historias) en modo demo
  async generateVisualPack(_, payload) {
    await delay(420);
    if (!demoHas(MANAGE)) deny(NO_EDIT);
    const err = packError(payload); if (err) fail(err, '22023');
    const cl = table('client').get(payload.client_id); if (!cl) fail('El cliente no existe.', 'P0002');
    const strategy = table('client_strategy').find(s => s.client_id === cl.id);
    const product = payload.product_id ? table('client_product').get(payload.product_id) : null;
    const audience = payload.audience_id ? table('client_audience').get(payload.audience_id) : null;
    const assetIds = Array.isArray(payload.asset_ids) ? payload.asset_ids : [];
    const assets = assetIds.map(id => table('creative_asset').get(id)).filter(Boolean);
    const ratio = payload.aspect_ratio || (payload.kind === 'story_pack' ? '9:16' : '4:5');
    const ctx = { ...payload, aspect_ratio: ratio, product, audience, assets };
    const items = payload.kind === 'carousel_visual'
      ? simulateCarouselVisual(cl, strategy, ctx)
      : payload.kind === 'post_pack'
        ? simulatePostPack(cl, strategy, ctx)
        : payload.kind === 'story_pack'
          ? simulateStoryPack(cl, strategy, ctx)
          : simulateAdPack(cl, strategy, ctx);
    const jobKind = {
      carousel_visual: 'generate_carousel_visual',
      post_pack: 'generate_post_pack',
      story_pack: 'generate_story_pack',
      ad_pack: 'generate_ad_pack',
    }[payload.kind] || 'generate_ad_pack';
    const pack = table('creative_pack').insert({
      client_id: cl.id, product_id: product?.id || null, audience_id: audience?.id || null, idea_id: payload.idea_id || null,
      kind: payload.kind, title: String(payload.title).trim(),
      funnel_stage: payload.kind === 'ad_pack' ? (payload.funnel_stage || 'all') : 'all',
      break_brand_aesthetic: Boolean(payload.break_brand_aesthetic),
      aspect_ratio: ratio,
      asset_ids: assets.map(a => a.id),
      items, created_by: demoMeId(), updated_at: nowIso(),
    });
    table('creative_job').insert({
      member_id: demoMeId(), client_id: cl.id,
      kind: jobKind,
      status: 'done', provider: 'demo', model: 'demo-sim', tokens_in: 760, tokens_out: 1420, error: null,
    });
    return { pack, provider: 'demo', model: 'demo-sim' };
  },
  async generateVisualImage(_, payload) {
    if (!demoHas(MANAGE)) deny(NO_EDIT);
    const pack = table('creative_pack').get(payload.pack_id);
    if (!pack || pack.client_id !== payload.client_id) fail('No se encontró ese pack visual.', 'P0002');
    const idx = pack.items.findIndex(it => it.item_id === payload.item_id);
    const it = pack.items[idx];
    if (!it || it.edit_version !== payload.edit_version) fail('La lámina cambió. Volvé a cargar el pack antes de generar.');
    it.image_generation++;
    table('creative_pack').update(pack.id, { items: pack.items });
    await delay(280);
    const cl = table('client').get(pack.client_id);
    const fmt = packTargetFormat(pack);
    const badge = fmt === 'carousel'
      ? `Lámina ${idx + 1}`
      : fmt === 'story'
        ? `Historia ${idx + 1}${it.frame_role ? ' · ' + it.frame_role : ''}`
        : fmt === 'post'
          ? (it.format_hint || `Post ${idx + 1}`)
          : String(it.stage || 'tofu').toUpperCase();
    const baseSub = fmt === 'carousel' || fmt === 'story'
      ? (it.body || '')
      : fmt === 'post'
        ? String(it.caption || '').slice(0, 120)
        : (it.primary_text || '');
    const subtext = payload.refinement ? `${baseSub}${baseSub ? ' · ' : ''}[${payload.refinement}]` : baseSub;
    const image_url = renderVisualCardDataUrl({
      headline: it.headline || it.hook || pack.title,
      subtext,
      badge,
      cta: it.cta || '',
      brand: cl?.name || '',
      bgHex: it.bg_hex || '#18181B',
      accentHex: it.accent_hex || '#15803D',
      aspectRatio: pack.aspect_ratio || (fmt === 'story' ? '9:16' : '4:5'),
    });
    // Volver a leer el pack actual para no pisar generaciones concurrentes en memoria
    const latest = table('creative_pack').get(pack.id);
    const target = latest?.items.find(row => row.item_id === it.item_id);
    if (!target || target.image_generation !== it.image_generation) fail('Hay una solicitud más reciente.');
    target.image_url = image_url;
    target.image_committed = it.image_generation;
    const updated = table('creative_pack').update(pack.id, { items: latest.items, updated_at: nowIso() });
    table('creative_job').insert({ member_id: demoMeId(), client_id: pack.client_id, kind: 'generate_visual_image', status: 'done', provider: 'demo', model: 'demo-svg', tokens_in: 320, tokens_out: 1, error: null });
    return { pack: updated, item_id: it.item_id, item_index: idx, image_url, storage_path: null, provider: 'demo', model: 'demo-svg' };
  },
  async updatePack(_, id, patch) {
    await delay(140);
    if (!demoHas(MANAGE)) deny(NO_EDIT);
    const pack = table('creative_pack').get(id);
    if (!pack || patch.items.length !== pack.items.length) fail('Cambió la composición del pack.');
    const items = patch.items.map(it => {
      const current = pack.items.find(row => row.item_id === it.item_id);
      if (!current || current.edit_version !== it.edit_version) fail('La lámina cambió. Conservá tu texto y volvé a abrir el pack.');
      const merged = mergeImage(it, current);
      if (JSON.stringify(merged) !== JSON.stringify(current)) merged.edit_version++;
      return merged;
    });
    return table('creative_pack').update(id, { ...patch, items, updated_at: nowIso() });
  },
  async deletePack(_, id) {
    await delay(120);
    if (!demoHas(MANAGE)) deny(NO_EDIT);
    table('creative_pack').remove(id);
  },
  // Fase 3: Clonador de Anuncios + Biblioteca por rubro en modo demo
  async saveAdReference(_, id, values) {
    await delay(140);
    if (!demoHas(MANAGE)) deny(NO_EDIT);
    const err = adReferenceError(values); if (err) fail(err, '22023');
    const row = {
      client_id: values.client_id || null, industry: values.industry || 'otro', source: values.source || 'upload',
      source_url: String(values.source_url || '').trim() || null, brand_name: String(values.brand_name).trim(),
      title: String(values.title).trim(), format: values.format || 'image', funnel_stage: values.funnel_stage || 'tofu',
      image_url: String(values.image_url || '').trim() || null, storage_path: String(values.storage_path || '').trim() || null,
      ad_copy: String(values.ad_copy || '').trim() || null, analysis: values.analysis || {},
      tags: Array.isArray(values.tags) ? values.tags : [], created_by: demoMeId(), updated_at: nowIso(),
    };
    return id ? table('ad_reference').update(id, row) : table('ad_reference').insert(row);
  },
  async deleteAdReference(_, id) {
    await delay(120);
    if (!demoHas(MANAGE)) deny(NO_EDIT);
    table('ad_reference').remove(id);
  },
  async analyzeAd(_, payload) {
    await delay(360);
    if (!demoHas(MANAGE)) deny(NO_EDIT);
    const hasImage = !!(payload.image_data_url || payload.image_url);
    if (!hasImage && !String(payload.ad_copy || '').trim()) fail('Subí una imagen del anuncio o pegá su copy para analizarlo.', '22023');
    const res = simulateAdAnalysis({ brand_name: payload.brand_name, industry: payload.industry, ad_copy: payload.ad_copy, hasImage });
    table('creative_job').insert({ member_id: demoMeId(), client_id: payload.client_id || null, kind: 'analyze_ad', status: 'done', provider: 'demo', model: 'demo-vision', tokens_in: 610, tokens_out: 480, error: null });
    return { ...res, provider: 'demo', model: 'demo-vision' };
  },
  async cloneAd(_, payload) {
    await delay(460);
    if (!demoHas(MANAGE)) deny(NO_EDIT);
    const cl = table('client').get(payload.client_id); if (!cl) fail('El cliente no existe.', 'P0002');
    const ref = payload.reference_id ? table('ad_reference').get(payload.reference_id) : null;
    const strategy = table('client_strategy').find(s => s.client_id === cl.id);
    const product = payload.product_id ? table('client_product').get(payload.product_id) : null;
    const audience = payload.audience_id ? table('client_audience').get(payload.audience_id) : null;
    const assets = (payload.asset_ids || []).map(id => table('creative_asset').get(id)).filter(Boolean);
    const refObj = ref || {
      title: payload.title || payload.brand_name || 'Anuncio subido',
      brand_name: payload.brand_name || 'Referencia',
      funnel_stage: payload.funnel_stage || 'tofu',
      analysis: payload.analysis || simulateAdAnalysis({ brand_name: payload.brand_name, industry: payload.industry, ad_copy: payload.ad_copy }).analysis,
    };
    const targetFormat = ['ad', 'post', 'carousel', 'story'].includes(payload.target_format) ? payload.target_format : 'ad';
    const ratio = payload.aspect_ratio || (targetFormat === 'story' ? '9:16' : '4:5');
    const items = simulateAdClone(cl, strategy, refObj, {
      product, audience, assets, aspect_ratio: ratio, break_brand_aesthetic: Boolean(payload.break_brand_aesthetic), target_format: targetFormat,
    });
    const pack = table('creative_pack').insert({
      client_id: cl.id, product_id: product?.id || null, audience_id: audience?.id || null, idea_id: null,
      reference_id: ref?.id || null, kind: 'ad_clone',
      title: String(payload.title || '').trim() || `Clon adaptado · ${refObj.title}`,
      funnel_stage: refObj.funnel_stage || 'tofu',
      break_brand_aesthetic: Boolean(payload.break_brand_aesthetic),
      aspect_ratio: ratio,
      asset_ids: assets.map(a => a.id),
      items, created_by: demoMeId(), updated_at: nowIso(),
    });
    table('creative_job').insert({ member_id: demoMeId(), client_id: cl.id, kind: 'clone_ad', status: 'done', provider: 'demo', model: 'demo-vision', tokens_in: 940, tokens_out: 1580, error: null });
    return { pack, provider: 'demo', model: 'demo-vision' };
  },
  // Fase 4: Publicación directa en redes y Meta Ads en modo demo
  // Conciliar a mano un envío «Por verificar» (Edge Function meta-publish → resolve_meta_publish, 20261224001000_meta_publish.sql).
  // La simulación de la demo no deja envíos en curso, pero la interfaz y los errores son los de la base.
  async reconcilePublish(_, { client_id, job_id, outcome, external_id, confirmed } = {}) {
    await delay();
    if (!['verified', 'absent'].includes(outcome) || confirmed !== true) fail('Confirmá el resultado después de revisar Meta.');
    const id = outcome === 'verified' ? String(external_id || '').trim() : null;
    if (id !== null && !/^[0-9]{1,40}(_[0-9]{1,40})?$/.test(id)) fail('Ingresá el identificador de la publicación o campaña en Meta.');
    const job = table('publish_job').find(j => j.id === job_id && j.client_id === client_id && j.intent_hash);
    if (!job) fail('No se encontró el envío.', 'P0002');
    if (!demoHas(MANAGE)) deny('No tenés permiso para conciliar este envío.');
    const item = job.target !== 'meta_ad_campaign' && job.content_item_id ? table('content_item').get(job.content_item_id) : null;
    if (!['sending', 'uncertain'].includes(job.status)) return { job, item };
    let status, error = null;
    if (outcome === 'absent') {
      if (job.external_id) fail('El envío ya tiene un resultado. Revisá Meta antes de continuar.');
      status = 'error'; error = 'Ausencia confirmada en Meta. Se puede volver a enviar.';
    } else {
      if (job.external_id && id !== job.external_id) fail('El identificador no coincide con la respuesta de Meta.');
      status = job.target === 'meta_ad_campaign' && job.payload?.initial_status === 'PAUSED' ? 'paused' : 'published';
    }
    const updated = table('publish_job').update(job.id, { status, error, external_id: job.external_id ?? id,
      published_at: status === 'published' ? nowIso() : null, reconciled_by: demoMeId(), reconciled_at: nowIso() });
    const synced = item && status === 'published' && ['approved', 'scheduled'].includes(item.status)
      ? table('content_item').update(item.id, { status: 'published' }) : item;
    return { job: updated, item: synced };
  },
  async metaPublishContext(_, cid) {
    await delay(100);
    if (!demoHas(VIEW)) deny('No tenés permiso para ver los contenidos.');
    let connections = table('connection').list(c => c.provider === 'meta_ads' && c.active !== false);
    if (!connections.length) {
      connections = [{ id: 'demo-meta-conn', name: 'Meta Business Demo', provider: 'meta_ads', active: true }];
    }
    const connIds = new Set(connections.map(c => c.id));
    let accounts = table('connection_account').list(a => connIds.has(a.connection_id) && (!a.client_id || a.client_id === cid));
    if (!accounts.length) {
      accounts = [{ id: 'demo-act', connection_id: connections[0]?.id || null, external_id: 'act_9876543210', name: 'Cuenta Meta Ads Demo · 9876543210', client_id: cid }];
    }
    const jobs = table('publish_job').list(j => j.client_id === cid).sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
    return { connections, accounts, jobs };
  },
  async listMetaTargets(_, { client_id }) {
    await delay(80);
    const cl = client_id ? table('client').get(client_id) : null;
    return simulateMetaTargets(cl);
  },
  async publishSocial(_, payload) {
    await delay(360);
    if (!demoHas(MANAGE)) deny(NO_EDIT);
    const err = publishSocialError(payload); if (err) fail(err, '22023');
    const intent = demoIntent('social', payload);
    const existing = table('publish_job').find(j => j.intent_hash === intent);
    if (existing) return { job: existing, item: existing.content_item_id ? CI().get(existing.content_item_id) : null, repeated: true };
    const sim = simulateMetaPublish('social', payload);
    const job = table('publish_job').insert({
      intent_hash: intent,
      client_id: payload.client_id, content_item_id: payload.content_item_id || null, connection_id: payload.connection_id || null,
      target: sim.target, status: sim.status, external_id: sim.external_id, external_url: sim.external_url,
      payload: { caption: String(payload.caption || '').slice(0, 500), media_url: payload.media_url || null },
      error: null, created_by: demoMeId(), published_at: sim.published_at, updated_at: nowIso(),
    });
    let updatedItem = null;
    if (payload.content_item_id && CI().get(payload.content_item_id)) {
      updatedItem = CI().update(payload.content_item_id, { status: 'published', published_url: sim.external_url, published_at: sim.published_at });
    }
    return { job, item: updatedItem };
  },
  async createMetaCampaign(_, payload) {
    await delay(400);
    if (!demoHas(MANAGE)) deny(NO_EDIT);
    const err = metaCampaignError(payload); if (err) fail(err, '22023');
    const intent = demoIntent('campaign', payload);
    const existing = table('publish_job').find(j => j.intent_hash === intent);
    if (existing) return { job: existing, repeated: true };
    const sim = simulateMetaPublish('campaign', payload);
    const job = table('publish_job').insert({
      intent_hash: intent,
      client_id: payload.client_id, content_item_id: payload.content_item_id || null, connection_id: payload.connection_id || null,
      target: sim.target, status: sim.status, external_id: sim.external_id, external_url: sim.external_url,
      payload: {
        ad_account_id: payload.ad_account_id, campaign_name: String(payload.campaign_name).trim(),
        objective: payload.objective, daily_budget_cents: Math.round(Number(payload.daily_budget_cents) || 0),
        currency: payload.currency || 'USD', destination_url: payload.destination_url || null,
        cta: payload.cta || 'LEARN_MORE', initial_status: payload.initial_status === 'ACTIVE' ? 'ACTIVE' : 'PAUSED',
      },
      error: null, created_by: demoMeId(), published_at: sim.published_at, updated_at: nowIso(),
    });
    return { job };
  },
};
