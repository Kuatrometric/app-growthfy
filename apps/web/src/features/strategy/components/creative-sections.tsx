// Secciones 15 a 17 del editor (Estudio Creativo): catálogo de productos y servicios, públicos detallados y activos creativos.
// Se guardan cada uno por su cuenta (no con «Guardar»): client_product, client_audience y creative_asset. La base y la demo validan de nuevo.
import { useState } from 'react';
import { httpsUrl, lines } from '@growthfy/core/strategy.js';
import { ASSET_KINDS, ASSET_KIND_LABEL, assetError, audienceError, productError } from '@growthfy/core/creative.js';
import { audienceRow, txt } from '@growthfy/client/strategy/model.js';
import { Icon } from '../../../components/icon.tsx';
import { toast } from '../../../lib/toast.ts';
import { explain, type StrategyActions } from '../api/strategy-actions.ts';
import type { Asset, Audience, Creative, Product } from '../types.ts';
import { SecErr } from './form-sections.tsx';
import type { StrategyView } from './view.ts';

export type Ask = (title: string, desc: string, ok: string, run: () => void | Promise<void>, destructive?: boolean) => void;

interface Props {
  cid: string;
  creative: Creative;
  canEdit: boolean;
  actions: StrategyActions;
  view: StrategyView;
  ask: Ask;
  goSection: (key: string) => void;
}

const KINDS = ASSET_KINDS as { key: string; label: string }[];
const KIND_LABEL = ASSET_KIND_LABEL as Record<string, string>;

function Head({ k, n, title, button, onAdd }: { k: string; n: number; title: string; button: string | false; onAdd: () => void }) {
  return (
    <header className="st-sec-head">
      <h2 className="st-h2" id={'st-h-' + k}><span className="st-num">{n}</span>{title}</h2>
      {button && <button type="button" className="btn" data-variant="outline" data-size="sm" onClick={onAdd}><Icon name="plus" className="i sm" />{button}</button>}
    </header>
  );
}

function List({ items }: { items: string[] | null | undefined }) {
  return items?.length ? <ul className="st-cr-list">{items.map((x, i) => <li key={i}>{x}</li>)}</ul> : <span className="nil xs">—</span>;
}

// ---------------------------------------------------------------- 15: productos
interface ProdForm { id: string | null; name: string; url: string; price_text: string; summary: string; highlightsText: string }

