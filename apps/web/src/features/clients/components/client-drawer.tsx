// Ficha del cliente: resumen (con el portal), datos (formulario, o lista de datos si es de solo lectura) y las pestañas de contactos, accesos,
// onboarding, historial, estrategia, proyectos, rentabilidad y facturación. Crear un cliente usa el mismo panel; al guardarlo se abre como vista.
// Las pestañas quedan montadas (hidden): así un formulario chico a medio llenar no se pierde al cambiar de pestaña.
import { useCallback, useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from 'react';
import { isSubmitShortcut, useShortcuts } from '@growthfy/react';
import { COUNTRIES, FIELD_LABEL, HEALTH, HEALTH_PACE, STATUSES, STATUS_CLASS, TAX, blankDraft, clientErrors, clientPatch, deleteImpactText, draftOf,
  exportCountryHint, isForeign, normalizeClient, safeHttps } from '@growthfy/client/clients/model.js';
import * as A from '@growthfy/core/agency.js';
import { CURRENCIES } from '@growthfy/core/format.js';
import { confirmsName } from '@growthfy/core/delete.js';
import { cfg } from '../../../lib/env.ts';
import { ConfirmDialog } from '../../../components/confirm-dialog.tsx';
import { Dialog } from '../../../components/dialog.tsx';
import { Icon } from '../../../components/icon.tsx';
import { toast } from '../../../lib/toast.ts';
import { useDetail } from '../api/get-clients.ts';
import { explain, saveErrorText, type ClientActions } from '../api/client-actions.ts';
import type { ClientsData, DeleteImpact, Draft, Row } from '../types.ts';
import { AccessTab, ActivityTab, ContactsTab, OnboardingTab, type Ask, type Common, type Report } from './people-tabs.tsx';
import { BillingTab, ProfitTab, ProjectsTab, StrategyTab, SummaryTab } from './work-tabs.tsx';
import { hueStyle, initials, lbl, type ClientsView } from './view.ts';

/** Qué muestra el panel: un cliente (id) o el formulario de uno nuevo (id null), en una pestaña. `n` lo vuelve a montar. */
export interface Opened { id: string | null; tab?: string; n: number }
const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);

interface Props {
  opened: Opened; data: ClientsData; view: ClientsView; actions: ClientActions;
  /** Vuelve a leer la lista (al crear, para abrir la ficha con el cliente ya en la caché). */
  reload: () => Promise<unknown>;
  onOpen: (o: Opened) => void; onClose: () => void;
}
interface ConfirmBox { title: string; desc: string; label: string; run: () => unknown; destructive?: boolean }
type Del = { impact: DeleteImpact; typed: string; error: string };

