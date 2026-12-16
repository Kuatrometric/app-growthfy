// Editor de la estrategia de un cliente: índice con la completitud, el documento (secciones 1 a 17), la barra de guardado, los cambios de
// estado (borrador → enviada al cliente → aprobada), el historial, la investigación con IA y el PDF.
// Las mismas reglas que apps/app/features/strategy/strategy.js; lo puro es de packages/client/src/strategy/model.js y la base valida de nuevo.
import { useEffect, useMemo, useRef, useState } from 'react';
import { isSubmitShortcut, shortcutBlocked, useShortcuts } from '@growthfy/react';
import { brandMark, contactLines } from '@growthfy/core/brand.js';
import { docAgency, pageFooterCss, preloadImage } from '@growthfy/core/proposals.js';
import { EXTRA_SECTIONS, LIMITS, SECTIONS, SECTION_FIELDS, changedSections, emptyStrategy, httpsUrl, missingSections, strategyCompleteness, validHex } from '@growthfy/core/strategy.js';
import { isLogoAsset } from '@growthfy/core/creative.js';
import {
  ACTION_ICON, ACTION_LABEL, ALL_SECTIONS, NEW_ROW, NO_EDIT, STATUS_ACTIONS, STATUS_CLASS, STATUS_ICON, STATUS_LABEL,
  applyResearch, audienceRow, canon, cleanForm, fullError, isList, newByName, rowKey, sectionErrors, statusOf, toForm, txt,
} from '@growthfy/client/strategy/model.js';
import { ConfirmDialog } from '../../../components/confirm-dialog.tsx';
import { Icon } from '../../../components/icon.tsx';
import { isMac } from '../../../lib/env.ts';
import { toast } from '../../../lib/toast.ts';
import { useCreative } from '../api/get-strategy.ts';
import { explain, type StrategyActions } from '../api/strategy-actions.ts';
import type { Form, FormRow, Research, Revision, StClient, Strategy } from '../types.ts';
import { AiDrawer } from './ai-drawer.tsx';
import { AssetsSection, AudiencesSection, ProductsSection, type Ask } from './creative-sections.tsx';
import {
  BrandAssetsSection, ChannelsSection, ColorsSection, CompetitorsSection, DosSection, HashtagsNotesSections, PillarsSection, TextSections, type Ed,
} from './form-sections.tsx';
import { HistoryDrawer } from './history-drawer.tsx';
import { PrintSheet, type Sheet } from './print-sheet.tsx';
import { hueStyle, initials, type StrategyView } from './view.ts';

interface Props {
  client: StClient;
  view: StrategyView;
  actions: StrategyActions;
  /** Se entró desde la ficha del cliente: «volver» lleva ahí. */
  fromClient: boolean;
  onBack: () => void;
  /** Avisa si hay cambios sin guardar (la ruta pregunta antes de irse a otra pantalla). */
  onDirtyChange?: (dirty: boolean) => void;
}

interface Confirm { title: string; desc: string; ok: string; run: () => void | Promise<void>; destructive: boolean }

const formKey = (f: Form) => canon(cleanForm(f));

