// Panel de la oportunidad: datos (formulario, o vista de documento si es de solo lectura), actividad y propuestas; archivar y eliminar.
// Crear una oportunidad usa el mismo panel; al guardarla se vuelve a abrir como vista.
import { useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from 'react';
import { isSubmitShortcut, useShortcuts } from '@growthfy/react';
import { ACT_KINDS, MANAGE, OPEN_STAGES, SOURCES, STAGES, blankDraft, dealIssues, draftOf, localInput, normalizeDeal, validateDeal,
  validateDealActivity } from '@growthfy/client/crm/model.js';
import { moduleOn } from '@growthfy/client/session/model.js';
import { STAGE_PROBABILITY, proposalDisplayStatus } from '@growthfy/core/agency.js';
import { CURRENCIES } from '@growthfy/core/format.js';
import { confirmsName, dealDeleteText, isCrmAdmin } from '@growthfy/core/delete.js';
import { telHref, waLink } from '@growthfy/core/text.js';
import { ConfirmDialog } from '../../../components/confirm-dialog.tsx';
import { Dialog } from '../../../components/dialog.tsx';
import { Icon } from '../../../components/icon.tsx';
import { demo } from '../../../lib/env.ts';
import { alpineHref, screenHref, screenLink } from '../../../lib/screens.ts';
import { useCurrentSession } from '../../../lib/session-context.ts';
import { toast } from '../../../lib/toast.ts';
import { useActivity } from '../api/get-crm.ts';
import { explain, explainDelete, type useDealActions } from '../api/crm-actions.ts';
import type { CrmData, Deal, DeleteImpact, Draft, Stage, ValueDiff } from '../types.ts';
import { ACT_ICON, ACT_LABEL, PROPOSAL_LABEL, PROP_CLASS, SOURCE_LABEL, STAGE_LABEL, type CrmView } from './view.ts';

/** Qué muestra el panel: una oportunidad (id) o el formulario de una nueva (from). `n` lo vuelve a montar. */
export interface Opened { id: string | null; from?: { client_id: string; stage: string }; n: number }
type Tab = 'datos' | 'actividad' | 'propuestas';
const TABS: Tab[] = ['datos', 'actividad', 'propuestas'];
const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);

interface Props {
  opened: Opened; data: CrmData; view: CrmView; actions: ReturnType<typeof useDealActions>;
  valueDiff: (d: Deal) => ValueDiff | null; endPosition: (stage: string, exceptId: string) => number;
  moveDeal: (id: string, stage: string) => Promise<boolean>; onOpen: (o: Opened) => void; onClose: () => void;
}

/** La clave de lo que se guarda: sirve para saber si hay cambios. */
const keyOf = (d: Draft) => { const { probability, ...r } = normalizeDeal(d) as Record<string, unknown>; return JSON.stringify({ ...r, probability, stage: d.stage }); };

