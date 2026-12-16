// Las secciones del documento de la estrategia (1 a 14): textos largos con vista previa, colores con su contraste, tipografías y archivos,
// pilares con su reparto, canales con formatos, qué sí / qué no, referentes, hashtags y notas internas.
// El marcado y las clases son los de apps/app/features/strategy/strategy.html (packages/ui/src/strategy.css).
import type { ReactNode } from 'react';
import { LIMITS, httpsUrl, lines, validHex } from '@growthfy/core/strategy.js';
import { LOCALE_VARIANTS } from '@growthfy/core/creative.js';
import { CHANNELS, FORMATS, TEXTS, contrastInfo, fontStack, pillarHue, pillarSum, textBlocks } from '@growthfy/client/strategy/model.js';
import { Icon } from '../../../components/icon.tsx';
import type { Form, FormRow } from '../types.ts';
import { lbl, type StrategyView } from './view.ts';

/** Lo que cada sección necesita del editor para leer y cambiar el formulario. */
export interface Ed {
  form: Form;
  canEdit: boolean;
  tried: boolean;
  errs: Record<string, string>;
  preview: Record<string, boolean>;
  togglePreview: (key: string) => void;
  set: (key: string, value: unknown) => void;
  setRow: (list: string, i: number, patch: Record<string, unknown>) => void;
  addRow: (list: string) => void;
  removeRow: (list: string, i: number) => void;
  moveRow: (list: string, i: number, d: number) => void;
  secNum: (key: string) => number;
  copied: string;
  copyHex: (hex: string) => void;
  view: StrategyView;
}

const rows = (ed: Ed, k: string) => (ed.form[k] ?? []) as FormRow[];

export function SecErr({ msg }: { msg?: string }) {
  return msg ? <p className="st-err" role="alert"><Icon name="alert" className="i sm" /><span>{msg}</span></p> : null;
}

function Sec({ ed, k, title, aside, children }: { ed: Ed; k: string; title: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <section className={'st-sec' + (ed.errs[k] ? ' bad' : '')} id={'st-sec-' + k} data-sec={k} aria-labelledby={'st-h-' + k}>
      <header className="st-sec-head"><h2 className="st-h2" id={'st-h-' + k}><span className="st-num">{ed.secNum(k)}</span>{title}</h2>{aside}</header>
      {children}
      <SecErr msg={ed.errs[k]} />
    </section>
  );
}

function PreviewToggle({ ed, k }: { ed: Ed; k: string }) {
  if (!ed.canEdit) return null;
  return <button type="button" className="link-btn xs muted st-prev" aria-pressed={!!ed.preview[k]} onClick={() => ed.togglePreview(k)}>{ed.preview[k] ? 'Editar' : 'Vista previa'}</button>;
}

/** Párrafos y listas de un texto, como texto (nunca HTML). */
export function Blocks({ text, empty = 'Sin completar.' }: { text: string; empty?: string }) {
  const blocks = textBlocks(text);
  return (
    <div className="st-md">
      {blocks.map((b, i) => (b.type === 'p' ? <p key={i}>{b.text}</p> : <ul key={i}>{b.items.map((li, k) => <li key={k}>{li}</li>)}</ul>))}
      {!blocks.length && <span className="muted small">{empty}</span>}
    </div>
  );
}

function Add({ show, onClick, children, className = 'st-add' }: { show: boolean; onClick: () => void; children: ReactNode; className?: string }) {
  return show ? <button type="button" className={className} onClick={onClick}><Icon name="plus" className="i sm" />{children}</button> : null;
}