export function ProductsSection({ cid, creative, canEdit, actions, view, ask, goSection }: Props) {
  const [form, setForm] = useState<ProdForm | null>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [researching, setResearching] = useState<string | null>(null);
  const products = creative.products;
  const set = (patch: Partial<ProdForm>) => setForm(f => (f ? { ...f, ...patch } : f));
  const open = (p?: Product) => { setErr(''); setForm(p ? { id: p.id, name: p.name || '', url: p.url || '', price_text: p.price_text || '', summary: p.summary || '', highlightsText: (p.highlights || []).join('\n') }
    : { id: null, name: '', url: '', price_text: '', summary: '', highlightsText: '' }); };

  const save = async () => {
    if (busy || !form) return;
    const payload = { client_id: cid, name: txt(form.name), url: txt(form.url) || null, price_text: txt(form.price_text) || null, summary: txt(form.summary) || null, highlights: lines(form.highlightsText), active: true };
    const e = productError(payload) as string;
    if (e) { setErr(e); return; }
    setBusy(true); setErr('');
    try {
      const saved = await actions.saveProduct(form.id, payload);
      setForm(null);
      toast('success', form.id ? 'Producto guardado' : 'Producto agregado', saved.name);
    } catch (x) { setErr(explain(x)); }
    setBusy(false);
  };
  const remove = (p: Product) => ask('¿Eliminar producto?', `Se va a eliminar «${p.name}» del catálogo. Los públicos vinculados quedan como públicos de marca.`, 'Eliminar', async () => {
    try { await actions.deleteProduct(p.id); toast('success', 'Producto eliminado', p.name); }
    catch (x) { toast('error', 'No se pudo eliminar', explain(x)); }
  }, true);
  const research = async (p: Product) => {
    if (researching) return;
    setResearching(p.id);
    try {
      const res = await actions.researchProduct(cid, p.id);
      let added = 0;
      for (const a of (res.audiences || []).slice(0, 5)) {
        if (!txt(a.name)) continue;
        await actions.saveAudience(null, audienceRow(a, cid, p.id)); added++;
      }
      toast('success', 'Públicos investigados', `Se sumaron ${view.fmt.plural(added, 'público', 'públicos')} para «${p.name}».`);
      requestAnimationFrame(() => goSection('audiences'));
    } catch (x) { toast('error', 'No se pudieron investigar públicos', explain(x)); }
    setResearching(null);
  };

  return (
    <section className="st-sec" id="st-sec-products" data-sec="products" aria-labelledby="st-h-products">
      <Head k="products" n={15} title="Catálogo de productos y servicios" button={canEdit && !form && 'Agregar producto'} onAdd={() => open()} />
      <p className="muted xs st-hint">Ofertas principales del cliente. La IA usa esta ficha para investigar públicos y generar ideas de contenido.</p>
      {form && canEdit && (
        <div className="st-cr-form">
          <div className="st-grid2">
            <label className="st-lab"><span>Nombre *</span><input className="input sm" maxLength={160} placeholder="Ej. Docena de medialunas de manteca" value={form.name} onChange={e => set({ name: e.target.value })} /></label>
            <label className="st-lab"><span>Precio de referencia</span><input className="input sm" maxLength={80} placeholder="Ej. $8.400 / docena" value={form.price_text} onChange={e => set({ price_text: e.target.value })} /></label>
          </div>
          <label className="st-lab"><span>URL del producto (opcional)</span><input className="input sm" type="url" inputMode="url" maxLength={500} placeholder="https://…" value={form.url} onChange={e => set({ url: e.target.value.trim() })} /></label>
          <label className="st-lab"><span>Descripción breve</span><textarea className="textarea" rows={2} maxLength={2000} placeholder="Qué incluye, para quién es y cuál es su diferencial…" value={form.summary} onChange={e => set({ summary: e.target.value })} /></label>
          <label className="st-lab"><span>Beneficios clave (uno por línea)</span><textarea className="textarea" rows={3} placeholder={'- Entrega en el día\n- Garantía de 30 días'} value={form.highlightsText} onChange={e => set({ highlightsText: e.target.value })} /></label>
          <SecErr msg={err} />
          <div className="row gap-sm"><span className="grow" />
            <button type="button" className="btn" data-variant="outline" data-size="sm" onClick={() => { setForm(null); setErr(''); }}>Cancelar</button>
            <button type="button" className="btn" data-size="sm" disabled={busy} onClick={() => void save()}>{busy ? 'Guardando…' : form.id ? 'Guardar producto' : 'Crear producto'}</button>
          </div>
        </div>
      )}
      {products.length > 0 && (
        <div className="st-cr-grid">
          {products.map(p => (
            <article key={p.id} className="st-cr-card">
              <div className="st-cr-top">
                <div className="st-min0 grow"><strong className="st-cr-title">{p.name}</strong>{p.price_text && <span className="badge sm" data-variant="secondary">{p.price_text}</span>}</div>
                {canEdit && (
                  <div className="row gap-xs">
                    <button type="button" className="btn" data-variant="outline" data-size="xs" disabled={researching === p.id} onClick={() => void research(p)}>
                      <Icon name="sparkles" className="i xs" /><span>{researching === p.id ? 'Investigando…' : 'Investigar públicos'}</span></button>
                    <button type="button" className="btn" data-variant="ghost" data-size="icon-xs" onClick={() => open(p)} aria-label={'Editar ' + p.name}><Icon name="pencil" className="i sm" /></button>
                    <button type="button" className="btn" data-variant="ghost" data-size="icon-xs" onClick={() => remove(p)} aria-label={'Eliminar ' + p.name}><Icon name="trash" className="i sm" /></button>
                  </div>
                )}
              </div>
              {p.summary && <p className="small muted st-cr-desc">{p.summary}</p>}
              {(p.highlights || []).length > 0 && <List items={p.highlights} />}
              {httpsUrl(p.url) && <a className="xs link-u" href={p.url ?? undefined} target="_blank" rel="noopener noreferrer">Ver página del producto</a>}
            </article>
          ))}
        </div>
      )}
      {!products.length && !form && <p className="muted small">Todavía no cargaste productos o servicios. Podés sumarlos a mano o detectarlos con «Investigar marca con IA».</p>}
    </section>
  );
}

// ---------------------------------------------------------------- 16: públicos
interface AudForm { id: string | null; product_id: string; name: string; description: string; painsText: string; desiresText: string; objectionsText: string; approved: boolean }