export function DealDrawer({ opened, data, view, actions, valueDiff, endPosition, moveDeal, onOpen, onClose }: Props) {
  const session = useCurrentSession();
  const fmt = view.fmt, reportCurrency = view.currency, locale = fmt.locale as string;
  const me = session.me as { id?: string } | null;
  const tid = (session.tenant as { id: string }).id, today = session.today as string;
  const canManage = session.has(MANAGE);
  const canAdmin = isCrmAdmin((p: string) => session.has(p)) as boolean;
  const canProposals = canManage && moduleOn(session.settings, 'proposals');
  const canProjects = session.has('proyectos:manage') && moduleOn(session.settings, 'projects');
  const persona = demo ? me?.id ?? '' : '';
  const creating = !opened.id;
  const current = opened.id ? data.deals.find(d => d.id === opened.id) ?? null : null;

  const initial = (): Draft => {
    if (current) return draftOf(current, locale) as Draft;
    const from = opened.from ?? { client_id: '', stage: 'lead' };
    const c = from.client_id ? data.clients.find(x => x.id === from.client_id) : undefined;
    const stage = (OPEN_STAGES.includes(from.stage) ? from.stage : 'lead') as Stage;
    return blankDraft({ currency: reportCurrency, ownerId: me?.id ?? '' }, { client_id: c?.id ?? '', currency: c?.currency || reportCurrency, stage, probability: STAGE_PROBABILITY[stage] }) as Draft;
  };
  const [draft, setDraft] = useState<Draft>(initial);
  const [original, setOriginal] = useState(() => (creating ? '' : keyOf(draft)));
  const [probTouched, setProbTouched] = useState(() => !!current && current.probability !== STAGE_PROBABILITY[current.stage]);
  const [tried, setTried] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState<Tab>('datos');
  const [discard, setDiscard] = useState(false);
  const [del, setDel] = useState<{ impact: DeleteImpact; typed: string; error: string } | null>(null);
  const body = useRef<HTMLElement>(null);

  const readOnly = !canManage || (!creating && !!current?.archived_at);
  const draftKey = keyOf(draft);
  const dirty = creating ? !!draft.title.trim() : draftKey !== original;
  const set = (patch: Partial<Draft>) => setDraft(d => ({ ...d, ...patch }));

  // Si la oportunidad cambió afuera (se movió, se ganó, otra pestaña) y el formulario no tiene cambios, vuelve a lo guardado.
  const savedKey = current ? keyOf(draftOf(current, locale) as Draft) : '';
  useEffect(() => {
    if (!current || dirty) return;
    const d = draftOf(current, locale) as Draft;
    setDraft(d); setOriginal(keyOf(d)); setProbTouched(current.probability !== STAGE_PROBABILITY[current.stage]);
  }, [savedKey]);

  // Al abrir, el foco va al título (crear) o al botón de cerrar.
  useEffect(() => { requestAnimationFrame(() => document.getElementById(creating ? 'crm-f-title' : 'crm-close')?.focus()); }, []);

  const issues = tried ? dealIssues(normalizeDeal(draft)) as { field: string; message: string }[] : [];
  const errors: Record<string, string> = {};
  for (const x of issues) errors[x.field] ||= x.message;
  const errorList = Object.values(errors);
  const summary = errorList.length ? (errorList.length === 1 ? errorList[0] : `Revisá ${errorList.length} campos: ${errorList[0]}`) : error;
  const showErrors = () => body.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();

  const requestClose = () => { if (busy) return; if (dirty && !readOnly) setDiscard(true); else onClose(); };

  const save = async () => {
    if (busy || readOnly) return;
    setTried(true); setError('');
    const row = normalizeDeal(draft) as Record<string, unknown>;
    if (validateDeal(row)) { requestAnimationFrame(showErrors); return; }
    setBusy(true);
    try {
      if (creating) {
        const created = await actions.create({ ...row, stage: draft.stage, position: endPosition(draft.stage, '') });
        toast('success', 'Oportunidad creada', created.title);
        setBusy(false);
        onOpen({ id: created.id, n: Date.now() });
        return;
      }
      if (!current) return;
      const saved = await actions.update(current.id, row);
      const d = draftOf(saved, locale) as Draft;
      setTried(false);
      if (draft.stage !== saved.stage) {
        setDraft({ ...d, stage: draft.stage }); setOriginal(keyOf(d)); setBusy(false);
        await moveDeal(saved.id, draft.stage);   // perdido y ganado abren su diálogo; al confirmar, el formulario se sincroniza
        return;
      }
      setDraft(d); setOriginal(keyOf(d));
      toast('success', 'Cambios guardados', saved.title);
    } catch (e) { const t = explain(e); setError(t); toast('error', 'No se pudo guardar la oportunidad', t); }
    setBusy(false);
  };
  useShortcuts(e => { if (isSubmitShortcut(e) && tab === 'datos' && !readOnly && !discard && !del && dirty) { e.preventDefault(); void save(); } }, true);

  const toggleArchive = async () => {
    if (!current || busy || !canManage) return;
    setBusy(true);
    try {
      const r = await actions.setArchived(current.id, !current.archived_at);
      toast('success', r.archived_at ? 'Oportunidad archivada' : 'Oportunidad restaurada', r.archived_at ? 'Ya no aparece en el pipeline. La ves con «Archivadas».' : r.title);
    } catch (e) { const t = explain(e); setError(t); toast('error', 'No se pudo cambiar el archivo de la oportunidad', t); }
    setBusy(false);
  };
  const applyProposalValue = async (x: ValueDiff) => {
    if (!current || !canManage || current.archived_at || busy) return;
    setBusy(true);
    try {
      const r = await actions.update(current.id, { ...normalizeDeal(draftOf(current, locale)), value_cents: x.value_cents, value_kind: x.value_kind, currency: x.currency });
      const d = draftOf(r, locale) as Draft; setDraft(d); setOriginal(keyOf(d));
      toast('success', 'Valor actualizado', `«${r.title}»: ${view.valueFull(r)}`);
    } catch (e) { const t = explain(e); setError(t); toast('error', 'No se pudo actualizar el valor', t); }
    setBusy(false);
  };
  const askDelete = async () => {
    if (!current || busy || !canAdmin) return;
    setBusy(true); setError('');
    try { setDel({ impact: await actions.deletePreview(current.id), typed: '', error: '' }); }
    catch (e) { const t = explainDelete(e); setError(t); toast('error', 'No se pudo eliminar', t); }
    setBusy(false);
  };

  const tabKey = (e: ReactKeyboardEvent) => {
    const i = TABS.indexOf(tab);
    const to = e.key === 'ArrowRight' ? TABS[(i + 1) % TABS.length] : e.key === 'ArrowLeft' ? TABS[(i - 1 + TABS.length) % TABS.length]
      : e.key === 'Home' ? TABS[0] : e.key === 'End' ? TABS[TABS.length - 1] : undefined;
    if (!to) return;
    e.preventDefault(); setTab(to);
    requestAnimationFrame(() => document.getElementById('crm-tab-' + to)?.focus());
  };

  const activity = useActivity(tid, current?.id ?? null);
  const proposals = current ? data.proposals.filter(p => p.deal_id === current.id).map(p => ({ ...p, shown: proposalDisplayStatus(p, today) as string }))
    .sort((a, b) => (b.number || 0) - (a.number || 0)) : [];
  const diff = current ? valueDiff(current) : null;
  const tabs: { id: Tab; label: string; n?: number }[] = [{ id: 'datos', label: 'Datos' }, { id: 'actividad', label: 'Actividad', n: activity.data?.length },
    { id: 'propuestas', label: 'Propuestas', n: proposals.length }];
  const newProposalHref = current ? screenHref('proposals', persona, { new: '1', deal: current.id, client: current.client_id ?? undefined }) : '';

  if (!creating && !current) return null;
  const clientChoices = data.clients.filter(c => !c.archived_at || c.id === draft.client_id).sort((a, b) => a.name.localeCompare(b.name, 'es'));
  const ownerChoices = data.members.filter(m => m.active !== false || m.id === draft.owner_id);
  const currencyOptions = draft.currency && !CURRENCIES.includes(draft.currency) ? [draft.currency, ...CURRENCIES] : CURRENCIES;
  const weighted = (() => { const r = normalizeDeal(draft) as { value_cents: number; probability: number | null }; return Math.round(r.value_cents * (Number(r.probability) || 0) / 100); })();
  const inv = (f: string) => !!errors[f];
  const err = (f: string) => errors[f] ? <p className="field-error" id={'crm-e-' + f} role="alert">{errors[f]}</p> : null;

  return (
    <>
      <Dialog open onRequestClose={requestClose} className="drawer crm-drawer" side="right" labelledBy="crm-drawer-title">
        <article>
          <header>
            <div className="row crm-head">
              <span className="crm-mark" data-stage={draft.stage} aria-hidden="true"><Icon name="funnel" /></span>
              <div className="grow crm-min0">
                <div className="row gap-sm crm-title-row"><h2 id="crm-drawer-title" className="title-md crm-title">{creating ? 'Nueva oportunidad' : current?.title}</h2>
                  {!canManage && <span className="badge" data-variant="outline"><Icon name="lock" className="i sm" />Solo lectura</span>}</div>
                {current && (
                  <div className="row xs muted gap-sm wrap">
                    <span className="badge crm-stage" data-variant="outline" data-stage={current.stage}>{STAGE_LABEL[current.stage]}</span>
                    <span>{view.who(current)}</span><span className="money">{view.valueFull(current)}</span>
                    {current.archived_at && <span className="badge" data-variant="outline"><Icon name="inbox" className="i sm" />Archivada</span>}
                  </div>
                )}
              </div>
              <button type="button" id="crm-close" className="btn crm-close" data-variant="ghost" data-size="icon-sm" aria-label="Cerrar" onClick={requestClose}><Icon name="x" /></button>
            </div>
            {current && (
              <div className="cl-tabs crm-tabs" role="tablist" aria-label="Secciones de la oportunidad" onKeyDown={tabKey}>
                {tabs.map(t => (
                  <button key={t.id} type="button" role="tab" id={'crm-tab-' + t.id} aria-selected={tab === t.id} aria-controls={'crm-panel-' + t.id} tabIndex={tab === t.id ? 0 : -1} onClick={() => setTab(t.id)}>
                    <span>{t.label}</span>{!!t.n && <span className="cl-tab-n">{t.n}</span>}</button>
                ))}
              </div>
            )}
          </header>

          <section className="drawer-body" ref={body}>
            {tab === 'datos' && (
              <div className="stack-md" role="tabpanel" id="crm-panel-datos" aria-labelledby="crm-tab-datos">
                {current && canManage && !current.archived_at && (
                  <div className="crm-quick">
                    {!['won', 'lost'].includes(current.stage) && (
                      <div className="row gap-sm wrap">
                        <button type="button" className="btn" data-variant="outline" data-size="sm" onClick={() => void moveDeal(current.id, 'won')}><Icon name="circle-check" className="i pos" />Marcar ganada</button>
                        <button type="button" className="btn" data-variant="outline" data-size="sm" onClick={() => void moveDeal(current.id, 'lost')}><Icon name="circle-x" className="i neg" />Marcar perdida</button>
                      </div>
                    )}
                    {current.stage === 'won' && (
                      <div className="alert" data-variant="success" role="status"><Icon name="circle-check" />
                        <section><p><strong>{'Ganada ' + (current.won_at ? fmt.fmtShort(fmt.dayIn(current.won_at)) : '')}</strong></p>
                          <div className="row gap-sm wrap mt-xs">
                            {canProjects && current.client_id && <a className="btn" data-size="sm" data-variant="outline" href={alpineHref('proyectos', persona)}><Icon name="folder" />Crear proyecto</a>}
                            {current.client_id && session.has('clientes:view') && <a className="btn" data-size="sm" data-variant="outline" href={screenLink('clients', persona, { open: current.client_id })}><Icon name="building" />Ver el cliente</a>}
                            {canProposals && <a className="btn" data-size="sm" data-variant="ghost" href={newProposalHref}><Icon name="file-text" />Crear propuesta</a>}
                            <button type="button" className="btn" data-size="sm" data-variant="ghost" onClick={() => void moveDeal(current.id, 'negotiation')}>Reabrir</button>
                          </div></section></div>
                    )}
                    {current.stage === 'lost' && (
                      <div className="alert" data-variant="destructive" role="status"><Icon name="circle-x" />
                        <section><p><strong>{'Perdida ' + (current.lost_at ? fmt.fmtShort(fmt.dayIn(current.lost_at)) : '')}</strong>{current.lost_reason && <span>{' · ' + view.lostLabel(current)}</span>}</p>
                          <div className="mt-xs"><button type="button" className="btn" data-size="sm" data-variant="ghost" onClick={() => void moveDeal(current.id, 'negotiation')}>Reabrir</button></div></section></div>
                    )}
                  </div>
                )}

                {current && diff && (
                  <div className="alert" data-variant="warning" role="status"><Icon name="file-text" />
                    <section><p><strong>{'La propuesta ' + (diff.proposal.number ? '#' + diff.proposal.number : '') + ' dice ' + view.parts(diff.monthly_cents, diff.one_off_cents, diff.currency).join(' + ')}</strong>
                      <span className="muted">{' y el valor estimado de la oportunidad es ' + view.valueFull(current) + '.'}</span>
                      {diff.drops_one_off && <span className="muted xs"> El valor de la oportunidad guarda una sola cifra: se usa la mensual.</span>}</p>
                      <div className="row gap-sm wrap mt-xs">
                        {canManage && !current.archived_at && <button type="button" className="btn" data-size="sm" data-variant="outline" disabled={busy} onClick={() => void applyProposalValue(diff)}>Usar el valor de la propuesta</button>}
                        <button type="button" className="btn" data-size="sm" data-variant="ghost" onClick={() => setTab('propuestas')}>Ver propuestas</button>
                      </div></section></div>
                )}

                {readOnly && current ? (
                  <div className="stack-md">
                    <dl className="kv">
                      {([['Empresa o cliente', view.who(current)], ['Contacto', [current.contact_name, current.contact_email, current.contact_phone].filter(Boolean).join(' · ')],
                        ['Etapa', STAGE_LABEL[current.stage]], ['Origen', SOURCE_LABEL[current.source] ?? current.source], ['Valor', view.valueFull(current)], ['Probabilidad', current.probability + ' %'],
                        ['Cierre estimado', current.expected_close_on ? fmt.fmtLong(current.expected_close_on) : 'Sin fecha'], ['Responsable', view.memberName(current.owner_id) || 'Sin asignar'],
                        ['Notas', current.notes || 'Sin notas']] as [string, string][]).filter(r => r[1]).map(r => <div key={r[0]}><dt>{r[0]}</dt><dd className="wrap-text">{r[1]}</dd></div>)}
                    </dl>
                    {!canManage && <p className="muted xs"><Icon name="lock" className="i xs" /> No tenés permiso para editar oportunidades.</p>}
                    {canManage && current.archived_at && <p className="muted xs">Está archivada: restaurala para editarla o moverla.</p>}
                  </div>
                ) : (
                  <form className="stack-md" onSubmit={e => { e.preventDefault(); void save(); }} noValidate>
                    <fieldset className="fieldset-reset stack-md">
                      <legend className="sr-only">Datos de la oportunidad</legend>
                      <Field id="title" label={<>Título <span className="muted">(obligatorio)</span></>} invalid={inv('title')} error={err('title')}>
                        <input className="input" id="crm-f-title" maxLength={200} autoComplete="off" placeholder="Por ejemplo: Fee mensual de performance" value={draft.title}
                          onChange={e => set({ title: e.target.value })} aria-invalid={inv('title')} aria-describedby="crm-e-title" /></Field>
                      <div className="field"><label className="label" htmlFor="crm-f-client_id">Cliente <span className="muted">(si ya es cliente: upsell)</span></label>
                        <select className="select" id="crm-f-client_id" value={draft.client_id} onChange={e => {
                          const c = data.clients.find(x => x.id === e.target.value);
                          set({ client_id: e.target.value, ...(c && creating && !draft.value ? { currency: c.currency || draft.currency } : {}) });
                        }}>
                          <option value="">Prospecto nuevo (todavía no es cliente)</option>
                          {clientChoices.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                        </select></div>
                      <Field id="company_name" label={<>Empresa <span className="muted">{draft.client_id ? '(opcional)' : '(obligatorio)'}</span></>} invalid={inv('company_name')} error={err('company_name')}>
                        <input className="input" id="crm-f-company_name" maxLength={160} autoComplete="off" placeholder="Nombre de la empresa" value={draft.company_name}
                          onChange={e => set({ company_name: e.target.value })} aria-invalid={inv('company_name')} aria-describedby="crm-e-company_name" /></Field>
                      <div className="grid2">
                        <Field id="contact_name" label="Contacto" invalid={inv('contact_name')} error={err('contact_name')}>
                          <input className="input" id="crm-f-contact_name" maxLength={120} autoComplete="off" placeholder="Nombre y apellido" value={draft.contact_name}
                            onChange={e => set({ contact_name: e.target.value })} aria-invalid={inv('contact_name')} aria-describedby="crm-e-contact_name" /></Field>
                        <Field id="contact_email" label="Email" invalid={inv('contact_email')} error={err('contact_email')}>
                          <div className="row gap-sm"><input className="input grow" type="email" id="crm-f-contact_email" maxLength={200} autoComplete="off" value={draft.contact_email}
                            onChange={e => set({ contact_email: e.target.value })} aria-invalid={inv('contact_email')} aria-describedby="crm-e-contact_email" />
                            {draft.contact_email && !inv('contact_email') && <a className="btn" data-variant="outline" data-size="icon" href={'mailto:' + draft.contact_email} aria-label={'Escribir a ' + draft.contact_email} title="Escribir"><Icon name="mail" /></a>}</div></Field>
                      </div>
                      <Field id="contact_phone" label="Teléfono" invalid={inv('contact_phone')} error={err('contact_phone')}>
                        <div className="row gap-sm"><input className="input grow" type="tel" id="crm-f-contact_phone" maxLength={40} autoComplete="off" placeholder="+54 9 11 …" value={draft.contact_phone}
                          onChange={e => set({ contact_phone: e.target.value })} aria-invalid={inv('contact_phone')} aria-describedby="crm-e-contact_phone" />
                          {telHref(draft.contact_phone) && <a className="btn" data-variant="outline" data-size="icon" href={telHref(draft.contact_phone)} aria-label={'Llamar al ' + draft.contact_phone} title="Llamar"><Icon name="phone" /></a>}
                          {waLink(draft.contact_phone) && <a className="btn crm-wa" data-variant="outline" data-size="icon" href={waLink(draft.contact_phone)} target="_blank" rel="noopener noreferrer" aria-label="Abrir WhatsApp" title="WhatsApp"><Icon name="message" /></a>}</div></Field>
                      <div className="grid2">
                        <div className="field"><label className="label" htmlFor="crm-f-stage">Etapa</label>
                          <select className="select" id="crm-f-stage" value={draft.stage} onChange={e => {
                            const stage = e.target.value as Stage; set({ stage, ...(probTouched ? {} : { probability: STAGE_PROBABILITY[stage] }) });
                          }}>{((creating ? OPEN_STAGES : STAGES) as Stage[]).map(s => <option key={s} value={s}>{STAGE_LABEL[s]}</option>)}</select></div>
                        <Field id="source" label="Origen" invalid={inv('source')} error={err('source')}>
                          <select className="select" id="crm-f-source" value={draft.source} onChange={e => set({ source: e.target.value })} aria-invalid={inv('source')} aria-describedby="crm-e-source">
                            {(SOURCES as string[]).map(s => <option key={s} value={s}>{SOURCE_LABEL[s]}</option>)}</select></Field>
                      </div>
                      <div className="crm-value-row">
                        <Field id="value" label="Valor estimado" invalid={inv('value')} error={err('value')}>
                          <input className="input money" id="crm-f-value" inputMode="decimal" autoComplete="off" placeholder="0" value={draft.value}
                            onChange={e => set({ value: e.target.value })} aria-invalid={inv('value')} aria-describedby="crm-e-value" /></Field>
                        <Field id="currency" label="Moneda" invalid={inv('currency')} error={err('currency')}>
                          <select className="select" id="crm-f-currency" value={draft.currency} onChange={e => set({ currency: e.target.value })} aria-invalid={inv('currency')} aria-describedby="crm-e-currency">
                            {currencyOptions.map(c => <option key={c} value={c}>{c}</option>)}</select></Field>
                        <div className="field"><span className="label" id="crm-f-kind-l">Tipo</span>
                          <div className="segmented" role="group" aria-labelledby="crm-f-kind-l">
                            <button type="button" aria-pressed={draft.value_kind === 'monthly'} onClick={() => set({ value_kind: 'monthly' })}>Mensual</button>
                            <button type="button" aria-pressed={draft.value_kind === 'one_off'} onClick={() => set({ value_kind: 'one_off' })}>Única vez</button>
                          </div></div>
                      </div>
                      <div className="grid2">
                        <Field id="probability" label="Probabilidad (%)" invalid={inv('probability')} error={err('probability')}>
                          <input className="input" type="number" min={0} max={100} step={5} id="crm-f-probability" value={draft.probability}
                            onChange={e => { setProbTouched(true); set({ probability: e.target.value === '' ? '' : Number(e.target.value) }); }}
                            aria-invalid={inv('probability')} aria-describedby="crm-f-prob-hint crm-e-probability" />
                          <span className="muted xs" id="crm-f-prob-hint">{'Ponderado: ' + fmt.fmtCentsShort(weighted, draft.currency) + (draft.value_kind === 'monthly' ? '/mes' : ' única vez') + (probTouched ? '' : ' · se ajusta con la etapa')}</span></Field>
                        <div className="field"><label className="label" htmlFor="crm-f-expected_close_on">Cierre estimado</label>
                          <input className="input" type="date" id="crm-f-expected_close_on" value={draft.expected_close_on} onChange={e => set({ expected_close_on: e.target.value })} /></div>
                      </div>
                      <div className="field"><label className="label" htmlFor="crm-f-owner_id">Responsable</label>
                        <select className="select" id="crm-f-owner_id" value={draft.owner_id} onChange={e => set({ owner_id: e.target.value })}>
                          <option value="">Sin asignar</option>
                          {ownerChoices.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}</select></div>
                      <Field id="notes" label="Notas" invalid={inv('notes')} error={err('notes')}>
                        <textarea className="textarea" id="crm-f-notes" rows={3} maxLength={4000} placeholder="Qué necesitan, presupuesto, quién decide…" value={draft.notes}
                          onChange={e => set({ notes: e.target.value })} aria-invalid={inv('notes')} aria-describedby="crm-e-notes" /></Field>
                    </fieldset>
                    {current && (
                      <div className="meta"><span>{'Se creó ' + fmt.relTime(current.created_at)}</span>
                        {current.last_activity_at && <span>{'Última actividad ' + fmt.relTime(current.last_activity_at)}</span>}</div>
                    )}
                  </form>
                )}
              </div>
            )}

            {current && tab === 'actividad' && (
              <ActivityTab deal={current} view={view} actions={actions} canWrite={canManage && !current.archived_at} list={activity.data} loadError={activity.error ? explain(activity.error) : ''}
                retry={() => void activity.refetch()} meId={me?.id} />
            )}

            {current && tab === 'propuestas' && (
              <div className="stack-md" role="tabpanel" id="crm-panel-propuestas" aria-labelledby="crm-tab-propuestas">
                <div className="row small"><strong className="grow">Propuestas de esta oportunidad</strong>
                  {canProposals && !current.archived_at && <a className="btn" data-variant="outline" data-size="sm" href={newProposalHref}><Icon name="plus" />Nueva propuesta</a>}</div>
                {proposals.length > 0 ? (
                  <div className="mini-list">
                    {proposals.map(p => (
                      <a key={p.id} className="crm-prop" href={screenHref('proposals', persona, { proposal: p.id })} aria-label={'Abrir propuesta ' + p.number + ': ' + (p.title || 'Sin título')}>
                        <span className="crm-prop-n tnum">{'#' + p.number}</span>
                        <span className="grow crm-min0"><span className="crm-ellipsis small">{p.title || 'Sin título'}</span>
                          <span className="muted xs">{p.valid_until ? 'Válida hasta ' + fmt.fmtShort(p.valid_until) : 'Creada ' + fmt.relTime(p.created_at)}</span></span>
                        <span className="crm-prop-amt">
                          {!!p.monthly_cents && <span className="money small">{fmt.fmtCentsShort(p.monthly_cents, p.currency) + '/mes'}</span>}
                          {!!p.one_off_cents && <span className="money xs muted">{'+ ' + fmt.fmtCentsShort(p.one_off_cents, p.currency) + ' única vez'}</span>}
                        </span>
                        <span className={'badge ' + (PROP_CLASS[p.shown] ?? '')} data-variant="outline">{PROPOSAL_LABEL[p.shown] ?? p.shown}</span>
                      </a>
                    ))}
                  </div>
                ) : (
                  <div className="empty-state compact"><span className="ic"><Icon name="file-text" /></span><strong>Sin propuestas</strong>
                    <span>{canProposals ? 'Armá una propuesta con los servicios y mandala por link.' : 'Cuando el equipo arme una propuesta, aparece acá.'}</span></div>
                )}
              </div>
            )}
          </section>

          <footer>
            {tab === 'datos' ? (
              <div className="row gap-sm grow wrap">
                {current && canManage && <button type="button" className="btn" data-variant="ghost" data-size="sm" onClick={() => void toggleArchive()} disabled={busy}><Icon name="inbox" /><span>{current.archived_at ? 'Restaurar' : 'Archivar'}</span></button>}
                {current && canAdmin && <button type="button" className="btn" data-variant="ghost" data-size="sm" onClick={() => void askDelete()} disabled={busy}><Icon name="trash" /><span>Eliminar</span></button>}
                <span className="grow" />
                {!readOnly && summary && <div className="form-summary" role="alert"><span>{summary}</span>{errorList.length > 0 && <button type="button" onClick={showErrors}>Ver</button>}</div>}
                {!readOnly && current && !dirty && !summary && <span className="form-summary muted">Sin cambios</span>}
                <button type="button" className="btn" data-variant="outline" data-size="sm" onClick={requestClose}>{readOnly ? 'Cerrar' : 'Cancelar'}</button>
                {!readOnly && (
                  <button type="button" className="btn" data-size="sm" onClick={() => void save()} disabled={busy || (!creating && !dirty)}>
                    <span>{busy ? 'Guardando…' : creating ? 'Crear oportunidad' : 'Guardar'}</span><kbd className="kbd ml-xs hide-sm">{isMac ? '⌘↵' : 'Ctrl↵'}</kbd></button>
                )}
              </div>
            ) : (
              <div className="row gap-sm grow"><span className="grow" /><button type="button" className="btn" data-variant="outline" data-size="sm" onClick={requestClose}>Cerrar</button></div>
            )}
          </footer>
        </article>
      </Dialog>

      <ConfirmDialog id="crm-discard" open={discard} title="¿Descartar los cambios?" confirm="Descartar cambios" cancel="Seguir editando" destructive
        onConfirm={() => { setDiscard(false); onClose(); }} onCancel={() => setDiscard(false)}>Hay cambios sin guardar. Si salís ahora, se pierden.</ConfirmDialog>

      {del && current && (
        <DeleteDialog del={del} setDel={setDel} busy={busy}
          onArchive={async () => { setDel(null); await toggleArchive(); }}
          onDelete={async () => {
            setBusy(true);
            try {
              await actions.remove(current.id, del.typed);
              toast('success', 'Se eliminó «' + current.title + '»', '');
              onClose();
            } catch (e) { setDel({ ...del, error: explainDelete(e) }); }
            setBusy(false);
          }} />
      )}
    </>
  );
}

function Field({ id, label, invalid, error, children }: { id: string; label: ReactNode; invalid: boolean; error: ReactNode; children: ReactNode }) {
  return <div className="field" data-invalid={invalid || undefined}><label className="label" htmlFor={'crm-f-' + id}>{label}</label>{children}{error}</div>;
}

function ActivityTab({ deal, view, actions, canWrite, list, loadError, retry, meId }: {
  deal: Deal; view: CrmView; actions: ReturnType<typeof useDealActions>; canWrite: boolean; list: { id: string; kind: string; body: string; happened_at: string; author_id: string | null }[] | undefined;
  loadError: string; retry: () => void; meId: string | undefined;
}) {
  const [act, setAct] = useState({ kind: 'note', body: '', happened_at: localInput() as string });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const sorted = (list ?? []).slice().sort((a, b) => String(b.happened_at).localeCompare(String(a.happened_at)));
  const add = async () => {
    if (busy) return;
    const a = { deal_id: deal.id, kind: act.kind, body: act.body.trim(), happened_at: act.happened_at ? new Date(act.happened_at).toISOString() : '' };
    const v = validateDealActivity(a) as string;
    if (v) { setError(v); document.getElementById('crm-act-body')?.focus(); return; }
    setBusy(true); setError('');
    try {
      await actions.addActivity(a, meId);
      setAct({ kind: a.kind, body: '', happened_at: localInput() as string });
      toast('success', 'Se agregó a la actividad', ACT_LABEL[a.kind] ?? a.kind);
    } catch (e) { setError(explain(e)); }
    setBusy(false);
  };
  return (
    <div className="stack-md" role="tabpanel" id="crm-panel-actividad" aria-labelledby="crm-tab-actividad">
      {view.stale(deal) && <div className="alert" data-variant="warning" role="status"><Icon name="clock" /><section><p>{'Sin actividad hace ' + view.idle(deal) + ' días. Anotá el próximo contacto para que no se enfríe.'}</p></section></div>}
      {canWrite && (
        <form className="mini-list form-box cl-form crm-form" onSubmit={e => { e.preventDefault(); void add(); }} noValidate>
          <div className="grid2">
            <div className="field"><label className="label" htmlFor="crm-act-kind">Tipo</label>
              <select className="select" id="crm-act-kind" value={act.kind} onChange={e => setAct({ ...act, kind: e.target.value })}>
                {(ACT_KINDS as string[]).map(k => <option key={k} value={k}>{ACT_LABEL[k]}</option>)}</select></div>
            <div className="field"><label className="label" htmlFor="crm-act-when">Cuándo</label>
              <input className="input" type="datetime-local" id="crm-act-when" value={act.happened_at} onChange={e => setAct({ ...act, happened_at: e.target.value })} /></div>
          </div>
          <div className="field"><label className="label" htmlFor="crm-act-body">Qué pasó</label>
            <textarea className="textarea" id="crm-act-body" rows={2} maxLength={4000} placeholder="Resumen de la llamada, acuerdos, próximos pasos…" value={act.body}
              onChange={e => { setAct({ ...act, body: e.target.value }); setError(''); }}
              onKeyDown={e => { if (isSubmitShortcut(e)) { e.preventDefault(); e.stopPropagation(); void add(); } }} /></div>
          {error && <div className="alert" data-variant="destructive" role="alert"><Icon name="alert" /><section><p>{error}</p></section></div>}
          <div className="row end"><button type="submit" className="btn" data-size="sm" disabled={busy || !act.body.trim()}>{busy ? 'Guardando…' : 'Agregar a la actividad'}</button></div>
        </form>
      )}
      {loadError && <div className="alert" data-variant="destructive" role="alert"><Icon name="alert" /><section><p><span>{'No se pudo cargar la actividad: ' + loadError}</span> <button type="button" className="link-btn link-u" onClick={retry}>Reintentar</button></p></section></div>}
      {!list && !loadError && <div className="stack-xs"><div className="skeleton row" /><div className="skeleton row" /></div>}
      {sorted.length > 0 && (
        <ol className="cl-timeline" aria-label="Actividad de la oportunidad">
          {sorted.map(a => (
            <li key={a.id}>
              <span className="cl-tl-ic" aria-hidden="true"><Icon name={ACT_ICON[a.kind] ?? 'pencil'} className="i sm" /></span>
              <div className="stack-2xs crm-min0">
                <div className="xs muted"><strong className="cl-tl-kind">{ACT_LABEL[a.kind]}</strong> · <span>{view.memberName(a.author_id) || 'Alguien del equipo'}</span> · <time dateTime={a.happened_at}>{view.fmt.when(a.happened_at)}</time></div>
                <p className="small cl-tl-body">{a.body}</p>
              </div>
            </li>
          ))}
        </ol>
      )}
      {list && !sorted.length && <div className="empty-state compact"><span className="ic"><Icon name="message" /></span><strong>Sin actividad todavía</strong><span>Anotá llamadas, reuniones y mensajes: así cualquiera del equipo sabe en qué está.</span></div>}
    </div>
  );
}

function DeleteDialog({ del, setDel, busy, onArchive, onDelete }: {
  del: { impact: DeleteImpact; typed: string; error: string }; setDel: (d: { impact: DeleteImpact; typed: string; error: string } | null) => void; busy: boolean;
  onArchive: () => Promise<void>; onDelete: () => Promise<void>;
}) {
  const i = del.impact, text = dealDeleteText(i) as { deletes: string[]; unlinks: string[] };
  const ready = i.can_delete && (!i.confirm_required || confirmsName(del.typed, i.deal.title));
  const close = () => setDel(null);
  const links = i.deletes.share_links ?? 0;
  return (
    <Dialog open onRequestClose={close} className="alert-dialog" role="alertdialog" labelledBy="crm-del-title" describedBy="crm-del-desc">
      <div>
        <header>
          <h2 id="crm-del-title">{i.can_delete ? '¿Eliminar «' + i.deal.title + '» para siempre?' : 'No se puede eliminar «' + i.deal.title + '»'}</h2>
          <div id="crm-del-desc" className="stack-sm">
            {!i.can_delete ? (<>
              <p>Ya se ganó: se convirtió en cliente o en proyectos y cuenta en las ventas de Reportes. Ese historial no se borra.</p>
              <p>{i.deal.archived ? 'Ya está archivada: no aparece en el pipeline.' : 'Archivala: sale del pipeline y la podés restaurar cuando quieras.'}</p>
            </>) : (<>
              <p>No se puede deshacer.</p>
              {text.deletes.length > 0 && <p><strong>Se borra con ella:</strong> <span>{text.deletes.join(', ') + '.'}</span>
                {links > 0 && <span>{(links === 1 ? ' El link' : ' Los links') + ' que tiene el cliente deja' + (links === 1 ? '' : 'n') + ' de funcionar.'}</span>}</p>}
              {text.unlinks.length > 0 && <p><strong>Queda, sin oportunidad:</strong> <span>{text.unlinks.join(', ') + '.'}</span></p>}
              {!text.deletes.length && <p>No tiene actividad ni propuestas: se borra solo la oportunidad.</p>}
              {i.confirm_required && (
                <div className="field"><label className="label" htmlFor="crm-del-name">{'Para confirmar, escribí «' + i.deal.title + '»'}</label>
                  <input className="input" id="crm-del-name" autoComplete="off" spellCheck={false} value={del.typed} onChange={e => setDel({ ...del, typed: e.target.value })}
                    onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); if (ready && !busy) void onDelete(); } }} /></div>
              )}
              {del.error && <p className="field-error" role="alert">{del.error}</p>}
            </>)}
          </div>
        </header>
        <footer>
          <button type="button" className="btn" data-variant="outline" onClick={close}>{i.can_delete || i.deal.archived ? 'Cancelar' : 'Ahora no'}</button>
          {!i.can_delete && !i.deal.archived && <button type="button" className="btn" onClick={() => void onArchive()} disabled={busy}>Archivar</button>}
          {i.can_delete && <button type="button" className="btn" data-variant="destructive" onClick={() => void onDelete()} disabled={busy || !ready}>{busy ? 'Eliminando…' : 'Eliminar para siempre'}</button>}
        </footer>
      </div>
    </Dialog>
  );
}