// ---------------------------------------------------------------- 1 a 6: textos
export function TextSections({ ed }: { ed: Ed }) {
  const { form, canEdit, preview, view } = ed;
  return (<>
    {TEXTS.map(t => {
      const value = String(form[t.key] ?? ''), editing = canEdit && !preview[t.key];
      return (
        <Sec key={t.key} ed={ed} k={t.key} title={t.label} aside={<PreviewToggle ed={ed} k={t.key} />}>
          <p className="muted xs st-hint" id={'st-hint-' + t.key}>{t.hint}</p>
          {t.key === 'tone_of_voice' && (
            <div className="st-locale-row">
              <label className="st-lab st-locale-field"><span>Variante regional</span>
                <select className="select sm" value={form.locale_variant} disabled={!canEdit} aria-label="Variante regional de redacción" onChange={e => ed.set('locale_variant', e.target.value)}>
                  {(LOCALE_VARIANTS as { code: string; label: string }[]).map(lv => <option key={lv.code} value={lv.code}>{lv.label}</option>)}
                </select></label>
              {form.source_url && <span className="muted xs st-locale-src">Sitio investigado: <span className="mono">{form.source_url}</span></span>}
            </div>
          )}
          {editing
            ? <textarea className="textarea st-text" rows={t.rows} maxLength={LIMITS.text} value={value} placeholder={t.ph} onChange={e => ed.set(t.key, e.target.value)}
                aria-labelledby={'st-h-' + t.key} aria-describedby={'st-hint-' + t.key} aria-invalid={!!ed.errs[t.key]} />
            : <Blocks text={value} />}
          {editing && (
            <div className="row xs st-sec-foot">
              <span className="muted">Párrafos separados por una línea en blanco; listas con «- ».</span><span className="grow" />
              {value.length > LIMITS.text * 0.6 && <span className={'tnum ' + (value.length > LIMITS.text * 0.9 ? 'warning' : 'muted')}>{view.fmt.num(value.length, 0) + ' / ' + view.fmt.num(LIMITS.text, 0)}</span>}
            </div>
          )}
        </Sec>
      );
    })}
  </>);
}