export function AudiencesSection({ cid, creative, canEdit, actions, ask }: Props) {
  const [form, setForm] = useState<AudForm | null>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const { audiences, products } = creative;
  const productName = (pid: string) => products.find(p => p.id === pid)?.name || '';
  const set = (patch: Partial<AudForm>) => setForm(f => (f ? { ...f, ...patch } : f));
  const open = (a?: Audience) => {
    setErr('');
    setForm(a ? { id: a.id, product_id: a.product_id || '', name: a.name || '', description: a.description || '', painsText: (a.pain_points || []).join('\n'),
      desiresText: (a.desired_outcomes || []).join('\n'), objectionsText: (a.objections || []).join('\n'), approved: a.approved !== false }
      : { id: null, product_id: '', name: '', description: '', painsText: '', desiresText: '', objectionsText: '', approved: true });
  };
  const save = async () => {
    if (busy || !form) return;
    const payload = { client_id: cid, product_id: form.product_id || null, name: txt(form.name), description: txt(form.description) || null,
      pain_points: lines(form.painsText), desired_outcomes: lines(form.desiresText), objections: lines(form.objectionsText), approved: form.approved !== false };
    const e = audienceError(payload) as string;
    if (e) { setErr(e); return; }
    setBusy(true); setErr('');
    try {
      const saved = await actions.saveAudience(form.id, payload);
      setForm(null);
      toast('success', form.id ? 'Público guardado' : 'Público agregado', saved.name);
    } catch (x) { setErr(explain(x)); }
    setBusy(false);
  };
  const toggle = async (a: Audience) => {
    try { await actions.saveAudience(a.id, { ...a, approved: !a.approved }); }
    catch (x) { toast('error', 'No se pudo actualizar', explain(x)); }
  };
  const remove = (a: Audience) => ask('¿Eliminar público?', `Se va a eliminar «${a.name}» de los públicos detallados.`, 'Eliminar', async () => {
    try { await actions.deleteAudience(a.id); toast('success', 'Público eliminado', a.name); }
    catch (x) { toast('error', 'No se pudo eliminar', explain(x)); }
  }, true);

  return (
    <section className="st-sec" id="st-sec-audiences" data-sec="audiences" aria-labelledby="st-h-audiences">
      <Head k="audiences" n={16} title="Públicos detallados" button={canEdit && !form && 'Agregar público'} onAdd={() => open()} />
      <p className="muted xs st-hint">Dolores, escenarios deseados y objeciones reales. Los públicos aprobados alimentan las ideas de Contenidos.</p>
      {form && canEdit && (
        <div className="st-cr-form">
          <div className="st-grid2">
            <label className="st-lab"><span>Nombre del público *</span><input className="input sm" maxLength={160} placeholder="Ej. Familias del barrio (fin de semana)" value={form.name} onChange={e => set({ name: e.target.value })} /></label>
            <label className="st-lab"><span>Alcance</span>
              <select className="select sm" value={form.product_id} aria-label="Producto vinculado" onChange={e => set({ product_id: e.target.value })}>
                <option value="">Público general de la marca</option>
                {products.map(p => <option key={p.id} value={p.id}>{'Producto: ' + p.name}</option>)}
              </select></label>
          </div>
          <label className="st-lab"><span>Descripción</span><textarea className="textarea" rows={2} maxLength={2000} placeholder="Quiénes son y en qué momento compran…" value={form.description} onChange={e => set({ description: e.target.value })} /></label>
          <div className="st-grid3">
            <label className="st-lab"><span>Puntos de dolor (uno por línea)</span><textarea className="textarea" rows={3} placeholder="- Demoras en la entrega" value={form.painsText} onChange={e => set({ painsText: e.target.value })} /></label>
            <label className="st-lab"><span>Escenarios deseados (uno por línea)</span><textarea className="textarea" rows={3} placeholder="- Resolver el pedido en 2 minutos" value={form.desiresText} onChange={e => set({ desiresText: e.target.value })} /></label>
            <label className="st-lab"><span>Objeciones (una por línea)</span><textarea className="textarea" rows={3} placeholder="- ¿Cumplen con el horario?" value={form.objectionsText} onChange={e => set({ objectionsText: e.target.value })} /></label>
          </div>
          <SecErr msg={err} />
          <div className="row gap-sm">
            <label className="row gap-xs small"><input type="checkbox" checked={form.approved} onChange={e => set({ approved: e.target.checked })} />Aprobado para usar en IA</label>
            <span className="grow" />
            <button type="button" className="btn" data-variant="outline" data-size="sm" onClick={() => { setForm(null); setErr(''); }}>Cancelar</button>
            <button type="button" className="btn" data-size="sm" disabled={busy} onClick={() => void save()}>{busy ? 'Guardando…' : form.id ? 'Guardar público' : 'Crear público'}</button>
          </div>
        </div>
      )}
      {audiences.length > 0 && (
        <div className="st-aud-list">
          {audiences.map(a => (
            <article key={a.id} className={'st-cr-card' + (a.approved ? '' : ' st-aud-off')}>
              <div className="st-cr-top">
                <div className="row gap-xs wrap st-min0 grow">
                  <strong className="st-cr-title">{a.name}</strong>
                  <span className="badge sm" data-variant="outline">{a.product_id ? productName(a.product_id) || 'Producto' : 'Marca'}</span>
                  <span className={'badge sm ' + (a.approved ? 'ok' : 'muted')} data-variant="outline">{a.approved ? 'Aprobado' : 'En revisión'}</span>
                </div>
                {canEdit && (
                  <div className="row gap-xs">
                    <button type="button" className="btn" data-variant="outline" data-size="xs" onClick={() => void toggle(a)}>{a.approved ? 'Pausar' : 'Aprobar'}</button>
                    <button type="button" className="btn" data-variant="ghost" data-size="icon-xs" onClick={() => open(a)} aria-label={'Editar ' + a.name}><Icon name="pencil" className="i sm" /></button>
                    <button type="button" className="btn" data-variant="ghost" data-size="icon-xs" onClick={() => remove(a)} aria-label={'Eliminar ' + a.name}><Icon name="trash" className="i sm" /></button>
                  </div>
                )}
              </div>
              {a.description && <p className="small muted st-cr-desc">{a.description}</p>}
              <div className="st-aud-cols">
                <div><span className="st-aud-col-h">Puntos de dolor</span><List items={a.pain_points} /></div>
                <div><span className="st-aud-col-h">Escenarios deseados</span><List items={a.desired_outcomes} /></div>
                <div><span className="st-aud-col-h">Objeciones</span><List items={a.objections} /></div>
              </div>
            </article>
          ))}
        </div>
      )}
      {!audiences.length && !form && <p className="muted small">Todavía no hay públicos detallados. Crealos a mano o usá «Investigar públicos» en un producto.</p>}
    </section>
  );
}

