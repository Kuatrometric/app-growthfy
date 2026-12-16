// «Investigar marca con IA»: la web pública del cliente y hasta 3 capturas (comprimidas en el navegador) van a la Edge Function creative-studio,
// que devuelve una vista previa (resumen, tono, paleta, productos y públicos). Aplicarla completa los campos vacíos o reemplaza los textos.
import { useState } from 'react';
import { httpsUrl } from '@growthfy/core/strategy.js';
import { LOCALE_LABEL, compressImageFile, isSafePublicUrl } from '@growthfy/core/creative.js';
import { txt } from '@growthfy/client/strategy/model.js';
import { Dialog } from '../../../components/dialog.tsx';
import { Icon } from '../../../components/icon.tsx';
import { errorText } from '../../../lib/errors.ts';
import type { StrategyActions } from '../api/strategy-actions.ts';
import type { Research } from '../types.ts';
import type { StrategyView } from './view.ts';

interface Props {
  cid: string;
  /** La web con la que arranca: la ya investigada o la de la ficha del cliente. */
  startUrl: string;
  actions: StrategyActions;
  view: StrategyView;
  onClose: () => void;
  onApply: (r: Research, opts: { overwrite: boolean; products: boolean; audiences: boolean; url: string }) => void;
}

const LOCALES = LOCALE_LABEL as Record<string, string>;