export function ClientDrawer({ opened, data, view, actions, reload, onOpen, onClose }: Props) {
  const { fmt, today } = view;
  const tid = (view.session.tenant as { id: string }).id;
  const creating = !opened.id;
  const raw = opened.id ? data.clients.find(c => c.id === opened.id) ?? null : null;
  const current = raw ? view.decorate(raw) : null;
  const cid = current?.id ?? null;

  const keyOf = (d: Draft) => JSON.stringify(normalizeClient(d, today));
  const [draft, setDraft] = useState<Draft>(() => (raw ? draftOf(raw) : blankDraft(view.me?.id ?? '', cfg.CURRENCY || 'ARS')) as Draft);
  const [original, setOriginal] = useState(() => keyOf(draft));
  const [tried, setTried] = useState(false);
  const [error, setError] = useState('');
  const [errField, setErrField] = useState('');
  const [busy, setBusy] = useState(false);
  const [subs, setSubs] = useState<Record<string, { open?: boolean; dirty: boolean }>>({});
  const [box, setBox] = useState<ConfirmBox | null>(null);
  const [discard, setDiscard] = useState(false);
  const [del, setDel] = useState<Del | null>(null);
  const body = useRef<HTMLElement>(null);

  const readOnly = !view.canManage || (!creating && !!current?.archived_at);
  const canEdit = !creating && view.canManage && !current?.archived_at;
  const lockText = creating || view.canManage ? '' : view.canPortal ? 'Datos en solo lectura' : 'Solo lectura';
  const dirty = keyOf(draft) !== original;
  const subDirty = Object.values(subs).some(s => s.dirty);
  const subOpen = Object.values(subs).some(s => s.open);
  const anyDirty = dirty || subDirty;
  const set = (patch: Partial<Draft>) => setDraft(d => ({ ...d, ...patch }));
  const report: Report = useCallback((key, s) => setSubs(x => (x[key]?.dirty === s.dirty && x[key]?.open === s.open ? x : { ...x, [key]: s })), []);
  const ask: Ask = useCallback(b => setBox({ destructive: true, ...b }), []);

  const detail = useDetail(tid, cid);
  const d = detail.data;
  const done = d ? d.items.filter(i => i.done_at).length : 0;
  const clientProjects = data.projects.filter(p => p.client_id === cid && !p.archived_at);
  const tabs = [
    { id: 'resumen', label: 'Resumen' }, { id: 'datos', label: 'Datos' },
    view.canStrategy && { id: 'estrategia', label: 'Estrategia' },
    { id: 'contactos', label: 'Contactos', n: d?.contacts.length },
    { id: 'accesos', label: 'Accesos', n: d?.access.length },
    { id: 'onboarding', label: 'Onboarding', n: d && d.items.length ? done + '/' + d.items.length : null },
    { id: 'actividad', label: 'Actividad', n: d?.activity.length },
    view.canProjects && { id: 'proyectos', label: 'Proyectos', n: clientProjects.length },
    view.canFinance && { id: 'rentabilidad', label: 'Rentabilidad' },
    view.canBilling && { id: 'facturacion', label: 'Facturación' },
  ].filter(Boolean) as { id: string; label: string; n?: number | string | null }[];
  const [tab, setTabState] = useState(() => (creating ? 'datos' : tabs.some(t => t.id === opened.tab) ? opened.tab as string : 'resumen'));
  const [workWanted, setWorkWanted] = useState(() => ['proyectos', 'rentabilidad'].includes(tab));
  const setTab = (id: string, focus = false) => {
    setTabState(id);
    if (['proyectos', 'rentabilidad'].includes(id)) setWorkWanted(true);
    requestAnimationFrame(() => { const b = document.getElementById('cl-tab-' + id); b?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' }); if (focus) b?.focus(); });
  };
  const tabKey = (e: ReactKeyboardEvent) => {
    const ids = tabs.map(t => t.id), i = ids.indexOf(tab);
    const to = e.key === 'ArrowRight' ? ids[(i + 1) % ids.length] : e.key === 'ArrowLeft' ? ids[(i - 1 + ids.length) % ids.length]
      : e.key === 'Home' ? ids[0] : e.key === 'End' ? ids[ids.length - 1] : undefined;
    if (to) { e.preventDefault(); setTab(to, true); }
  };

  // Si el cliente cambió afuera (otra pestaña, otra pantalla) y el formulario no tiene cambios, vuelve a lo guardado.
  const savedKey = raw ? keyOf(draftOf(raw) as Draft) : '';
  useEffect(() => {
    if (!raw || dirty) return;
    const x = draftOf(raw) as Draft; setDraft(x); setOriginal(keyOf(x));
  }, [savedKey]);

  // Al abrir, el foco va al nombre (crear) o al botón de cerrar.
  useEffect(() => { requestAnimationFrame(() => document.getElementById(creating ? 'cl-f-name' : 'cl-close')?.focus()); }, []);

  const errMap: Record<string, string> = tried ? Object.fromEntries((clientErrors(normalizeClient(draft, today)) as { field: string; message: string }[]).map(e => [e.field, e.message])) : {};
  const errCount = Object.keys(errMap).length;
  const formSummary = creating ? (errCount || dirty ? '' : 'Falta el nombre') : dirty ? 'Hay cambios sin guardar' : subDirty ? 'Hay datos sin guardar en esta pestaña' : 'Sin cambios';
  const focusFirstError = () => {
    const el = body.current?.querySelector<HTMLElement>('[aria-invalid="true"]');
    if (el) el.focus(); else body.current?.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const seeError = () => { setTab('datos'); requestAnimationFrame(focusFirstError); };

  const requestClose = () => { if (busy) return; if (anyDirty) setDiscard(true); else onClose(); };
  const resetDraft = () => { if (creating) { requestClose(); return; } if (raw) { const x = draftOf(raw) as Draft; setDraft(x); setOriginal(keyOf(x)); } setTried(false); setError(''); };

  const save = async () => {
    if (busy || readOnly) return;
    setTried(true); setError('');
    const row = normalizeClient(draft, today) as Record<string, unknown>;
    const errs = clientErrors(row) as { field: string; message: string }[], first = errs[0];
    if (first) {
      setError(errs.length === 1 ? first.message : 'Hay ' + errs.length + ' campos para revisar: ' + errs.map(e => (FIELD_LABEL as Record<string, string>)[e.field] || e.field).join(', ') + '.');
      setErrField(first.field); setTabState('datos');
      requestAnimationFrame(focusFirstError);
      return;
    }
    setBusy(true);
    try {
      if (creating) {
        const c = await actions.create(clientPatch(row));
        toast('success', 'Cliente creado', 'Se armó su checklist de onboarding. Ahora sumá contactos y accesos.');
        await reload();
        setBusy(false);
        onOpen({ id: c.id, n: Date.now() });
        return;
      }
      if (!raw) return;
      const saved = await actions.update(raw.id, clientPatch(row, raw as unknown as Record<string, unknown>));
      toast('success', 'Cambios guardados', String(row.name));
      const x = draftOf(saved) as Draft; setDraft(x); setOriginal(keyOf(x)); setTried(false);
    } catch (e) { const t = saveErrorText(e); setError(t); toast('error', 'No se pudo guardar', t); }
    setBusy(false);
  };
  useShortcuts(e => { if (isSubmitShortcut(e) && !box && !discard && !del && !subOpen) { e.preventDefault(); if (dirty && !readOnly) void save(); } }, true);

  const toggleArchive = async () => {
    if (!current || busy) return;
    setBusy(true); setError('');
    try {
      await actions.setArchived(current.id, !current.archived_at);
      toast('success', current.archived_at ? 'Se restauró «' + current.name + '»' : 'Se archivó «' + current.name + '»', current.archived_at ? '' : 'Ya no aparece en la lista. Lo encontrás en «Archivados».');
    } catch (e) { const t = explain(e); setError(t); toast('error', 'No se pudo completar', t); }
    setBusy(false);
  };
  const askArchive = () => {
    if (!current || busy || !view.canAdmin) return;
    if (current.archived_at) { void toggleArchive(); return; }
    ask({ title: '¿Archivar a ' + current.name + '?', label: 'Archivar', run: toggleArchive,
      desc: 'Deja de aparecer en las listas, los selectores y los tableros, junto con sus proyectos, tareas y contenidos' + (view.hoursOn ? ', y ya no se le cargan horas' : '') + '. No se borra nada: podés restaurarlo desde «Archivados».' });
  };
  const askDelete = async () => {
    if (!current || busy || !view.canAdmin) return;
    setBusy(true); setError('');
    try { setDel({ impact: await actions.deletePreview(current.id), typed: '', error: '' }); }
    catch (e) { const t = explain(e); setError(t); toast('error', 'No se pudo eliminar', t); }
    setBusy(false);
  };

  if (!creating && !current) return null;
  const inv = (f: string) => !!errMap[f];
  const err = (f: string) => (errMap[f] ? <p className="field-error" id={'cl-f-' + f + '-err'} role="alert">{errMap[f]}</p> : null);
  const countryOptions = draft.country && !Object.keys(COUNTRIES).includes(draft.country) ? [draft.country, ...Object.keys(COUNTRIES)] : Object.keys(COUNTRIES);
  const currencyOptions = draft.currency && !CURRENCIES.includes(draft.currency) ? [draft.currency, ...CURRENCIES] : CURRENCIES;
  const ownerOptions = data.members.filter(m => m.active !== false || m.id === draft.owner_id);
  const countryName = (c: string) => (COUNTRIES as Record<string, string>)[c] || c;
  const countryHint = exportCountryHint(draft) as string;
  const common = { cid: cid ?? '', view, actions, detail: d, detailLoading: !d && !detail.error, canEdit, ask, report };
  const ownerSelect = (id: string) => (
    <div className="field"><label className="label" htmlFor={id}>Responsable (account)</label>
      <select className="select" id={id} value={draft.owner_id} onChange={e => set({ owner_id: e.target.value })}>
        <option value="">Sin asignar</option>
        {ownerOptions.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}</select></div>
  );

  return (
    <>
      <Dialog open onRequestClose={requestClose} className="drawer cl-drawer" side="right" labelledBy="cl-drawer-title">
        <article>
          <header>
            <div className="row cl-head">
              <span className="client-mark lg" style={hueStyle(cid)} aria-hidden="true">{creating ? '+' : initials(current?.name)}</span>
              <div className="grow cl-min0">
                <div className="cl-title-row"><h2 id="cl-drawer-title" className="title-md cl-title">{creating ? 'Nuevo cliente' : current?.name}</h2>
                  {canEdit && <button type="button" className="btn" data-variant="ghost" data-size="icon-sm" aria-label="Editar nombre y datos del cliente" title="Editar datos"
                    onClick={() => { setTab('datos'); requestAnimationFrame(() => { const f = document.getElementById('cl-f-name') as HTMLInputElement | null; f?.focus(); f?.select(); }); }}><Icon name="pencil" /></button>}
                  {lockText && <span className="badge" data-variant="outline" title={view.canPortal && !view.canManage ? 'Podés copiar y compartir el link del portal. Los datos del cliente los cambia quien administra clientes.' : undefined}>
                    <Icon name="lock" className="i sm" /><span>{lockText}</span></span>}</div>
                {current && (
                  <div className="row xs muted gap-sm wrap">
                    <span className={'badge ' + (STATUS_CLASS[current.status] ?? '')} data-variant="outline">{lbl('clientStatus', current.status)}</span>
                    <span className="row gap-xs"><span className={'pace-dot ' + (HEALTH_PACE[current.health] ?? '')} aria-hidden="true" /><span>{'Salud: ' + lbl('health', current.health)}</span></span>
                    {current.archived_at && <span className="badge" data-variant="outline"><Icon name="inbox" className="i sm" />Archivado</span>}
                  </div>
                )}
                {creating && <p className="muted xs">Al crearlo se arma su checklist de onboarding.</p>}
              </div>
              <button type="button" id="cl-close" className="btn cl-close" data-variant="ghost" data-size="icon-sm" aria-label="Cerrar" onClick={requestClose}><Icon name="x" /></button>
            </div>
            {current && (
              <div className="cl-tabs" role="tablist" aria-label="Secciones del cliente" onKeyDown={tabKey}>
                {tabs.map(t => (
                  <button key={t.id} type="button" role="tab" id={'cl-tab-' + t.id} aria-selected={tab === t.id} aria-controls={'cl-panel-' + t.id} tabIndex={tab === t.id ? 0 : -1} onClick={() => setTab(t.id)}>
                    <span>{t.label}</span>{t.n != null && t.n !== 0 && <span className="cl-tab-n">{t.n}</span>}</button>
                ))}
              </div>
            )}
          </header>

          <section className="drawer-body" ref={body}>
            {current && detail.error && (
              <div className="alert" data-variant="destructive" role="alert"><Icon name="alert" />
                <section><p><span>{'No se pudo cargar la ficha: ' + explain(detail.error)}</span> <button type="button" className="link-btn link-u" onClick={() => void detail.refetch()}>Reintentar</button></p></section></div>
            )}

            {current && <SummaryTab {...common} hidden={tab !== 'resumen'} current={current} onEdit={() => {
              if (canEdit) { setTab('datos'); requestAnimationFrame(() => document.getElementById('cl-f-name')?.focus()); } else setTab('datos');
            }} />}

            <div className="stack-lg" role="tabpanel" id="cl-panel-datos" aria-labelledby="cl-tab-datos" hidden={tab !== 'datos'}>
              {current && readOnly && (
                <dl className="cl-doc">
                  <div><dt>Nombre comercial</dt><dd>{current.name}</dd></div>
                  <div><dt>Razón social</dt><dd>{current.legal_name || '—'}</dd></div>
                  <div><dt>Industria</dt><dd>{current.industry || '—'}</dd></div>
                  <div><dt>Condición fiscal</dt><dd>{lbl('taxCondition', current.tax_condition)}</dd></div>
                  <div><dt>CUIT</dt><dd className="tnum">{current.cuit ? A.fmtCuit(current.cuit) : '—'}</dd></div>
                  <div><dt>País</dt><dd>{countryName(current.country)}</dd></div>
                  <div className="wide"><dt>Domicilio</dt><dd>{current.address || '—'}</dd></div>
                  {isForeign(current) && <div><dt>Identificación tributaria en su país</dt><dd className="tnum">{current.foreign_tax_id || '—'}</dd></div>}
                  <div><dt>{view.canFees || view.canBilling ? 'Moneda de facturación' : 'Moneda'}</dt><dd>{current.currency}</dd></div>
                  <div><dt>Estado</dt><dd>{lbl('clientStatus', current.status)}</dd></div>
                  <div><dt>Salud</dt><dd><span className="row gap-xs"><span className={'pace-dot ' + (HEALTH_PACE[current.health] ?? '')} aria-hidden="true" /><span>{lbl('health', current.health)}</span></span></dd></div>
                  <div><dt>Responsable (account)</dt><dd>{view.memberName(current.owner_id) || 'Sin asignar'}</dd></div>
                  <div><dt>Cliente desde</dt><dd>{current.started_on ? fmt.fmtLong(current.started_on) : '—'}</dd></div>
                  {current.status === 'churned' && <div><dt>Se perdió el</dt><dd>{current.churned_on ? fmt.fmtLong(current.churned_on) : '—'}</dd></div>}
                  <div className="wide"><dt>Web</dt><dd>{safeHttps(current.website)
                    ? <a className="link-u" href={safeHttps(current.website)} target="_blank" rel="noopener noreferrer">{current.website}</a> : <span>{current.website || '—'}</span>}</dd></div>
                  <div className="wide"><dt>Notas</dt><dd>{current.notes || 'Sin notas'}</dd></div>
                </dl>
              )}
              {current && readOnly && view.canManage && current.archived_at && <p className="muted xs">Está archivado: restauralo para editarlo.</p>}

              {!readOnly && (
                <form className="stack-md" onSubmit={e => { e.preventDefault(); void save(); }} noValidate>
                  <fieldset className="fieldset-reset stack-md">
                    <legend className="sr-only">Datos del cliente</legend>
                    <Field id="name" label={<>Nombre comercial <span className="muted">(obligatorio)</span></>} invalid={inv('name')} error={err('name')}>
                      <input className="input" id="cl-f-name" maxLength={120} required autoComplete="off" placeholder="Por ejemplo: Panadería López" value={draft.name}
                        onChange={e => set({ name: e.target.value })} aria-invalid={inv('name')} aria-describedby="cl-f-name-err" /></Field>
                    <div className="grid2">
                      <Field id="legal_name" label="Razón social" invalid={inv('legal_name')} error={err('legal_name')}>
                        <input className="input" id="cl-f-legal_name" maxLength={200} autoComplete="off" value={draft.legal_name} onChange={e => set({ legal_name: e.target.value })}
                          aria-invalid={inv('legal_name')} aria-describedby="cl-f-legal_name-err" /></Field>
                      <div className="field"><label className="label" htmlFor="cl-f-industry">Industria</label>
                        <input className="input" id="cl-f-industry" maxLength={80} autoComplete="off" placeholder="Gastronomía, salud…" value={draft.industry} onChange={e => set({ industry: e.target.value })} /></div>
                    </div>
                    <div className="grid2">
                      <Field id="tax_condition" label="Condición fiscal" invalid={inv('tax_condition')} error={err('tax_condition')}>
                        <select className="select" id="cl-f-tax_condition" value={draft.tax_condition} onChange={e => set({ tax_condition: e.target.value })} aria-invalid={inv('tax_condition')}>
                          {(TAX as string[]).map(t => <option key={t} value={t}>{lbl('taxCondition', t)}</option>)}</select></Field>
                      <Field id="cuit" label={<>CUIT o CUIL <span className="muted">(opcional)</span></>} invalid={inv('cuit')} error={err('cuit')}>
                        <input className="input tnum" id="cl-f-cuit" inputMode="numeric" maxLength={13} autoComplete="off" placeholder="11 dígitos" value={draft.cuit}
                          onChange={e => set({ cuit: e.target.value })} onBlur={() => { if (A.validCuit(draft.cuit)) set({ cuit: A.fmtCuit(draft.cuit) as string }); }}
                          aria-invalid={inv('cuit')} aria-describedby="cl-f-cuit-hint cl-f-cuit-err" />
                        <span className="muted xs" id="cl-f-cuit-hint">Si lo cargás: 11 dígitos, se valida el dígito verificador. Hace falta para emitirle Factura A.</span></Field>
                    </div>
                    <div className="grid2">
                      <Field id="country" label="País" invalid={inv('country')} error={err('country')}>
                        <select className="select" id="cl-f-country" value={draft.country} aria-invalid={inv('country')}
                          onChange={e => { const country = e.target.value; set({ country, ...(country !== 'AR' && ['RI', 'MONO', 'EXENTO'].includes(draft.tax_condition) ? { tax_condition: 'EXTERIOR' } : {}) }); }}>
                          {countryOptions.map(k => <option key={k} value={k}>{countryName(k)}</option>)}</select>
                        {countryHint && <span className="muted xs" id="cl-f-country-hint" role="note">{countryHint}</span>}</Field>
                      <Field id="currency" label="Moneda de facturación" invalid={inv('currency')} error={err('currency')}>
                        <select className="select" id="cl-f-currency" value={draft.currency} onChange={e => set({ currency: e.target.value })} aria-invalid={inv('currency')}>
                          {currencyOptions.map(k => <option key={k} value={k}>{k}</option>)}</select></Field>
                    </div>
                    <Field id="address" label="Domicilio" invalid={inv('address')} error={err('address')}>
                      <input className="input" id="cl-f-address" maxLength={300} autoComplete="off" placeholder="Calle y número, ciudad, país" value={draft.address}
                        onChange={e => set({ address: e.target.value })} aria-invalid={inv('address')} aria-describedby="cl-f-address-hint cl-f-address-err" />
                      <span className="muted xs" id="cl-f-address-hint">Se imprime en las facturas. Para la Factura E (exportación) ARCA lo exige.</span></Field>
                    {isForeign(draft) && (
                      <Field id="foreign_tax_id" label="Identificación tributaria en su país" invalid={inv('foreign_tax_id')} error={err('foreign_tax_id')}>
                        <input className="input" id="cl-f-foreign_tax_id" maxLength={20} autoComplete="off" placeholder="Por ejemplo: 217654320018" value={draft.foreign_tax_id}
                          onChange={e => set({ foreign_tax_id: e.target.value })} aria-invalid={inv('foreign_tax_id')} aria-describedby="cl-f-foreign_tax_id-hint cl-f-foreign_tax_id-err" />
                        <span className="muted xs" id="cl-f-foreign_tax_id-hint">Tax ID, RUT, NIF… La pide ARCA para la Factura E. Hasta 20 caracteres.</span></Field>
                    )}
                    <div className="grid2">
                      <Field id="status" label="Estado" invalid={inv('status')} error={err('status')}>
                        <select className="select" id="cl-f-status" value={draft.status} onChange={e => set({ status: e.target.value as Draft['status'] })} aria-invalid={inv('status')}>
                          {(STATUSES as string[]).map(s => <option key={s} value={s}>{lbl('clientStatus', s)}</option>)}</select></Field>
                      <div className="field"><span className="label" id="cl-f-health-l">Salud</span>
                        <div className="segmented cl-health" role="radiogroup" aria-labelledby="cl-f-health-l" id="cl-f-health">
                          {(HEALTH as Draft['health'][]).map(h => (
                            <button key={h} type="button" role="radio" aria-checked={draft.health === h} aria-pressed={draft.health === h} onClick={() => set({ health: h })}>
                              <span className={'pace-dot ' + (HEALTH_PACE[h] ?? '')} aria-hidden="true" /><span>{lbl('health', h)}</span></button>
                          ))}</div></div>
                    </div>
                    <div className="grid2">
                      <div className="field"><label className="label" htmlFor="cl-f-started_on">Cliente desde</label>
                        <input className="input" type="date" id="cl-f-started_on" value={draft.started_on} onChange={e => set({ started_on: e.target.value })} aria-describedby="cl-f-started-hint" />
                        {!draft.started_on && <span className="muted xs" id="cl-f-started-hint">Si queda vacío, se completa al pasarlo a «Activo».</span>}</div>
                      {draft.status === 'churned' ? (
                        <Field id="churned_on" label="Se perdió el" invalid={inv('churned_on')} error={err('churned_on')}>
                          <input className="input" type="date" id="cl-f-churned_on" value={draft.churned_on} max={today} onChange={e => set({ churned_on: e.target.value })}
                            aria-invalid={inv('churned_on')} aria-describedby="cl-f-churned_on-err" /></Field>
                      ) : ownerSelect('cl-f-owner_id')}
                    </div>
                    {draft.status === 'churned' && ownerSelect('cl-f-owner_id2')}
                    <Field id="website" label="Web" invalid={inv('website')} error={err('website')}>
                      <div className="row gap-sm"><input className="input grow" type="url" id="cl-f-website" maxLength={300} autoComplete="off" placeholder="https://…" value={draft.website}
                        onChange={e => set({ website: e.target.value })} aria-invalid={inv('website')} aria-describedby="cl-f-website-err" />
                        {safeHttps(draft.website) && <a className="btn" data-variant="outline" data-size="icon" href={safeHttps(draft.website)} target="_blank" rel="noopener noreferrer" aria-label="Abrir la web en otra pestaña" title="Abrir la web"><Icon name="globe" /></a>}</div></Field>
                    <Field id="notes" label="Notas" invalid={inv('notes')} error={err('notes')}>
                      <textarea className="textarea" id="cl-f-notes" rows={3} maxLength={4000} placeholder="Cómo trabajar con este cliente, acuerdos, cosas a tener en cuenta…" value={draft.notes}
                        onChange={e => set({ notes: e.target.value })} aria-invalid={inv('notes')} aria-describedby="cl-f-notes-err" /></Field>
                  </fieldset>
                </form>
              )}
              {current && (
                <div className="meta"><span>{'Se creó ' + fmt.relTime(current.created_at)}</span>
                  {current.archived_at && <span>{'Se archivó ' + fmt.relTime(current.archived_at)}</span>}</div>
              )}
            </div>

            {current && (<>
              {view.canStrategy && <StrategyTab {...common} hidden={tab !== 'estrategia'} current={current} />}
              <ContactsTab {...common} hidden={tab !== 'contactos'} />
              <AccessTab {...common} hidden={tab !== 'accesos'} />
              <OnboardingTab {...common} hidden={tab !== 'onboarding'} />
              <ActivityTab {...common} hidden={tab !== 'actividad'} />
              {(view.canProjects || view.canFinance) && <WorkTabs common={common} tab={tab} wanted={workWanted} data={data} current={current} />}
              {view.canBilling && <BillingTab {...common} hidden={tab !== 'facturacion'} current={current} invoices={data.invoices} />}
            </>)}
          </section>

          <footer>
            {current && view.canAdmin && (<>
              <button type="button" className="btn" data-variant="outline" data-size="sm" onClick={askArchive} disabled={busy}><Icon name="inbox" /><span>{current.archived_at ? 'Restaurar' : 'Archivar'}</span></button>
              <button type="button" className="btn" data-variant="outline" data-size="sm" onClick={() => void askDelete()} disabled={busy}><Icon name="trash" /><span>Eliminar</span></button>
            </>)}
            {error && <div className="form-summary" role="alert"><span>{error}</span>{errField && <button type="button" onClick={seeError}>Ver</button>}</div>}
            {!error && !readOnly && formSummary && <span className="form-summary muted">{formSummary}</span>}
            <span className="grow" />
            <button type="button" className="btn" data-variant="outline" data-size="sm" onClick={dirty && !creating ? resetDraft : requestClose}>
              {creating ? 'Cancelar' : dirty && !readOnly ? 'Descartar' : 'Cerrar'}</button>
            {!readOnly && (
              <button type="button" className="btn" data-size="sm" onClick={() => void save()} disabled={busy || (!creating && !dirty)}>
                <span>{busy ? 'Guardando…' : creating ? 'Crear cliente' : 'Guardar'}</span><kbd className="kbd ml-xs hide-sm">{isMac ? '⌘↵' : 'Ctrl↵'}</kbd></button>
            )}
          </footer>
        </article>
      </Dialog>

      <ConfirmDialog id="cl-discard" open={discard} title="¿Descartar los cambios?" confirm="Descartar cambios" cancel="Seguir editando" destructive
        onConfirm={() => { setDiscard(false); onClose(); }} onCancel={() => setDiscard(false)}>Hay cambios sin guardar. Si salís ahora, se pierden.</ConfirmDialog>

      <ConfirmDialog id="cl-confirm" open={!!box} title={box?.title ?? ''} confirm={box?.label ?? ''} destructive={box?.destructive}
        onConfirm={() => { const run = box?.run; setBox(null); void run?.(); }} onCancel={() => setBox(null)}>{box?.desc ?? ''}</ConfirmDialog>

      {del && current && (
        <DeleteDialog del={del} setDel={setDel} busy={busy}
          onArchive={async () => { setDel(null); await toggleArchive(); }}
          onDelete={async () => {
            setBusy(true);
            try {
              await actions.remove(current.id, del.typed);
              toast('success', 'Se eliminó «' + current.name + '»', '');
              setBusy(false);
              onClose();
              return;
            } catch (e) { setDel({ ...del, error: explain(e) }); }
            setBusy(false);
          }} />
      )}
    </>
  );
}

/** Proyectos y Rentabilidad comparten la lectura del consumo: se pide la primera vez que se abre una de las dos. */
function WorkTabs({ common, tab, wanted, data, current }: { common: Common; tab: string; wanted: boolean; data: ClientsData; current: Row }) {
  return (<>
    {common.view.canProjects && <ProjectsTab {...common} hidden={tab !== 'proyectos'} wanted={wanted} data={data} current={current} />}
    {common.view.canFinance && <ProfitTab {...common} hidden={tab !== 'rentabilidad'} wanted={wanted} data={data} current={current} />}
  </>);
}

function Field({ id, label, invalid, error, children }: { id: string; label: ReactNode; invalid: boolean; error: ReactNode; children: ReactNode }) {
  return <div className="field" data-invalid={invalid || undefined}><label className="label" htmlFor={'cl-f-' + id}>{label}</label>{children}{error}</div>;
}

function DeleteDialog({ del, setDel, busy, onArchive, onDelete }: {
  del: Del; setDel: (d: Del | null) => void; busy: boolean; onArchive: () => Promise<void>; onDelete: () => Promise<void>;
}) {
  const i = del.impact, text = deleteImpactText(i) as { blockers: string[]; deletes: string[]; unlinks: string[] };
  const ready = i.can_delete && confirmsName(del.typed, i.client.name);
  const close = () => setDel(null);
  return (
    <Dialog open onRequestClose={close} className="alert-dialog" role="alertdialog" labelledBy="cl-del-title" describedBy="cl-del-desc">
      <div>
        <header>
          <h2 id="cl-del-title">{i.can_delete ? '¿Eliminar a ' + i.client.name + ' para siempre?' : 'No se puede eliminar a ' + i.client.name}</h2>
          <div id="cl-del-desc" className="stack-sm">
            {!i.can_delete ? (<>
              <p>{'Tiene ' + text.blockers.join(', ') + '. Ese historial es parte de las cuentas de la agencia y no se borra.'}</p>
              <p>{i.client.archived ? 'Ya está archivado: no aparece en las listas, los selectores ni los tableros.'
                : 'Archivalo: deja de aparecer en las listas, los selectores y los tableros, y lo podés restaurar cuando quieras.'}</p>
            </>) : (<>
              <p>No se puede deshacer. No tiene facturas, horas ni gastos cargados.</p>
              {text.deletes.length > 0 && <p><strong>Se borra con el cliente:</strong> <span>{text.deletes.join(', ') + '.'}</span></p>}
              {text.unlinks.length > 0 && <p><strong>Queda, sin cliente:</strong> <span>{text.unlinks.join(', ') + '.'}</span></p>}
              <div className="field"><label className="label" htmlFor="cl-del-name">{'Para confirmar, escribí «' + i.client.name + '»'}</label>
                <input className="input" id="cl-del-name" autoComplete="off" spellCheck={false} value={del.typed} onChange={e => setDel({ ...del, typed: e.target.value })}
                  onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); if (ready && !busy) void onDelete(); } }} /></div>
              {del.error && <p className="field-error" role="alert">{del.error}</p>}
            </>)}
          </div>
        </header>
        <footer>
          <button type="button" className="btn" data-variant="outline" onClick={close}>{i.can_delete || i.client.archived ? 'Cancelar' : 'Ahora no'}</button>
          {!i.can_delete && !i.client.archived && <button type="button" className="btn" onClick={() => void onArchive()} disabled={busy}>Archivar</button>}
          {i.can_delete && <button type="button" className="btn" data-variant="destructive" onClick={() => void onDelete()} disabled={busy || !ready}>{busy ? 'Eliminando…' : 'Eliminar para siempre'}</button>}
        </footer>
      </div>
    </Dialog>
  );
}