// ---------------------------------------------------------------- 17: activos creativos
interface AssetForm { id: string | null; kind: string; name: string; description: string; image_url: string; storage_path: string; tagsText: string }

export function AssetsSection({ cid, creative, canEdit, actions, ask }: Props) {
  const [filter, setFilter] = useState('');
  const [form, setForm] = useState<AssetForm | null>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const all = creative.assets, shown = filter ? all.filter(a => a.kind === filter) : all;
  const set = (patch: Partial<AssetForm>) => setForm(f => (f ? { ...f, ...patch } : f));
  const open = (a?: Asset) => {
    setErr('');
    setForm(a ? { id: a.id, kind: a.kind || 'persona', name: a.name || '', description: a.description || '', image_url: a.image_url || '', storage_path: a.storage_path || '', tagsText: (a.tags || []).join(', ') }
      : { id: null, kind: filter || 'persona', name: '', description: '', image_url: '', storage_path: '', tagsText: '' });
  };
  const upload = async (file: File | undefined) => {
    if (!file || !form) return;
    if (file.size > 10 * 1024 * 1024) { setErr('La imagen supera los 10 MB.'); return; }
    setUploading(true); setErr('');
    try { const res = await actions.uploadAssetImage(cid, file); set({ storage_path: res.storage_path || '', image_url: res.image_url || '' }); }
    catch (x) { setErr(explain(x)); }
    setUploading(false);
  };
  const save = async () => {
    if (busy || !form) return;
    const payload = { client_id: cid, kind: form.kind, name: txt(form.name), description: txt(form.description) || null, image_url: txt(form.image_url) || null,
      storage_path: txt(form.storage_path) || null, tags: String(form.tagsText || '').split(',').map(txt).filter(Boolean), active: true };
    const e = assetError(payload) as string;
    if (e) { setErr(e); return; }
    setBusy(true); setErr('');
    try {
      const saved = await actions.saveAsset(form.id, payload);
      setForm(null);
      toast('success', form.id ? 'Activo guardado' : 'Activo agregado', saved.name);
    } catch (x) { setErr(explain(x)); }
    setBusy(false);
  };
  const remove = (a: Asset) => ask('¿Eliminar activo creativo?', `Se va a quitar «${a.name}» de la biblioteca del cliente.`, 'Eliminar', async () => {
    try { await actions.deleteAsset(a.id); toast('success', 'Activo eliminado', a.name); }
    catch (x) { toast('error', 'No se pudo eliminar', explain(x)); }
  }, true);

  return (
    <section className="st-sec" id="st-sec-creative_assets" data-sec="creative_assets" aria-labelledby="st-h-creative_assets">
      <Head k="creative_assets" n={17} title="Activos creativos" button={canEdit && !form && 'Agregar activo'} onAdd={() => open()} />
      <p className="muted xs st-hint">Personas/avatares, lugares, outfits y moodboards del cliente. Se eligen como referencia al generar carruseles visuales y packs de Ads.</p>
      {all.length > 0 && (
        <div className="segmented seg-scroll" role="group" aria-label="Filtrar activos creativos">
          <button type="button" aria-pressed={!filter} onClick={() => setFilter('')}>Todos</button>
          {KINDS.map(k => <button key={k.key} type="button" aria-pressed={filter === k.key} onClick={() => setFilter(k.key)}>{k.label}</button>)}
        </div>
      )}
      {form && canEdit && (
        <div className="st-cr-form">
          <div className="st-grid2">
            <label className="st-lab"><span>Nombre *</span><input className="input sm" maxLength={160} placeholder="Ej. Ana · Maestra panadera" value={form.name} onChange={e => set({ name: e.target.value })} /></label>
            <label className="st-lab"><span>Tipo *</span>
              <select className="select sm" value={form.kind} aria-label="Tipo de activo creativo" onChange={e => set({ kind: e.target.value })}>
                {KINDS.map(k => <option key={k.key} value={k.key}>{k.label}</option>)}
              </select></label>
          </div>
          <label className="st-lab"><span>Descripción visual (encuadre, luz, detalles)</span><textarea className="textarea" rows={2} maxLength={2000} placeholder="Qué tiene que verse cuando la IA o el equipo use este activo…" value={form.description} onChange={e => set({ description: e.target.value })} /></label>
          <div className="st-grid2">
            <label className="st-lab"><span>Subir imagen (Storage · máx. 10 MB)</span>
              <input className="input sm" type="file" accept="image/jpeg,image/png,image/webp,image/svg+xml" disabled={uploading} onChange={e => { void upload(e.target.files?.[0]); e.target.value = ''; }} /></label>
            <label className="st-lab"><span>o pegar URL de imagen (https://)</span>
              <input className="input sm" type="url" inputMode="url" placeholder="https://…" value={form.image_url} onChange={e => set({ image_url: e.target.value.trim() })} /></label>
          </div>
          <label className="st-lab"><span>Etiquetas (separadas por coma)</span><input className="input sm" maxLength={240} placeholder="equipo, luz natural, cercano" value={form.tagsText} onChange={e => set({ tagsText: e.target.value })} /></label>
          <SecErr msg={err} />
          <div className="row gap-sm">
            {uploading && <span className="muted xs">Subiendo imagen…</span>}
            <span className="grow" />
            <button type="button" className="btn" data-variant="outline" data-size="sm" onClick={() => { setForm(null); setErr(''); }}>Cancelar</button>
            <button type="button" className="btn" data-size="sm" disabled={busy || uploading} onClick={() => void save()}>{busy ? 'Guardando…' : form.id ? 'Guardar activo' : 'Crear activo'}</button>
          </div>
        </div>
      )}
      {shown.length > 0 && (
        <div className="st-cr-grid">
          {shown.map(a => (
            <article key={a.id} className="st-cr-card">
              {a.image_url && <div className="st-asset-thumb"><img src={a.image_url} alt={a.name} loading="lazy" /></div>}
              <div className="st-cr-top">
                <div className="st-min0 grow">
                  <span className="badge xs" data-variant="outline">{KIND_LABEL[a.kind] || a.kind}</span>
                  <strong className="st-cr-title st-asset-name">{a.name}</strong>
                </div>
                {canEdit && (
                  <div className="row gap-xs">
                    <button type="button" className="btn" data-variant="ghost" data-size="icon-xs" onClick={() => open(a)} aria-label={'Editar ' + a.name}><Icon name="pencil" className="i sm" /></button>
                    <button type="button" className="btn" data-variant="ghost" data-size="icon-xs" onClick={() => remove(a)} aria-label={'Eliminar ' + a.name}><Icon name="trash" className="i sm" /></button>
                  </div>
                )}
              </div>
              {a.description && <p className="small muted st-cr-desc">{a.description}</p>}
              {(a.tags || []).length > 0 && <div className="row gap-xs wrap">{(a.tags || []).map((t, i) => <span key={i} className="badge xs" data-variant="secondary">{t}</span>)}</div>}
            </article>
          ))}
        </div>
      )}
      {!shown.length && !form && <p className="muted small">Todavía no hay activos creativos cargados para este filtro.</p>}
    </section>
  );
}