// ---------------------------------------------------------------- 7: colores
export function ColorsSection({ ed }: { ed: Ed }) {
  const list = rows(ed, 'brand_colors'), { canEdit, tried, view } = ed;
  return (
    <Sec ed={ed} k="brand_colors" title="Colores" aside={<span className="muted xs">{list.length + ' / ' + LIMITS.brand_colors}</span>}>
      <p className="muted xs st-hint">La paleta de la marca. Tocá un color para copiar el hex. El contraste indica si un texto blanco o negro se lee bien encima.</p>
      <div className="st-colors" data-list="brand_colors">
        {list.map((c, i) => {
          const ok = validHex(c.hex), ci = ok ? contrastInfo(c.hex) : null, hex = String(c.hex || '').toUpperCase();
          return (
            <div key={c._k} className="st-color" data-row>
              <button type="button" className={'st-swatch' + (ok ? '' : ' invalid')} style={ok ? { background: c.hex, color: ci?.ink } : undefined} onClick={() => ed.copyHex(c.hex)}
                aria-label={ok ? 'Copiar ' + c.hex + (c.name ? ' (' + c.name + ')' : '') : 'Color sin hex válido'}>
                <span className="st-sw-name">{c.name || 'Sin nombre'}</span>
                <span className="st-sw-hex mono">{ok ? hex : 'Hex inválido'}</span>
                <span className="st-sw-copy" aria-hidden="true"><Icon name={ed.copied === hex ? 'check' : 'copy'} className="i sm" /></span>
              </button>
              {ci && (
                <div className="st-contrast">
                  <span className="st-ct" style={{ background: c.hex, color: '#FFFFFF' }} title={'Texto blanco: ' + view.ratioText(ci.white)}>Aa</span>
                  <span className="xs"><span>{view.ratioText(ci.white)}</span> <b className={ci.whiteLevel ? 'success' : 'danger'}>{ci.whiteLevel || 'No'}</b></span>
                  <span className="st-ct" style={{ background: c.hex, color: '#111111' }} title={'Texto negro: ' + view.ratioText(ci.black)}>Aa</span>
                  <span className="xs"><span>{view.ratioText(ci.black)}</span> <b className={ci.blackLevel ? 'success' : 'danger'}>{ci.blackLevel || 'No'}</b></span>
                </div>
              )}
              {canEdit ? (
                <div className="st-color-fields">
                  <div className="row gap-sm">
                    <input type="color" className="st-picker" value={ok ? String(c.hex).toLowerCase() : '#000000'} onChange={e => ed.setRow('brand_colors', i, { hex: e.target.value.toUpperCase() })}
                      aria-label={'Elegir el color ' + (c.name || i + 1)} />
                    <label className="st-lab grow"><span>Hex</span><input className="input sm mono st-hex" maxLength={7} placeholder="#15803D" value={c.hex}
                      onChange={e => { let s = e.target.value.trim(); if (s && !s.startsWith('#')) s = '#' + s; ed.setRow('brand_colors', i, { hex: s.toUpperCase() }); }}
                      aria-invalid={!!c.hex && !ok} aria-label={'Hex del color ' + (c.name || i + 1)} /></label>
                  </div>
                  <label className="st-lab grow"><span>Nombre del color</span><input className="input sm" maxLength={60} placeholder="Nombre (Verde marca)" value={c.name}
                    onChange={e => ed.setRow('brand_colors', i, { name: e.target.value })} aria-label={'Nombre del color ' + (i + 1)} aria-invalid={tried && !String(c.name || '').trim()} /></label>
                  <label className="st-lab grow"><span>Uso</span><input className="input sm" maxLength={120} placeholder="Uso (fondos, botones…)" value={c.usage}
                    onChange={e => ed.setRow('brand_colors', i, { usage: e.target.value })} aria-label={'Uso del color ' + (c.name || i + 1)} /></label>
                  <div className="row gap-xs st-row-tools">
                    <button type="button" className="btn" data-variant="ghost" data-size="icon-sm" disabled={i === 0} onClick={() => ed.moveRow('brand_colors', i, -1)} aria-label="Mover antes"><Icon name="arrow-right" className="i rot-180" /></button>
                    <button type="button" className="btn" data-variant="ghost" data-size="icon-sm" disabled={i === list.length - 1} onClick={() => ed.moveRow('brand_colors', i, 1)} aria-label="Mover después"><Icon name="arrow-right" /></button>
                    <span className="grow" />
                    <button type="button" className="btn" data-variant="ghost" data-size="icon-sm" onClick={() => ed.removeRow('brand_colors', i)} aria-label={'Quitar el color ' + (c.name || i + 1)}><Icon name="trash" /></button>
                  </div>
                </div>
              ) : c.usage && <p className="xs muted st-usage">{c.usage}</p>}
            </div>
          );
        })}
        <Add show={canEdit && list.length < LIMITS.brand_colors} className="st-add st-add-color" onClick={() => ed.addRow('brand_colors')}>Agregar color</Add>
      </div>
      {!canEdit && !list.length && <p className="muted small">Sin completar.</p>}
    </Sec>
  );
}

