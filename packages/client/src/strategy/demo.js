// strategy: implementación de la demo (?demo) sobre la base en memoria. Devuelve y falla igual que ./real.js.
import { EDIT, NO_EDIT, STATUSES, VIEW, canon, fullError, isList, txt } from './model.js';
import { STRATEGY_LIST_FIELDS, STRATEGY_TEXT_FIELDS, emptyStrategy } from '../../../core/src/strategy.js';
import { assetError, audienceError, isSafePublicUrl, productError, simulateBrandResearch, simulateProductAudiences } from '../../../core/src/creative.js';
import { clone, delay, demoHas, demoMeId, deny, fail, nowIso, table } from '../demo/db.js';
import { newToken } from '../../../core/src/share.js';
import { saveDemoLinks } from '../demo/links.js';

export const NO_VIEW = 'No tenés permiso para ver la estrategia.';

const CONTENT_FIELDS = [...STRATEGY_TEXT_FIELDS, ...STRATEGY_LIST_FIELDS, 'source_url', 'locale_variant'];

/** Contenido versionable de una fila (textos + listas + variante regional). */
export const contentOf = row => Object.fromEntries(CONTENT_FIELDS.map(k => [k, row?.[k] ?? (isList(k) ? [] : k === 'locale_variant' ? 'es-AR' : null)]));

const canViewDemo = () => VIEW.some(demoHas), canEditDemo = () => EDIT.some(demoHas);

const ST = () => table('client_strategy'), REV = () => table('strategy_revision');

const normalizeFields = f => {
  const o = {};
  for (const k of Object.keys(f)) o[k] = STRATEGY_TEXT_FIELDS.includes(k) ? (txt(f[k]) || null) : isList(k) ? (f[k] == null ? [] : clone(f[k])) : f[k];
  return o;
};