export function AiDrawer({ cid, startUrl, actions, view, onClose, onApply }: Props) {
  const [url, setUrl] = useState(httpsUrl(startUrl) ? startUrl : '');
  const [shots, setShots] = useState<{ name: string; dataUrl: string }[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [preview, setPreview] = useState<Research | null>(null);
  const [products, setProducts] = useState(true);
  const [audiences, setAudiences] = useState(true);

  const pick = async (list: FileList | null) => {
    const files = [...(list ?? [])].slice(0, 3);
    if (!files.length) return;
    setError('');
    let next = shots;
    for (const file of files) {
      if (next.length >= 3) break;
      if (!/^image\/(png|jpeg|jpg|webp)$/i.test(file.type)) { setError('Subí capturas en formato PNG, JPG o WebP.'); continue; }
      if (file.size > 12 * 1024 * 1024) { setError('Cada captura puede pesar hasta 12 MB.'); continue; }
      try { next = [...next, { name: file.name, dataUrl: await compressImageFile(file, { maxDim: 1600, quality: 0.85 }) as string }]; }
      catch (e) { setError(errorText(e)); }
    }
    setShots(next);
  };
  const run = async () => {
    if (busy) return;
    const u = txt(url), list = shots.map(s => s.dataUrl).filter(Boolean);
    if (!u && !list.length) { setError('Pegá una URL pública https:// o adjuntá 1 a 3 capturas del perfil/feed (ej. Instagram).'); return; }
    if (u && !isSafePublicUrl(u)) { setError('Pegá una URL pública válida que empiece con https://.'); return; }
    setBusy(true); setError(''); setPreview(null);
    try { const res = await actions.researchBrand(cid, u, list); setPreview({ ...res.research, source_url: res.source_url || u || '' }); }
    catch (e) { setError(errorText(e)); }
    setBusy(false);
  };
  const apply = (overwrite: boolean) => { if (preview) onApply(preview, { overwrite, products, audiences, url: txt(url) }); };

  return (
    <Dialog open onRequestClose={onClose} className="drawer st-ai-drawer" side="right" labelledBy="st-ai-title">
      <article>
        <header>
          <div className="row">
            <div className="grow st-min0"><h2 id="st-ai-title" className="title-md">Investigar marca con IA</h2><p className="muted xs">{view.clientName(cid)}</p></div>
            <button type="button" className="btn" data-variant="ghost" data-size="icon-sm" aria-label="Cerrar" onClick={onClose}><Icon name="x" /></button>
          </div>
        </header>
        <section className="drawer-body stack-md">
          <p className="small muted">Pegá la web pública del cliente o adjuntá hasta 3 capturas de su perfil/feed (ideal si la marca solo tiene Instagram). La IA extrae estrategia, paleta, tono, servicios y públicos.</p>
          <div className="row gap-sm">
            <label className="st-lab grow"><span>Sitio web (https://, opcional si subís capturas)</span>
              <input className="input sm" type="url" inputMode="url" placeholder="https://ejemplo.com" value={url} onChange={e => setUrl(e.target.value.trim())}
                onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); void run(); } }} /></label>
            <button type="button" className="btn st-ai-go" data-size="sm" disabled={busy} onClick={() => void run()}>{busy ? 'Investigando…' : 'Analizar marca'}</button>
          </div>
          <div className="stack-xs">
            <div className="row gap-sm wrap">
              <span className="xs muted">Capturas visuales (opcional · perfil de IG, grilla o catálogo, máx. 3)</span><span className="grow" />
              {shots.length < 3 && (
                <label className="btn" data-variant="outline" data-size="xs"><Icon name="upload" className="i xs" />Subir capturas
                  <input type="file" accept="image/png,image/jpeg,image/webp" multiple hidden onChange={e => { void pick(e.target.files); e.target.value = ''; }} /></label>
              )}
            </div>
            {shots.length > 0 && (
              <div className="row gap-xs wrap">
                {shots.map((sh, i) => (
                  <span key={i} className="chip-btn xs on">
                    <img src={sh.dataUrl} alt="" className="st-ai-shot" />
                    <span>{sh.name.slice(0, 22)}</span>
                    <button type="button" className="link-btn xs" aria-label="Quitar captura" onClick={() => setShots(s => s.filter((_, k) => k !== i))}>×</button>
                  </span>
                ))}
              </div>
            )}
          </div>
          {error && <div className="alert" data-variant="destructive" role="alert"><Icon name="alert" /><section><p>{error}</p></section></div>}
          {preview && (
            <div className="stack-md st-ai-preview">
              <div className="alert" data-variant="success"><Icon name="sparkles" />
                <section><p>Vista previa lista. Elegí si querés completar solo los campos vacíos o reemplazar los textos detectados.</p></section></div>
              {preview.summary && <div className="st-ai-block"><span className="st-aud-col-h">Resumen del negocio</span><p className="small">{preview.summary}</p></div>}
              {preview.tone_of_voice && (
                <div className="st-ai-block"><span className="st-aud-col-h">Tono y variante regional</span><p className="small">{preview.tone_of_voice}</p>
                  {preview.locale_variant && <span className="badge sm" data-variant="outline">{LOCALES[preview.locale_variant] || preview.locale_variant}</span>}</div>
              )}
              {(preview.brand_colors ?? []).length > 0 && (
                <div className="st-ai-block"><span className="st-aud-col-h">Colores detectados</span>
                  <div className="row gap-xs wrap">{(preview.brand_colors ?? []).map(c => (
                    <span key={c.hex} className="st-ai-chip"><i style={{ background: c.hex }} /><span>{c.name}</span><span className="mono muted">{c.hex}</span></span>
                  ))}</div></div>
              )}
              <div className="st-ai-checks">
                {(preview.products ?? []).length > 0 && (
                  <label className="row gap-xs small"><input type="checkbox" checked={products} onChange={e => setProducts(e.target.checked)} />
                    <span>{'Sumar ' + view.fmt.plural((preview.products ?? []).length, 'producto detectado', 'productos detectados') + ' al catálogo'}</span></label>
                )}
                {(preview.audiences ?? []).length > 0 && (
                  <label className="row gap-xs small"><input type="checkbox" checked={audiences} onChange={e => setAudiences(e.target.checked)} />
                    <span>{'Sumar ' + view.fmt.plural((preview.audiences ?? []).length, 'público detectado', 'públicos detectados') + ' (con dolores y objeciones)'}</span></label>
                )}
              </div>
            </div>
          )}
        </section>
        <footer>
          <button type="button" className="btn" data-variant="outline" data-size="sm" onClick={onClose}>Cancelar</button>
          <span className="grow" />
          {preview && <button type="button" className="btn" data-variant="outline" data-size="sm" onClick={() => apply(false)}>Completar solo vacíos</button>}
          {preview && <button type="button" className="btn" data-size="sm" onClick={() => apply(true)}>Aplicar todo</button>}
        </footer>
      </article>
    </Dialog>
  );
}