// ---------------------------------------------------------------- 8: tipografías y archivos
export function BrandAssetsSection({ ed }: { ed: Ed }) {
  const fonts = rows(ed, 'typography'), files = rows(ed, 'assets'), { canEdit, tried } = ed;
  return (
    <Sec ed={ed} k="brand_assets" title="Tipografías y archivos de marca">
      <h3 className="st-h3">Tipografías</h3>
      <div className="st-rows" data-list="typography">
        {fonts.map((t, i) => (
          <div key={t._k} className="st-font" data-row>
            <p className="st-font-sample" style={{ fontFamily: fontStack(t.name) }}>{(t.name || 'Tipografía') + ' · Aa Bb Cc 0123'}</p>
            {canEdit ? (
              <div className="st-grid3">
                <label className="st-lab grow"><span>Tipografía</span><input className="input sm" maxLength={80} placeholder="Nombre (Montserrat)" value={t.name} onChange={e => ed.setRow('typography', i, { name: e.target.value })}
                  aria-label={'Nombre de la tipografía ' + (i + 1)} aria-invalid={tried && !String(t.name || '').trim()} /></label>
                <label className="st-lab grow"><span>Uso</span><input className="input sm" maxLength={120} placeholder="Uso (títulos, textos…)" value={t.usage} onChange={e => ed.setRow('typography', i, { usage: e.target.value })}
                  aria-label={'Uso de ' + (t.name || 'la tipografía')} /></label>
                <div className="row gap-xs">
                  <label className="st-lab grow"><span>Link</span><input className="input sm grow" type="url" inputMode="url" maxLength={500} placeholder="https://fonts.google.com/…" value={t.url}
                    onChange={e => ed.setRow('typography', i, { url: e.target.value.trim() })} aria-invalid={!!t.url && !httpsUrl(t.url)} aria-label={'Link de ' + (t.name || 'la tipografía')} /></label>
                  <button type="button" className="btn" data-variant="ghost" data-size="icon-sm" onClick={() => ed.removeRow('typography', i)} aria-label={'Quitar ' + (t.name || 'la tipografía')}><Icon name="trash" /></button>
                </div>
              </div>
            ) : (
              <div className="row xs muted gap-sm"><span>{t.usage}</span>
                {httpsUrl(t.url) && <a href={t.url} target="_blank" rel="noopener noreferrer" className="link-u">Ver la tipografía<span className="sr-only"> (se abre en otra pestaña)</span></a>}</div>
            )}
          </div>
        ))}
        {!fonts.length && !canEdit && <p className="muted small">Sin tipografías.</p>}
        <Add show={canEdit && fonts.length < LIMITS.typography} onClick={() => ed.addRow('typography')}>Agregar tipografía</Add>
        {fonts.length > 0 && <p className="muted xs">La muestra usa la letra real solo si está instalada en esta computadora.</p>}
      </div>
      <h3 className="st-h3">Archivos de marca <span className="muted xs">logos, manual, banco de fotos, plantillas</span></h3>
      <div className="st-rows" data-list="assets">
        {files.map((a, i) => (
          <div key={a._k} className="st-asset" data-row>
            {canEdit ? (
              <div className="st-grid2">
                <label className="st-lab grow"><span>Nombre del archivo</span><input className="input sm" maxLength={120} placeholder="Nombre (Logo principal en SVG)" value={a.label}
                  onChange={e => ed.setRow('assets', i, { label: e.target.value })} aria-label={'Nombre del archivo ' + (i + 1)} aria-invalid={tried && !String(a.label || '').trim()} /></label>
                <div className="row gap-xs">
                  <label className="st-lab grow"><span>Link</span><input className="input sm grow" type="url" inputMode="url" maxLength={500} placeholder="https://drive.google.com/…" value={a.url}
                    onChange={e => ed.setRow('assets', i, { url: e.target.value.trim() })} aria-invalid={!!a.url && !httpsUrl(a.url)} aria-label={'Link de ' + (a.label || 'el archivo')} /></label>
                  {httpsUrl(a.url) && <a className="btn" data-variant="outline" data-size="icon-sm" href={a.url} target="_blank" rel="noopener noreferrer" aria-label={'Abrir ' + (a.label || 'el archivo') + ' en otra pestaña'}><Icon name="external" /></a>}
                  <button type="button" className="btn" data-variant="ghost" data-size="icon-sm" onClick={() => ed.removeRow('assets', i)} aria-label={'Quitar ' + (a.label || 'el archivo')}><Icon name="trash" /></button>
                </div>
              </div>
            ) : (
              <a className="st-asset-link" href={httpsUrl(a.url) ? a.url : undefined} target="_blank" rel="noopener noreferrer">
                <Icon name="file" className="i sm" /><span>{a.label}</span><Icon name="external" className="i sm muted" /><span className="sr-only"> (se abre en otra pestaña)</span></a>
            )}
          </div>
        ))}
        {!files.length && !canEdit && <p className="muted small">Sin archivos.</p>}
        <Add show={canEdit && files.length < LIMITS.assets} onClick={() => ed.addRow('assets')}>Agregar archivo</Add>
      </div>
    </Sec>
  );
}