/** Exportado para los tests: misma interfaz que realApi. */
export const demoApi = {
  async list() {
    await delay();
    if (!canViewDemo()) deny(NO_VIEW);
    return {
      clients: table('client').list(c => !c.is_internal).map(({ id, name, status, owner_id, industry, website, archived_at, is_internal }) => ({ id, name, status, owner_id, industry, website, archived_at, is_internal })),
      strategies: ST().list(),
      members: table('member').list(m => m.kind !== 'ai').map(({ id, name, active }) => ({ id, name, active })),
      projects: demoHas('proyectos:view') ? table('project').list(p => p.kind === 'retainer').map(({ id, client_id, kind, status, archived_at }) => ({ id, client_id, kind, status, archived_at })) : [],
      contentClients: demoHas('contenidos:view') ? [...new Set(table('content_item').list().map(i => i.client_id))] : [],
    };
  },
  async portalLink(_, cid) {
    await delay(80);
    return table('share_link').list().some(l => l.client_id === cid && l.kind === 'portal' && !l.revoked_at && (!l.expires_at || l.expires_at > nowIso()));
  },
  async createPortalLink(_, cid, label) {
    await delay(150);
    if (!demoHas('clientes:manage') && !demoHas('clientes:portal')) deny('No tenés permiso para crear el link del portal.');
    const l = table('share_link').insert({ kind: 'portal', client_id: cid, proposal_id: null, token: newToken(), label, expires_at: null, revoked_at: null, last_viewed_at: null, view_count: 0, created_by: demoMeId() });
    saveDemoLinks(table('share_link').rows()); return l;
  },
  async revisions(_, cid) {
    await delay(150);
    if (!canViewDemo()) deny(NO_VIEW);
    return REV().list(r => r.client_id === cid).sort((a, b) => b.version - a.version);
  },
  async save(_, cid, fields, note = null) {
    await delay();
    if (!canEditDemo()) deny(NO_EDIT);
    if (!fields || typeof fields !== 'object' || Array.isArray(fields)) fail('Los datos de la estrategia no son válidos.', '22023');
    if (note != null && String(note).length > 500) fail('La nota puede tener hasta 500 caracteres.', '22023');
    const cl = table('client').get(cid); if (!cl) fail('El cliente no existe o no tenés acceso.', 'P0002');
    const f = Object.fromEntries([...CONTENT_FIELDS, 'share_in_portal'].filter(k => k in fields).map(k => [k, fields[k]]));
    if ('share_in_portal' in f && typeof f.share_in_portal !== 'boolean') delete f.share_in_portal;
    const err = fullError(f); if (err) fail(err, '22023');
    const v = normalizeFields(f), me = demoMeId(), prev = ST().find(s => s.client_id === cid);
    if (!prev) {
      if (cl.is_internal) fail('El cliente interno no tiene estrategia.');
      const { client_id: _c, ...blank } = emptyStrategy(cid);
      return ST().insert({ client_id: cid, ...blank, ...v, status: 'draft', approved_at: null, approved_by_name: null, version: 1, updated_by: me, updated_at: nowIso(), share_in_portal: v.share_in_portal ?? true });
    }
    const patch = { ...v };
    if (canon(contentOf({ ...prev, ...v })) !== canon(contentOf(prev))) {
      const rows = REV().rows();
      for (let i = rows.length - 1; i >= 0; i--) if (rows[i].client_id === cid && rows[i].version === prev.version) rows.splice(i, 1);
      REV().insert({ client_id: cid, version: prev.version, snapshot: clone(prev), member_id: me, note: txt(note).slice(0, 500) || null });
      const mine = rows.filter(r => r.client_id === cid).sort((a, b) => b.version - a.version).slice(50);   // se conservan las últimas 50
      for (const r of mine) rows.splice(rows.indexOf(r), 1);
      Object.assign(patch, { version: prev.version + 1, updated_at: nowIso(), updated_by: me });
      if (prev.status === 'approved') Object.assign(patch, { status: 'draft', approved_at: null, approved_by_name: null });
    } else if ('share_in_portal' in v && v.share_in_portal !== prev.share_in_portal) patch.updated_at = nowIso();
    return ST().update(prev.id, patch);
  },
  async setStatus(_, cid, status) {
    await delay(180);
    if (!canEditDemo()) deny(NO_EDIT);
    if (!STATUSES.includes(status)) fail('Estado de estrategia inválido.', '22023');
    const s = ST().find(x => x.client_id === cid); if (!s) fail('El cliente todavía no tiene estrategia.', 'P0002');
    if (s.status === status) return s;
    const me = table('member').get(demoMeId());
    return ST().update(s.id, { status, approved_at: status === 'approved' ? nowIso() : null, approved_by_name: status === 'approved' ? me?.name || null : null });
  },
  async restore(_, cid, version) {
    if (!canEditDemo()) { await delay(); deny(NO_EDIT); }
    const r = REV().find(x => x.client_id === cid && x.version === Number(version));
    if (!r) { await delay(); fail('Esa versión no está en el historial.', 'P0002'); }
    return demoApi.save(_, cid, contentOf(r.snapshot), 'Restaurada la versión ' + version);
  },
  // Estudio Creativo IA en modo demo (100 % funcional sin backend)
  async products(_, cid) {
    await delay(100);
    if (!canViewDemo()) deny(NO_VIEW);
    return table('client_product').list(p => p.client_id === cid);
  },
  async saveProduct(_, id, values) {
    await delay(140);
    if (!canEditDemo()) deny(NO_EDIT);
    const err = productError(values); if (err) fail(err, '22023');
    const row = {
      client_id: values.client_id, name: txt(values.name), url: txt(values.url) || null,
      summary: txt(values.summary) || null, price_text: txt(values.price_text) || null,
      image_url: txt(values.image_url) || null, highlights: (values.highlights || []).map(txt).filter(Boolean),
      active: values.active !== false, updated_at: nowIso(),
    };
    return id ? table('client_product').update(id, row) : table('client_product').insert(row);
  },
  async deleteProduct(_, id) {
    await delay(120);
    if (!canEditDemo()) deny(NO_EDIT);
    table('client_product').remove(id);
    for (const a of table('client_audience').rows()) if (a.product_id === id) a.product_id = null;
  },
  async audiences(_, cid) {
    await delay(100);
    if (!canViewDemo()) deny(NO_VIEW);
    return table('client_audience').list(a => a.client_id === cid);
  },
  async saveAudience(_, id, values) {
    await delay(140);
    if (!canEditDemo()) deny(NO_EDIT);
    const err = audienceError(values); if (err) fail(err, '22023');
    const row = {
      client_id: values.client_id, product_id: values.product_id || null, name: txt(values.name),
      description: txt(values.description) || null,
      pain_points: (values.pain_points || []).map(txt).filter(Boolean),
      desired_outcomes: (values.desired_outcomes || []).map(txt).filter(Boolean),
      objections: (values.objections || []).map(txt).filter(Boolean),
      approved: values.approved !== false, updated_at: nowIso(),
    };
    return id ? table('client_audience').update(id, row) : table('client_audience').insert(row);
  },
  async deleteAudience(_, id) {
    await delay(120);
    if (!canEditDemo()) deny(NO_EDIT);
    table('client_audience').remove(id);
  },
  async saveProductsBulk(tid, rows) {
    const out = [];
    for (const r of rows) out.push(await this.saveProduct(tid, null, r));
    return out;
  },
  async saveAudiencesBulk(tid, rows) {
    const out = [];
    for (const r of rows) out.push(await this.saveAudience(tid, null, r));
    return out;
  },
  async researchBrand(_, cid, url, screenshots = []) {
    await delay(420);
    if (!canEditDemo()) deny(NO_EDIT);
    const hasShots = Array.isArray(screenshots) && screenshots.length > 0;
    if (!url && !hasShots) fail('Pegá una URL pública https:// o subí hasta 3 capturas del perfil/feed.', '22023');
    if (url && !isSafePublicUrl(url)) fail('Pegá una URL pública válida con https://.', '22023');
    const cl = table('client').get(cid); if (!cl) fail('El cliente no existe o no tenés acceso.', 'P0002');
    const research = simulateBrandResearch(cl, url || 'https://instagram.com');
    table('creative_job').insert({ member_id: demoMeId(), client_id: cid, kind: 'research_brand', status: 'done', provider: 'demo', model: 'demo-sim', tokens_in: 820, tokens_out: 1140, error: null });
    return { research, source_url: url || null, provider: 'demo', model: 'demo-sim' };
  },
  async researchProduct(_, cid, productId) {
    await delay(380);
    if (!canEditDemo()) deny(NO_EDIT);
    const cl = table('client').get(cid); if (!cl) fail('El cliente no existe o no tenés acceso.', 'P0002');
    const pr = table('client_product').get(productId); if (!pr) fail('El producto no existe.', 'P0002');
    const audiences = simulateProductAudiences(cl, pr);
    table('creative_job').insert({ member_id: demoMeId(), client_id: cid, kind: 'research_product', status: 'done', provider: 'demo', model: 'demo-sim', tokens_in: 540, tokens_out: 780, error: null });
    return { audiences, product_id: productId, provider: 'demo', model: 'demo-sim' };
  },
  // Estudio Visual (Fase 2) en modo demo
  async creativeAssets(_, cid) {
    await delay(100);
    if (!canViewDemo()) deny(NO_VIEW);
    return table('creative_asset').list(a => a.client_id === cid);
  },
  async saveCreativeAsset(_, id, values) {
    await delay(140);
    if (!canEditDemo()) deny(NO_EDIT);
    const err = assetError(values); if (err) fail(err, '22023');
    const row = {
      client_id: values.client_id, kind: values.kind, name: txt(values.name),
      description: txt(values.description) || null, storage_path: txt(values.storage_path) || null,
      image_url: txt(values.image_url) || null, tags: (values.tags || []).map(txt).filter(Boolean),
      active: values.active !== false, updated_at: nowIso(),
    };
    return id ? table('creative_asset').update(id, row) : table('creative_asset').insert(row);
  },
  async deleteCreativeAsset(_, id) {
    await delay(120);
    if (!canEditDemo()) deny(NO_EDIT);
    table('creative_asset').remove(id);
  },
  async uploadAssetImage(_, cid, file) {
    await delay(150);
    if (!canEditDemo()) deny(NO_EDIT);
    const dataUrl = await new Promise((resolve, reject) => {
      const fr = new FileReader();
      fr.onload = () => resolve(String(fr.result || ''));
      fr.onerror = () => reject(new Error('No se pudo leer la imagen.'));
      fr.readAsDataURL(file);
    });
    return { storage_path: `demo/${cid}/${file.name}`, image_url: dataUrl };
  },
};