export function StrategyEditor({ client, view, actions, fromClient, onBack, onDirtyChange }: Props) {
  const { fmt, canEdit } = view;
  const cid = client.id;
  const listed = view.strategyOf(cid);
  const creativeQuery = useCreative(view.tid, cid);
  const creative = creativeQuery.data ?? { products: [], audiences: [], assets: [] };

  const [base, setBaseState] = useState<Strategy | null>(listed);
  const [form, setForm] = useState<Form>(() => toForm(listed ?? emptyStrategy(cid)));
  const [original, setOriginal] = useState(() => formKey(form));
  const [note, setNote] = useState('');
  const [preview, setPreview] = useState<Record<string, boolean>>({});
  const [tried, setTried] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [busy, setBusy] = useState(false);
  const [active, setActive] = useState('summary');
  const [copied, setCopied] = useState('');
  const [ask, setAsk] = useState<Confirm | null>(null);
  const [history, setHistory] = useState(false);
  const [ai, setAi] = useState(false);
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const formRef = useRef(form);
  formRef.current = form;

  const fields = useMemo(() => cleanForm(form), [form]);
  const dirty = canon(fields) !== original;
  const errs = tried ? sectionErrors(fields) : {};
  const pct = strategyCompleteness(fields) as number;
  const missing = missingSections(fields) as string[];
  const resetsApproval = base?.status === 'approved' && (changedSections(base, fields) as string[]).length > 0;
  const st = statusOf(base);
  const statusActions = base && canEdit ? STATUS_ACTIONS[base.status] ?? [] : [];

  const setBase = (s: Strategy | null) => {
    const f = toForm(s ?? emptyStrategy(cid));
    setBaseState(s); setForm(f); setOriginal(formKey(f)); setTried(false); setSaveError('');
  };

  // Si la estrategia cambió en otro lado (otra pestaña, el portal) y no hay cambios sin guardar, se muestra la nueva.
  const live = useRef({ base, dirty });
  live.current = { base, dirty };
  useEffect(() => {
    const { base: b, dirty: d } = live.current;
    if ((listed?.version !== b?.version || listed?.status !== b?.status || listed?.share_in_portal !== b?.share_in_portal) && !d) setBase(listed);
    else if (listed) setBaseState(listed);
  }, [listed]);

  useEffect(() => { onDirtyChange?.(dirty && canEdit); }, [dirty, canEdit]);
  useEffect(() => () => onDirtyChange?.(false), []);
  useEffect(() => { document.getElementById('st-ed-title')?.focus({ preventScroll: true }); window.scrollTo({ top: 0 }); }, []);

  // El índice sigue la sección que se está leyendo.
  useEffect(() => {
    if (!('IntersectionObserver' in window) || !root.current) return;
    const observer = new IntersectionObserver(es => {
      const vis = es.filter(e => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
      const key = (vis?.target as HTMLElement | undefined)?.dataset.sec;
      if (!key) return;
      setActive(key);
      if (matchMedia('(max-width: 64rem)').matches) requestAnimationFrame(() => {
        const b = root.current?.querySelector<HTMLElement>('.st-toc button.on'); b?.parentElement?.parentElement?.scrollTo({ left: b.offsetLeft - 16, behavior: 'smooth' });
      });
    }, { rootMargin: '-80px 0px -65% 0px' });
    root.current.querySelectorAll('.st-sec').forEach(el => observer.observe(el));
    return () => observer.disconnect();
  }, [base !== null || canEdit]);

  const confirm: Ask = (title, desc, ok, run, destructive = false) => setAsk({ title, desc, ok, run, destructive });

  // ---- formulario
  const ed: Ed = {
    form, canEdit, tried, errs, preview, view, copied,
    togglePreview: k => setPreview(p => ({ ...p, [k]: !p[k] })),
    set: (k, v) => setForm(f => ({ ...f, [k]: v })),
    setRow: (k, i, patch) => setForm(f => ({ ...f, [k]: (f[k] as FormRow[]).map((r, j) => (j === i ? { ...r, ...patch } : r)) })),
    addRow: k => {
      if ((form[k] as FormRow[]).length >= (LIMITS as Record<string, number>)[k]!) { toast('error', 'Llegaste al máximo', `Hasta ${(LIMITS as Record<string, number>)[k]} elementos en esta sección.`); return; }
      setForm(f => ({ ...f, [k]: [...f[k], { ...NEW_ROW[k]!(), _k: rowKey() }] }));
      requestAnimationFrame(() => { const list = root.current?.querySelectorAll(`[data-list="${k}"] [data-row]`); list?.[list.length - 1]?.querySelector<HTMLElement>('input:not([type=color]), select')?.focus(); });
    },
    removeRow: (k, i) => setForm(f => ({ ...f, [k]: (f[k] as FormRow[]).filter((_, j) => j !== i) })),
    moveRow: (k, i, d) => setForm(f => {
      const a = [...f[k] as FormRow[]], j = i + d;
      if (j < 0 || j >= a.length) return f;
      [a[i], a[j]] = [a[j]!, a[i]!];
      return { ...f, [k]: a };
    }),
    secNum: key => ALL_SECTIONS.findIndex(s => s.key === key) + 1,
    copyHex: async hex => {
      if (!validHex(hex)) return;
      const h = hex.toUpperCase();
      try { await navigator.clipboard.writeText(h); setCopied(h); toast('success', 'Color copiado', h); setTimeout(() => setCopied(c => (c === h ? '' : c)), 1600); }
      catch { toast('info', 'Copialo a mano', h); }
    },
  };

  const goSection = (key: string) => {
    const el = document.getElementById('st-sec-' + key);
    if (!el) return;
    setActive(key);
    el.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
    el.querySelector<HTMLElement>('textarea, input, select, button.st-add')?.focus({ preventScroll: true });
  };
  const has = (key: string) => (SECTION_FIELDS as Record<string, string[]>)[key]!.some(k => (isList(k) ? (fields[k] || []).length > 0 : !!fields[k]));
  const index = [
    ...(SECTIONS as { key: string; label: string }[]).map((s, i) => ({ ...s, n: i + 1, done: has(s.key), counts: true })),
    ...(EXTRA_SECTIONS as { key: string; label: string }[]).map((s, i) => ({ ...s, n: SECTIONS.length + i + 1, done: has(s.key), counts: false })),
    { key: 'products', label: 'Catálogo de productos', n: ALL_SECTIONS.length + 1, done: creative.products.length > 0, counts: false },
    { key: 'audiences', label: 'Públicos detallados', n: ALL_SECTIONS.length + 2, done: creative.audiences.length > 0, counts: false },
    { key: 'creative_assets', label: 'Activos creativos', n: ALL_SECTIONS.length + 3, done: creative.assets.length > 0, counts: false },
  ];
  const firstError = ALL_SECTIONS.find(s => errs[s.key])?.key ?? null;

  // ---- guardar
  /** Guarda (si estaba aprobada y cambia, primero pregunta). `then` sigue con la fila guardada (cambiar el estado después de guardar). */
  const save = (then?: (row: Strategy) => void) => {
    if (!canEdit) { toast('error', 'Sin permiso', NO_EDIT); return; }
    if (busy) return;
    setTried(true);
    const err = fullError(fields);
    if (err) {
      const all = sectionErrors(fields), bad = ALL_SECTIONS.filter(s => all[s.key]);
      setSaveError(bad.length ? (bad.length === 1 ? 'Hay un error en «' + bad[0]!.label + '».' : 'Hay ' + bad.length + ' errores: ' + bad.map(s => '«' + s.label + '»').join(', ') + '.') : err);
      if (bad[0]) { const k = bad[0].key; requestAnimationFrame(() => goSection(k)); }
      return;
    }
    setSaveError('');
    if (resetsApproval) {
      confirm('La estrategia está aprobada', 'Si guardás estos cambios vuelve a «Borrador» y hay que aprobarla de nuevo (desde acá o desde el portal del cliente).', 'Guardar y volver a borrador', () => doSave(then));
      return;
    }
    void doSave(then);
  };
  const doSave = async (then?: (row: Strategy) => void) => {
    setBusy(true); setSaveError('');
    const isNew = !base, reset = resetsApproval;
    try {
      const row = await actions.save(cid, fields, txt(note) || null);
      setBase(row); setNote('');
      toast(reset ? 'info' : 'success', isNew ? 'Estrategia creada' : reset ? 'Volvió a borrador' : 'Estrategia guardada',
        reset ? 'Cambiaste una estrategia aprobada: hay que volver a aprobarla.' : 'Versión ' + row.version + ' · ' + client.name);
      setBusy(false);
      then?.(row);
      return;
    } catch (e) { setSaveError(explain(e)); }
    setBusy(false);
  };
  const discard = () => { setBase(base); setNote(''); };

  // ---- estados
  const requestStatus = (to: string) => {
    if (busy) return;
    if (dirty) { save(() => proceed(to)); return; }   // primero se guardan los cambios; después se cambia el estado
    proceed(to);
  };
  const proceed = (to: string) => {
    const go = () => (to === 'in_review' ? void checkPortal() : void applyStatus(to));
    if (to !== 'draft' && missing.length) {   // incompleta: no se manda ni se aprueba sin avisar qué falta
      confirm('La estrategia está incompleta', 'Faltan ' + fmt.plural(missing.length, 'sección', 'secciones') + ': ' + missing.join(', ') + '. '
        + (to === 'in_review' ? '¿La enviás al cliente igual?' : '¿La marcás como aprobada igual? Queda registrado que la aprobó el equipo, no el cliente.'),
      to === 'in_review' ? 'Enviar igual' : 'Aprobar igual', go);
      return;
    }
    go();
  };
  /** Antes de enviar: el cliente solo la ve y la aprueba con un link de portal activo. Si no hay, se ofrece crearlo. */
  const checkPortal = async () => {
    let ok = true;
    try { ok = await actions.portalLink(cid); } catch { /* si no se puede saber, se envía como antes */ }
    if (ok) { void applyStatus('in_review'); return; }
    const can = view.canPortal;   // clientes:portal crea el link si no hay (20261223000300)
    confirm(client.name + ' todavía no tiene portal', 'Sin un link de portal, el cliente no puede ver la estrategia ni aprobarla.'
      + (can ? ' Podés crear el link y enviarla ahora.' : ' Pedile a quien administra los clientes que cree el link (Clientes → Resumen → Portal del cliente).'),
    can ? 'Crear link y enviar' : 'Enviar igual', async () => {
      if (can) {
        try { await actions.createPortalLink(cid, 'Portal de ' + client.name); }
        catch (e) { toast('error', 'No se pudo crear el link del portal', explain(e)); return; }
      }
      await applyStatus('in_review', can ? 'portal' : 'noportal');
    });
  };
  const applyStatus = async (to: string, via = '') => {
    setBusy(true);
    try {
      const row = await actions.setStatus(cid, to);
      setBaseState(row);
      const next = { ...formRef.current, share_in_portal: row.share_in_portal !== false };
      setForm(next); setOriginal(formKey(next));
      const detail = to === 'in_review' ? (via === 'noportal' ? 'Ojo: el cliente no tiene link de portal, así que todavía no la puede ver.' : row.share_in_portal ? 'El cliente la ve y la aprueba desde su portal.' : 'Ojo: no se muestra en el portal. Activá «Mostrar en el portal» para que la vea.')
        : to === 'approved' ? 'Aprobada por ' + (row.approved_by_name || view.me?.name || '') : 'Podés seguir editándola.';
      toast(to === 'in_review' && (!row.share_in_portal || via === 'noportal') ? 'info' : 'success', STATUS_LABEL[to] ?? to, detail);
    } catch (e) { toast('error', 'No se pudo cambiar el estado', explain(e)); }
    setBusy(false);
  };

  // ---- historial
  const restore = (r: Revision, done: () => void) => {
    confirm('¿Restaurar la versión ' + r.version + '?', 'El contenido vuelve a como estaba en esa versión y se guarda como una versión nueva (la actual queda en el historial).'
      + (base?.status === 'approved' ? ' Si cambia algo, la estrategia vuelve a borrador.' : '') + (dirty ? ' Los cambios sin guardar se pierden.' : ''), 'Restaurar esta versión', async () => {
      setBusy(true);
      try {
        const row = await actions.restore(cid, r.version);
        setBase(row); done();
        toast('success', 'Versión ' + r.version + ' restaurada', 'Quedó guardada como versión ' + row.version + '.');
      } catch (e) { toast('error', 'No se pudo restaurar', explain(e)); }
      setBusy(false);
    });
  };

  // ---- PDF
  const printDoc = async () => {
    if (!pct) return;
    const session = view.session, ag = docAgency(session.tenant, session.settings ?? {}) as Sheet['agency'];
    const s: Sheet = { s: fields, client: client.name, base, agency: ag, mark: brandMark(ag) as Sheet['mark'], contacts: contactLines(ag) as string[], date: view.today, dirty,
      colors: ((fields.brand_colors ?? []) as { name: string; hex: string }[]).filter(x => validHex(x.hex)),
      pageCss: pageFooterCss(`${ag.name} · Manual de marca y estrategia · ${client.name}`, '16mm 16mm 20mm') as string };
    if (s.mark.kind === 'logo' && s.mark.url) await preloadImage(s.mark.url);
    setHistory(false); setAi(false);
    setSheet(s);
  };
  useEffect(() => {
    if (!sheet) return;
    const done = () => { document.body.classList.remove('gf-printing-web-strat'); setSheet(null); };
    document.body.classList.add('gf-printing-web-strat');
    window.addEventListener('afterprint', done, { once: true });
    window.print();
    return () => { window.removeEventListener('afterprint', done); document.body.classList.remove('gf-printing-web-strat'); };
  }, [sheet]);

  // ---- investigación con IA
  const applyAi = async (r: Research, o: { overwrite: boolean; products: boolean; audiences: boolean; url: string }) => {
    setForm(f => applyResearch(f, r, o.overwrite));
    let prods = 0, auds = 0, logo = 0;
    if (o.products) {
      const rows = newByName(r.products ?? [], creative.products).map(p => ({ client_id: cid, name: txt(p.name), summary: p.summary || '', price_text: p.price_text || '',
        highlights: Array.isArray(p.highlights) ? p.highlights : [], active: true }));
      if (rows.length) { try { prods = (await actions.saveProductsBulk(rows)).length; } catch { /* seguir con el resto */ } }
    }
    if (o.audiences) {
      const rows = newByName(r.audiences ?? [], creative.audiences).map(a => audienceRow(a, cid, null));
      if (rows.length) { try { auds = (await actions.saveAudiencesBulk(rows)).length; } catch { /* seguir con el resto */ } }
    }
    if (r.logo_url && /^https:\/\//i.test(r.logo_url) && !creative.assets.some(a => a.image_url === r.logo_url || isLogoAsset(a))) {
      try {
        await actions.saveAsset(null, { client_id: cid, kind: 'logo', name: 'Logo oficial', description: `Logotipo oficial detectado en ${r.source_url || o.url || 'el sitio web de la marca'}.`,
          image_url: r.logo_url, tags: ['logo', 'identidad'], active: true });
        logo = 1;
      } catch { /* opcional */ }
    }
    setAi(false);
    const extras = [prods ? fmt.plural(prods, 'producto', 'productos') : '', auds ? fmt.plural(auds, 'público', 'públicos') : '', logo ? 'el logo oficial' : ''].filter(Boolean).join(', ');
    toast('success', 'Investigación aplicada', extras ? `Revisá los campos y guardá la estrategia. Se sumaron ${extras}.` : 'Revisá los campos y guardá la estrategia.');
  };

  // ---- atajos: ⌘↵ guarda, H historial, P imprimir, Esc vuelve
  useShortcuts(e => {
    if (isSubmitShortcut(e) && !ask) { e.preventDefault(); if (dirty && canEdit) save(); return; }
    if (shortcutBlocked(e)) return;
    const k = e.key.toLowerCase();
    if (k === 'h' && base) { e.preventDefault(); setHistory(true); }
    else if (k === 'p') { e.preventDefault(); void printDoc(); }
    else if (e.key === 'Escape') { e.preventDefault(); onBack(); }
  });

  const approvedText = (() => {
    if (!base?.approved_at) return '';
    const n = base.approved_by_name, inside = !!n && view.members.some(m => m.name === n);
    return (inside ? 'Aprobada internamente por ' + n : 'Aprobada por ' + (n ? n + ' (cliente, desde el portal)' : 'el cliente')) + ' el ' + fmt.fmtLong(fmt.dayIn(base.approved_at));
  })();
  const metaText = !base ? 'Todavía no tiene estrategia: completá lo que sepas y guardá. Queda como borrador.'
    : 'Versión ' + base.version + ' · actualizada ' + fmt.relTime(base.updated_at) + (view.memberName(base.updated_by) ? ' por ' + view.memberName(base.updated_by) : '');
  const cProps = { cid, creative, canEdit, actions, view, ask: confirm, goSection };

  return (
    <div className="st-editor" ref={root}>
      <header className="st-ed-head">
        <button type="button" className="link-btn small st-back" onClick={onBack}><Icon name="arrow-right" className="i sm rot-180" /><span>{fromClient ? 'Ficha de ' + client.name : 'Estrategias'}</span></button>
        <div className="st-ed-top">
          <span className="client-mark xl" style={hueStyle(cid)} aria-hidden="true">{initials(client.name)}</span>
          <div className="st-min0 grow">
            <h1 id="st-ed-title" className="st-ed-title" tabIndex={-1}>{client.name}</h1>
            <div className="row xs muted gap-sm wrap">
              <span className={'badge ' + (STATUS_CLASS[st] ?? '')} data-variant="outline"><Icon name={STATUS_ICON[st] ?? 'minus'} className="i sm" /><span>{STATUS_LABEL[st]}</span></span>
              <span>{metaText}</span>
              {approvedText && <span className="success">{'· ' + approvedText}</span>}
              {!canEdit && <span className="badge" data-variant="outline"><Icon name="lock" className="i sm" />Solo lectura</span>}
            </div>
          </div>
        </div>
        <div className="st-ed-actions">
          {canEdit && <button type="button" className="btn" data-variant="outline" data-size="sm" onClick={() => setAi(true)}><Icon name="sparkles" />Investigar marca con IA</button>}
          {statusActions.map(to => (
            <button key={to} type="button" className="btn" data-size="sm" data-variant={to === 'draft' || (to === 'approved' && statusActions.includes('in_review')) ? 'outline' : undefined} disabled={busy} onClick={() => requestStatus(to)}>
              <Icon name={ACTION_ICON[to] ?? 'check'} /><span>{ACTION_LABEL[to]}</span></button>
          ))}
          {base && <button type="button" className="btn" data-variant="outline" data-size="sm" onClick={() => setHistory(true)}><Icon name="clock" />Historial <kbd className="kbd ml-xs">H</kbd></button>}
          <button type="button" className="btn" data-variant="outline" data-size="sm" onClick={() => void printDoc()} disabled={!pct} title={pct ? '' : 'Completá al menos una sección para imprimir'}>
            <Icon name="file-text" />Imprimir / PDF <kbd className="kbd ml-xs">P</kbd></button>
        </div>
        {!canEdit && <p className="muted xs">No tenés permiso para editar la estrategia.</p>}
        {canEdit && base?.status === 'in_review' && (
          <p className="muted xs"><Icon name="send" className="i sm" /> Enviada al cliente: la puede aprobar desde su portal{!form.share_in_portal && ' (activá «Mostrar en el portal» para que la vea)'}.</p>
        )}
      </header>

      {!base && !canEdit ? (
        <div className="empty-state"><span className="ic"><Icon name="target" /></span>
          <strong>Este cliente todavía no tiene estrategia</strong>
          <span className="small">Cuando alguien del equipo la cargue, la vas a ver acá.</span></div>
      ) : (
        <div className="st-layout">
          <nav className="st-index" aria-label="Secciones de la estrategia">
            <div className="st-meter">
              <div className="row xs"><strong className="grow">Completitud</strong><span className="tnum">{pct + ' %'}</span></div>
              <div className="progress st-bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label="Completitud de la estrategia">
                <span style={{ width: pct + '%' }} className={pct === 100 ? 'full' : undefined} /></div>
              <span className="muted xs">{missing.length ? 'Faltan ' + fmt.plural(missing.length, 'sección', 'secciones') : 'Todas las secciones completas'}</span>
            </div>
            <ol className="st-toc">
              {index.map(s => (
                <li key={s.key} className={s.key === 'dos_donts' ? 'st-toc-sep' : undefined}>
                  <button type="button" className={[active === s.key && 'on', s.done && 'done', errs[s.key] && 'bad', !s.counts && 'extra'].filter(Boolean).join(' ') || undefined}
                    aria-current={active === s.key ? 'true' : undefined} onClick={() => goSection(s.key)}>
                    <span className="st-toc-n" aria-hidden="true">{errs[s.key] ? <Icon name="alert" /> : s.done ? <Icon name="check" /> : <span>{s.n}</span>}</span>
                    <span className="st-toc-l">{s.label}</span>
                    <span className="sr-only">{errs[s.key] ? '(con error)' : s.done ? '(completa)' : '(vacía)'}</span></button></li>
              ))}
            </ol>
            <label className={'st-share' + (form.share_in_portal ? '' : ' off')}>
              <input type="checkbox" role="switch" className="input" checked={!!form.share_in_portal} disabled={!canEdit} onChange={e => ed.set('share_in_portal', e.target.checked)} />
              <span><strong>Mostrar en el portal</strong><span className="muted xs">El cliente la ve (sin las notas internas) y la puede aprobar.</span></span>
            </label>
          </nav>

          <div className="st-doc">
            <TextSections ed={ed} />
            <ColorsSection ed={ed} />
            <BrandAssetsSection ed={ed} />
            <PillarsSection ed={ed} />
            <ChannelsSection ed={ed} />
            <DosSection ed={ed} />
            <CompetitorsSection ed={ed} />
            <HashtagsNotesSections ed={ed} />
            <ProductsSection {...cProps} />
            <AudiencesSection {...cProps} />
            <AssetsSection {...cProps} />

            {canEdit && (dirty || saveError) && (
              <div className={'savebar st-savebar' + (dirty ? ' is-visible' : '')}>
                <div className="st-save-msg small" title={saveError || undefined}>
                  {saveError ? (
                    <span className="danger row gap-xs" role="alert"><Icon name="alert" className="i sm" /><span>{saveError}</span>
                      {firstError && <button type="button" className="link-btn link-u" onClick={() => goSection(firstError)}>Ver</button>}</span>
                  ) : resetsApproval ? <span className="warning">Está aprobada: al guardar vuelve a borrador.</span>
                    : <span>{base ? 'Hay cambios sin guardar' : 'Estrategia nueva sin guardar'}</span>}
                </div>
                {base && <label className="st-note"><span className="sr-only">Nota del cambio (opcional)</span>
                  <input className="input sm" maxLength={500} placeholder="Nota (opcional)" value={note} onChange={e => setNote(e.target.value)} /></label>}
                <button type="button" className="btn" data-variant="outline" data-size="sm" onClick={discard} disabled={busy || !dirty}>Descartar</button>
                <button type="button" className="btn" data-size="sm" onClick={() => save()} disabled={busy || !dirty}>
                  <span>{busy ? 'Guardando…' : base ? 'Guardar' : 'Crear estrategia'}</span><kbd className="kbd ml-xs">{isMac ? '⌘↵' : 'Ctrl↵'}</kbd></button>
              </div>
            )}
          </div>
        </div>
      )}

      <HistoryDrawer open={history} cid={cid} base={base} canEdit={canEdit} busy={busy} view={view} onClose={() => setHistory(false)} onRestore={restore} />
      {ai && <AiDrawer cid={cid} startUrl={form.source_url || (httpsUrl(client.website) ? client.website ?? '' : '')} actions={actions} view={view} onClose={() => setAi(false)} onApply={(r, o) => void applyAi(r, o)} />}
      <ConfirmDialog id="st-ask" open={!!ask} title={ask?.title ?? ''} confirm={ask?.ok ?? ''} destructive={ask?.destructive} onCancel={() => setAsk(null)}
        onConfirm={() => { const run = ask?.run; setAsk(null); void run?.(); }}>{ask?.desc}</ConfirmDialog>
      {sheet && <PrintSheet sheet={sheet} />}
    </div>
  );
}