// ---------------------------------------------------------------- 9: pilares
export function PillarsSection({ ed }: { ed: Ed }) {
  const list = rows(ed, 'content_pillars'), { canEdit, tried } = ed, total = pillarSum(list);
  const share = (p: FormRow) => Number(p.share_pct) || 0;
  return (
    <Sec ed={ed} k="content_pillars" title="Pilares de contenido">
      <p className="muted xs st-hint">Los grandes temas de la marca y qué parte del contenido ocupa cada uno.</p>
      {list.length > 0 && (<>
        <div className="st-pillbar" role="img" aria-label={'Reparto: ' + list.map(p => (p.name || 'Sin nombre') + ' ' + share(p) + ' %').join(', ')}>
          {list.map((p, i) => <span key={p._k} style={{ ['--h' as string]: pillarHue(i), width: Math.min(100, share(p)) + '%' }} title={(p.name || 'Sin nombre') + ': ' + share(p) + ' %'} />)}
        </div>
        <p className={'xs ' + (total > 100 ? 'danger' : total === 100 ? 'success' : 'muted')} aria-live="polite">
          {total > 100 ? 'Suman ' + total + ' %: no pueden pasar de 100 %.' : total === 100 ? 'Suman 100 %.' : 'Suman ' + total + ' % · quedan ' + (100 - total) + ' % sin asignar.'}</p>
      </>)}
      <div className="st-rows" data-list="content_pillars">
        {list.map((p, i) => (
          <div key={p._k} className="st-pillar" data-row style={{ ['--h' as string]: pillarHue(i) }}>
            {canEdit ? (
              <div className="st-pillar-fields">
                <label className="st-lab grow"><span>Nombre del pilar</span><input className="input sm" maxLength={80} placeholder="Nombre (Producto del día)" value={p.name}
                  onChange={e => ed.setRow('content_pillars', i, { name: e.target.value })} aria-label={'Nombre del pilar ' + (i + 1)} aria-invalid={tried && !String(p.name || '').trim()} /></label>
                <label className="st-pct-in st-lab"><span>Porcentaje</span><span className="st-pct-w input-unit"><input className="input sm tnum" type="number" min={0} max={100} step={5} inputMode="numeric" value={p.share_pct}
                  onChange={e => ed.setRow('content_pillars', i, { share_pct: e.target.value === '' ? '' : Number(e.target.value) })} aria-label={'Porcentaje de ' + (p.name || 'el pilar')} /><span className="unit">%</span></span></label>
                <label className="st-lab grow st-span2"><span>Descripción</span><input className="input sm" maxLength={300} placeholder="De qué se trata" value={p.description}
                  onChange={e => ed.setRow('content_pillars', i, { description: e.target.value })} aria-label={'Descripción de ' + (p.name || 'el pilar')} /></label>
                <button type="button" className="btn" data-variant="ghost" data-size="icon-sm" onClick={() => ed.removeRow('content_pillars', i)} aria-label={'Quitar ' + (p.name || 'el pilar')}><Icon name="trash" /></button>
              </div>
            ) : (
              <div className="st-pillar-ro"><div><strong>{p.name}</strong>{p.description && <span className="muted small">{' · ' + p.description}</span>}</div><b className="tnum">{share(p) + ' %'}</b></div>
            )}
          </div>
        ))}
        {!list.length && !canEdit && <p className="muted small">Sin completar.</p>}
        <Add show={canEdit && list.length < LIMITS.content_pillars} onClick={() => ed.addRow('content_pillars')}>Agregar pilar</Add>
      </div>
    </Sec>
  );
}

// ---------------------------------------------------------------- 10: canales
export function ChannelsSection({ ed }: { ed: Ed }) {
  const list = rows(ed, 'channels'), { canEdit, view } = ed;
  const perWeek = list.reduce((a, c) => a + (Number(c.frequency_per_week) || 0), 0);
  const toggle = (i: number, c: FormRow, x: string) => ed.setRow('channels', i, { formats: c.formats.includes(x) ? c.formats.filter((y: string) => y !== x) : [...c.formats, x] });
  return (
    <Sec ed={ed} k="channels" title="Canales y frecuencia" aside={perWeek > 0 && <span className="muted xs">{view.fmt.num(perWeek, 1) + ' publicaciones por semana'}</span>}>
      <div className="st-channels" data-list="channels">
        {list.length > 0 && <div className="st-ch-head hide-sm" aria-hidden="true"><span>Canal</span><span>Por semana</span><span>Formatos</span><span>Notas</span><span /></div>}
        {list.map((c, i) => {
          const name = lbl('contentChannel', c.channel);
          return (
            <div key={c._k} className="st-ch" data-row>
              <select className="select sm" value={c.channel} disabled={!canEdit} aria-label={'Canal de la fila ' + (i + 1)} onChange={e => ed.setRow('channels', i, { channel: e.target.value })}>
                <option value="">Elegí el canal</option>
                {CHANNELS.map(x => <option key={x} value={x}>{lbl('contentChannel', x)}</option>)}
              </select>
              <input className="input sm tnum" type="number" min={0} max={100} step={1} inputMode="decimal" placeholder="0" value={c.frequency_per_week} disabled={!canEdit}
                onChange={e => ed.setRow('channels', i, { frequency_per_week: e.target.value === '' ? '' : Number(e.target.value) })} aria-label={'Publicaciones por semana en ' + name} />
              <div className="st-formats" role="group" aria-label={'Formatos de ' + name}>
                {FORMATS.filter(x => canEdit || c.formats.includes(x)).map(x => (
                  <button key={x} type="button" className="st-fmt" aria-pressed={c.formats.includes(x)} disabled={!canEdit} onClick={() => toggle(i, c, x)}>{lbl('contentFormat', x)}</button>
                ))}
              </div>
              <input className="input sm" maxLength={300} placeholder="Notas" value={c.notes} disabled={!canEdit} onChange={e => ed.setRow('channels', i, { notes: e.target.value })} aria-label={'Notas de ' + name} />
              {canEdit && <button type="button" className="btn" data-variant="ghost" data-size="icon-sm" onClick={() => ed.removeRow('channels', i)} aria-label={'Quitar ' + name}><Icon name="trash" /></button>}
            </div>
          );
        })}
        {!list.length && !canEdit && <p className="muted small">Sin completar.</p>}
        <Add show={canEdit && list.length < LIMITS.channels} onClick={() => ed.addRow('channels')}>Agregar canal</Add>
      </div>
    </Sec>
  );
}

// ---------------------------------------------------------------- 11: qué sí / qué no
export function DosSection({ ed }: { ed: Ed }) {
  const { form, canEdit, preview } = ed, editing = canEdit && !preview.dos_donts;
  const col = (k: 'dos' | 'donts', label: string, icon: string, tone: string, ph: string) => (
    <div className={'field ' + (k === 'dos' ? 'st-do' : 'st-dont')}><label className="label" htmlFor={'st-' + k}><Icon name={icon} className={'i sm ' + tone} />{label}</label>
      {editing ? <textarea className="textarea" id={'st-' + k} rows={4} maxLength={LIMITS.text} value={form[k]} placeholder={ph} onChange={e => ed.set(k, e.target.value)} />
        : lines(form[k]).length ? <ul className={'st-checks ' + (k === 'dos' ? 'ok' : 'no')}>{lines(form[k]).map((x, i) => <li key={i}>{x}</li>)}</ul>
          : <span className="muted small">Sin completar.</span>}
    </div>
  );
  return (
    <Sec ed={ed} k="dos_donts" title="Qué sí y qué no" aside={<PreviewToggle ed={ed} k="dos_donts" />}>
      <p className="muted xs st-hint">Una idea por línea.</p>
      <div className="st-dd">
        {col('dos', 'Qué sí', 'check', 'success', '- Mostrar las manos que amasan\n- Precios claros en las promos')}
        {col('donts', 'Qué no', 'x', 'danger', '- Fotos de stock\n- Hablar de dietas')}
      </div>
    </Sec>
  );
}

// ---------------------------------------------------------------- 12: competencia
export function CompetitorsSection({ ed }: { ed: Ed }) {
  const list = rows(ed, 'competitors'), { canEdit, tried } = ed;
  return (
    <Sec ed={ed} k="competitors" title="Competencia y referentes">
      <p className="muted xs st-hint">Marcas que miramos: qué hacen bien y qué no.</p>
      <div className="st-rows" data-list="competitors">
        {list.map((c, i) => (
          <div key={c._k} className="st-comp" data-row>
            {canEdit ? (
              <div className="st-grid3">
                <label className="st-lab grow"><span>Referente</span><input className="input sm" maxLength={120} placeholder="Nombre" value={c.name} onChange={e => ed.setRow('competitors', i, { name: e.target.value })}
                  aria-label={'Nombre del referente ' + (i + 1)} aria-invalid={tried && !String(c.name || '').trim()} /></label>
                <label className="st-lab grow"><span>Link</span><input className="input sm" type="url" inputMode="url" maxLength={500} placeholder="https://instagram.com/…" value={c.url}
                  onChange={e => ed.setRow('competitors', i, { url: e.target.value.trim() })} aria-invalid={!!c.url && !httpsUrl(c.url)} aria-label={'Link de ' + (c.name || 'el referente')} /></label>
                <div className="row gap-xs"><label className="st-lab grow"><span>Notas</span><input className="input sm grow" maxLength={300} placeholder="Qué miramos" value={c.notes}
                  onChange={e => ed.setRow('competitors', i, { notes: e.target.value })} aria-label={'Notas de ' + (c.name || 'el referente')} /></label>
                  <button type="button" className="btn" data-variant="ghost" data-size="icon-sm" onClick={() => ed.removeRow('competitors', i)} aria-label={'Quitar ' + (c.name || 'el referente')}><Icon name="trash" /></button></div>
              </div>
            ) : (
              <div className="small">{httpsUrl(c.url) ? <a href={c.url} target="_blank" rel="noopener noreferrer" className="link-u"><strong>{c.name}</strong></a> : <strong>{c.name}</strong>}
                {c.notes && <span className="muted">{' · ' + c.notes}</span>}</div>
            )}
          </div>
        ))}
        {!list.length && !canEdit && <p className="muted small">Sin completar.</p>}
        <Add show={canEdit && list.length < LIMITS.competitors} onClick={() => ed.addRow('competitors')}>Agregar referente</Add>
      </div>
    </Sec>
  );
}

// ---------------------------------------------------------------- 13 y 14: hashtags y notas
export function HashtagsNotesSections({ ed }: { ed: Ed }) {
  const { form, canEdit } = ed;
  return (<>
    <Sec ed={ed} k="hashtags" title="Hashtags">
      {canEdit ? <textarea className="textarea mono st-text" rows={2} maxLength={LIMITS.text} value={form.hashtags} placeholder="#MiMarca #MiBarrio" aria-labelledby="st-h-hashtags" onChange={e => ed.set('hashtags', e.target.value)} />
        : <p className="small mono st-tags">{form.hashtags || 'Sin completar.'}</p>}
    </Sec>
    <Sec ed={ed} k="notes" title="Notas internas" aside={<span className="badge" data-variant="outline"><Icon name="lock" className="i sm" />Solo el equipo</span>}>
      <p className="muted xs st-hint" id="st-hint-notes">No aparecen en el portal del cliente ni en el PDF.</p>
      {canEdit ? <textarea className="textarea st-text" rows={3} maxLength={LIMITS.text} value={form.notes} placeholder="Fechas clave, acuerdos, cosas a tener en cuenta…" aria-labelledby="st-h-notes" aria-describedby="st-hint-notes" onChange={e => ed.set('notes', e.target.value)} />
        : <Blocks text={form.notes} empty="Sin notas." />}
    </Sec>
  </>);
}
