// Una propuesta: alta y edición del borrador; una vez enviada, su link para el cliente, el historial, la respuesta interna (aceptada o
// rechazada), duplicar como nueva versión, imprimir y eliminar. Sin crm:manage se ve de solo lectura.
import { useEffect, useState, type ReactNode } from 'react';
import { isSubmitShortcut, useShortcuts } from '@growthfy/react';
import { LABELS } from '@growthfy/core/labels.js';
import { CURRENCIES } from '@growthfy/core/format.js';
import { addDays, sum } from '@growthfy/core/agency.js';
import { acceptError, docAgency, pageFooterCss, preloadImage, rejectError, serviceDetails } from '@growthfy/core/proposals.js';
import { brandMark, contactLines } from '@growthfy/core/brand.js';
import { shareUrl } from '@growthfy/core/share.js';
import { canDeleteProposal } from '@growthfy/core/delete.js';
import {
  MANAGE, STATUS_CLS, activeLink, blankForm, clientOptions, createForm, dealOptions, formErrors, formTotals, mailHref, moneyText, numText, proposalIssues, formItems,
  proposalRows, rowValidText, shareMessage, taxNote, toForm, totalRows, totalsText, versionInfo, versionText, waHref, withDeal,
} from '@growthfy/client/proposals/model.js';
import { Dialog } from '../../../components/dialog.tsx';
import { ConfirmDialog } from '../../../components/confirm-dialog.tsx';
import { Icon } from '../../../components/icon.tsx';
import { cfg, demo, isMac } from '../../../lib/env.ts';
import { useFormat } from '../../../lib/format.ts';
import { toast } from '../../../lib/toast.ts';
import { useCurrentSession } from '../../../lib/session-context.ts';
import { alpineHref, screenLink } from '../../../lib/screens.ts';
import {
  deletePreview, explain, explainDelete, useAccept, useDuplicate, useLinkAction, useReject, useRemove, useSaveDraft, useSend, useSupersede,
} from '../api/proposal-actions.ts';
import type { Converted, DeleteImpact, Form, Item, Proposal, ProposalsData, Row, TotalRow } from '../types.ts';
import { AcceptDialog, AskDialog, DeleteDialog, RejectDialog, type Ask } from './dialogs.tsx';
import { ItemEditor } from './item-editor.tsx';
import { Md } from './md.tsx';
import { PrintSheet, type Sheet } from './print-sheet.tsx';

/** Qué propuesta está abierta (id null = una nueva, quizás desde una oportunidad o un cliente). `n` vuelve a montar el panel con los datos nuevos. */
export interface Opened { id: string | null; from?: { deal_id: string; client_id: string }; n: number }

interface Props {
  opened: Opened; data: ProposalsData; result: Converted | null; setResult: (r: Converted | null) => void;
  onOpen: (o: Opened) => void; onClose: () => void; refetch: () => Promise<ProposalsData | undefined>;
}

const STATUS = LABELS.proposalStatus as Record<string, string>, KIND = LABELS.proposalItemKind as Record<string, string>, PROJECT = LABELS.projectKind as Record<string, string>;
const currency = () => (cfg as { CURRENCY?: string }).CURRENCY || 'ARS';

export function ProposalDrawer({ opened, data, result, setResult, onOpen, onClose, refetch }: Props) {
  const session = useCurrentSession();
  const { fmt } = useFormat();
  const today = session.today as string, canManage = session.has(MANAGE), hoursOn = session.hoursOn;
  const rows = proposalRows(data, today) as Row[];
  const current = opened.id ? rows.find(r => r.id === opened.id) ?? null : null;
  const [form, setForm] = useState<Form>(() => (current ? toForm(current, data.items) : createForm(data, { ...opened.from, currency: currency() })) as Form);
  const [snap] = useState(() => JSON.stringify(current ? form : blankForm(currency())));
  const [tried, setTried] = useState(false);
  const [trySend, setTrySend] = useState(false);
  const [formError, setFormError] = useState('');
  const [preview, setPreview] = useState({ intro: false, terms: false });
  const [ask, setAsk] = useState<Ask | null>(null);
  const [discard, setDiscard] = useState(false);
  const [dialog, setDialog] = useState<'accept' | 'reject' | null>(null);
  const [del, setDel] = useState<{ impact: DeleteImpact; error: string } | null>(null);
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [working, setWorking] = useState(false);
  const saveDraft = useSaveDraft(), send = useSend(), link = useLinkAction(), accept = useAccept(), reject = useReject(), duplicate = useDuplicate(), supersede = useSupersede(), remove = useRemove();
  const busy = working || [saveDraft, send, link, accept, reject, duplicate, supersede, remove].some(m => m.isPending);

  const editable = canManage && (!current || current.status === 'draft');
  const dirty = JSON.stringify(form) !== snap;
  const errs = tried && editable ? formErrors(form, { sending: trySend, today }) as Record<string, string> : {};
  const errList = Object.values(errs);
  const summary = errList.length ? (errList.length === 1 ? errList[0] : `Revisá ${errList.length} campos: ${errList[0]}`) : formError;
  const deal = (id: string | null | undefined) => (id ? data.deals.find(d => d.id === id) ?? null : null);
  const client = (id: string | null | undefined) => (id ? data.clients.find(c => c.id === id) ?? null : null);
  const formDeal = deal(form.deal_id);
  const items = (id: string) => data.items.filter(i => i.proposal_id === id).sort((a, b) => a.position - b.position);
  const linkOf = (id: string) => activeLink(data.links, id) as ProposalsData['links'][number] | null;
  const urlOf = (l: { token: string } | null) => (l ? shareUrl(l.token, { demo }) as string : '');
  const tenantName = (session.tenant as { name?: string } | null)?.name ?? '';
  const live = current ? linkOf(current.id) : null;
  const version = current ? versionInfo(current, data.proposals) as { n: number; from: Proposal | null; by: Proposal | null; superseded: boolean } : null;
  const versionLine = current ? versionText(current, data.proposals) as string : '';
  const party = (p: { client_id: string | null; deal_id: string | null }) => { const d = deal(p.deal_id); return client(p.client_id || d?.client_id)?.name || d?.company_name || '—'; };
  const prospect = (p: { client_id: string | null; deal_id: string | null }) => !(p.client_id || deal(p.deal_id)?.client_id);
  const owner = data.members.find(m => m.id === formDeal?.owner_id)?.name ?? '';
  const validNote = current ? rowValidText(current, today) as string : '';
  const focusFirst = () => document.querySelector<HTMLElement>('#pp-drawer [aria-invalid="true"]')?.focus();
  const fail = (title: string, e: unknown) => { const m = explain(e); setFormError(m); toast('error', title, m); };
  /** Después de escribir: se vuelve a leer y se abre de nuevo la propuesta (con la versión guardada). */
  const reopen = async (id: string) => { await refetch(); onOpen({ id, n: Date.now() }); };

  const requestClose = () => { if (busy) return; if (editable && dirty) setDiscard(true); else onClose(); };

  // ---- borrador
  const persist = async (): Promise<string | null> => {
    setTried(true); setTrySend(false); setFormError('');
    if ((proposalIssues({ ...form, items: formItems(form) }) as unknown[]).length) { requestAnimationFrame(focusFirst); return null; }
    try { return await saveDraft.mutateAsync(form); }
    catch (e) { fail('No se pudo guardar el borrador', e); return null; }
  };
  const save = async () => {
    if (busy || !editable) return;
    const id = await persist(); if (!id) return;
    const fresh = (await refetch())?.proposals.find(p => p.id === id);
    toast('success', 'Borrador guardado', fresh ? numText(fresh) + ' · ' + fresh.title : '');
    onOpen({ id, n: Date.now() });
  };
  const askSend = () => {
    setTried(true); setTrySend(true); setFormError('');
    if (Object.keys(formErrors(form, { sending: true, today })).length) { requestAnimationFrame(focusFirst); return; }
    const until = form.valid_until || addDays(today, 15);
    const orig = current?.duplicated_from ? rows.find(x => x.id === current.duplicated_from) : null;
    const prev = orig && ['sent', 'viewed'].includes(orig.st) && !orig.superseded_at ? orig : null;
    setAsk({
      title: '¿Enviar la propuesta?', ok: 'Enviar y crear link',
      desc: `${totalsText(formTotals(form), form.currency, fmt)}. Se genera un link privado para el cliente, válido hasta el ${fmt.fmtLong(until)}. Después de enviarla ya no se puede editar (sí duplicar como nueva versión).`,
      option: prev ? `Desactivar el link de la ${numText(prev)} y marcarla como reemplazada` : '',
      run: checked => void doSend(checked && prev ? prev.id : null),
    });
  };
  const doSend = async (supersedeId: string | null) => {
    setWorking(true);
    try {
      const id = dirty || !form.id ? await persist() : form.id;
      if (!id) return;
      await send.mutateAsync({ id, supersede: supersedeId });
      await reopen(id);
      toast('success', 'Propuesta enviada', 'Copiá el link y mandáselo al cliente.');
      requestAnimationFrame(() => document.querySelector<HTMLInputElement>('#pp-link')?.select());
    } catch (e) { fail('No se pudo enviar la propuesta', e); }
    finally { setWorking(false); }
  };

  // ---- link
  const regenerate = () => current && setAsk({
    title: '¿Generar un link nuevo?', desc: 'El link actual deja de funcionar enseguida. Vas a tener que mandarle el nuevo al cliente.', ok: 'Generar link nuevo',
    run: () => link.mutate({ kind: 'regenerate', p: current, old: live?.id ?? null }, {
      onSuccess: () => toast('success', 'Link nuevo listo', 'El anterior ya no funciona.'), onError: e => fail('No se pudo generar el link', e) }),
  });
  const revoke = () => live && setAsk({
    title: '¿Desactivar el link?', desc: 'El cliente ya no va a poder abrir la propuesta con ese link. Podés generar uno nuevo cuando quieras.', ok: 'Desactivar link', destructive: true,
    run: () => link.mutate({ kind: 'revoke', id: live.id }, { onSuccess: () => toast('success', 'Link desactivado'), onError: e => fail('No se pudo desactivar el link', e) }),
  });
  const createLink = () => current && link.mutate({ kind: 'create', p: current }, { onSuccess: () => toast('success', 'Link listo'), onError: e => fail('No se pudo crear el link', e) });
  const copyLink = async () => {
    const url = urlOf(live); if (!url) return;
    try { await navigator.clipboard.writeText(url); toast('success', 'Link copiado', 'Pegalo en el mensaje para el cliente.'); }
    catch { document.querySelector<HTMLInputElement>('#pp-link')?.select(); toast('info', 'Seleccioné el link', 'Copialo con Ctrl+C (o ⌘C).'); }
  };
  const message = current ? shareMessage(current, deal(current.deal_id), tenantName, urlOf(live)) as string : '';

  // ---- respuesta interna, versiones y eliminar
  const askAccept = () => {
    if (!current) return;
    const err = acceptError(current, today) as string;
    if (err) { setFormError(err); toast('error', 'No se puede aceptar', err); return; }
    setDialog('accept');
  };
  const doAccept = (name: string, email: string, setError: (e: string) => void) => {
    if (!current) return;
    accept.mutate({ id: current.id, name, email }, {
      onSuccess: async r => {
        const res = { proposal_id: current.id, client_id: r.client_id, project_ids: r.project_ids ?? [], client_created: r.client_created ?? prospect(current) };
        setResult(res); setDialog(null);
        await reopen(current.id);
        toast('success', 'Propuesta aceptada', (res.client_created ? 'Se creó el cliente y ' : 'Se crearon ') + fmt.plural(res.project_ids.length, 'proyecto', 'proyectos') + '.');
      },
      onError: e => setError(explain(e)),
    });
  };
  const askReject = () => {
    if (!current) return;
    const err = rejectError(current, 'xxx', today) as string;
    if (err) { setFormError(err); toast('error', 'No se puede rechazar', err); return; }
    setDialog('reject');
  };
  const doReject = (v: { code: string; detail: string; action: string; effect: string }, setError: (e: string) => void) => {
    if (!current) return;
    const dealTitle = deal(current.deal_id)?.title;
    reject.mutate({ id: current.id, code: v.code, detail: v.detail, action: v.action }, {
      onSuccess: async () => {
        setDialog(null);
        await reopen(current.id);
        toast('success', 'Propuesta marcada como rechazada', v.effect === 'lost' ? `«${dealTitle}» quedó como perdida.` : v.effect === 'negotiation' ? `«${dealTitle}» volvió a Negociación.` : 'Si cambia algo, duplicala como nueva versión.');
      },
      onError: e => { const m = explain(e); setError(m); toast('error', 'No se pudo rechazar la propuesta', m); },
    });
  };
  const doDuplicate = () => current && canManage && duplicate.mutate(current.id, {
    onSuccess: async id => {
      const fresh = (await refetch())?.proposals.find(p => p.id === id);
      onOpen({ id, n: Date.now() });
      toast('success', 'Nueva versión lista', `${numText(fresh)} en borrador: revisala, elegí la validez y enviala.`);
    },
    onError: e => fail('No se pudo duplicar la propuesta', e),
  });
  const markSuperseded = () => {
    const by = version?.by; if (!current || !by) return;
    setAsk({
      title: '¿Marcarla como reemplazada?', desc: `Se desactiva el link de la ${numText(current)} y queda marcada como «Reemplazada por ${numText(by)}».`, ok: 'Marcar como reemplazada',
      run: () => supersede.mutate({ id: current.id, by: by.id }, { onSuccess: () => toast('success', 'Propuesta reemplazada', `Ahora vale la ${numText(by)}.`), onError: e => fail('No se pudo marcar como reemplazada', e) }),
    });
  };
  const canDelete = canDeleteProposal(current, (p: string) => session.has(p)) as boolean;
  const askDelete = async () => {
    if (!current || busy || !canDelete) return;
    setWorking(true);
    try { setDel({ impact: await deletePreview(current.id), error: '' }); }
    catch (e) { const m = explainDelete(e); setFormError(m); toast('error', 'No se pudo eliminar la propuesta', m); }
    finally { setWorking(false); }
  };
  const doDelete = (typed: string) => {
    if (!current) return;
    remove.mutate({ id: current.id, confirm: typed }, {
      onSuccess: async () => { setDel(null); await refetch(); onClose(); toast('success', current.status === 'draft' ? 'Borrador eliminado' : 'Propuesta eliminada', numText(current) + ' · ' + current.title); },
      onError: e => setDel(d => (d ? { ...d, error: explainDelete(e) } : d)),
    });
  };

  // ---- imprimir
  const printDoc = async () => {
    if (!current) return;
    const d = deal(current.deal_id), ag = docAgency(session.tenant, session.settings ?? {}) as Sheet['agency'], who = party(current);
    const s: Sheet = { p: current, items: items(current.id), party: who === '—' ? '' : who, contact: d?.contact_name ?? '', agency: ag, mark: brandMark(ag) as Sheet['mark'], contacts: contactLines(ag) as string[],
      rows: totalRows(current, current.tax_pct, current.currency, fmt) as TotalRow[], pageCss: pageFooterCss(`${ag.name} · Propuesta N.º ${current.number}${who !== '—' ? ' · ' + who : ''}`) as string };
    if (s.mark.kind === 'logo' && s.mark.url) await preloadImage(s.mark.url);
    setSheet(s);
  };
  useEffect(() => {
    if (!sheet) return;
    const done = () => { document.body.classList.remove('gf-printing-web'); setSheet(null); };
    document.body.classList.add('gf-printing-web');
    window.addEventListener('afterprint', done, { once: true });
    window.print();
    return () => { window.removeEventListener('afterprint', done); document.body.classList.remove('gf-printing-web'); };
  }, [sheet]);

  useShortcuts(e => { if (isSubmitShortcut(e) && !ask && !dialog && !del && !discard) { e.preventDefault(); void save(); } }, editable);

  const timeline = (p: Row) => {
    const l = data.links.filter(x => x.proposal_id === p.id), views = sum(l, (x: { view_count: number }) => x.view_count) as number, last = l.map(x => x.last_viewed_at).filter(Boolean).sort().at(-1);
    return [
      { k: 'Creada', ts: p.created_at, ic: 'file-text', sub: '' },
      p.sent_at && { k: 'Enviada', ts: p.sent_at, ic: 'send', sub: '' },
      p.viewed_at && { k: 'Vista por el cliente', ts: p.viewed_at, ic: 'eye', sub: views ? fmt.plural(views, 'apertura', 'aperturas') + (last ? ' · última ' + fmt.relTime(last) : '') : '' },
      p.accepted_at && { k: 'Aceptada', ts: p.accepted_at, ic: 'check', sub: [p.accepted_by_name, p.accepted_by_email].filter(Boolean).join(' · ') },
      p.rejected_at && { k: 'Rechazada', ts: p.rejected_at, ic: 'x', sub: p.reject_reason || '' },
    ].filter((x): x is { k: string; ts: string; ic: string; sub: string } => !!x);
  };
  const res = result && current && result.proposal_id === current.id ? result : null;
  const canClients = session.has('clientes:view'), canProjects = session.has('proyectos:view');
  const persona = demo ? (session.me as { id?: string } | null)?.id ?? '' : '';
  const shownTotals = editable ? formTotals(form) : current;
  const sym = (cur: string) => fmt.fmtCents(0, cur).replace(/[\d.,\s ]+/g, '');
  void sym;

  return (
    <>
      <Dialog open onRequestClose={requestClose} className="drawer pp-drawer" side="right" labelledBy="pp-drawer-title">
        <article id="pp-drawer">
          <header>
            <div className="row xs muted"><Icon name="file-text" className="i sm" />
              <span id="pp-drawer-title">{form.id ? 'Propuesta ' + numText(current) : 'Nueva propuesta'}</span>
              {current && <span className={'badge ' + (STATUS_CLS[current.st] ?? 'muted')} data-variant="outline">{STATUS[current.st] ?? current.st}</span>}
              {!canManage && <span className="badge" data-variant="outline"><Icon name="lock" className="i sm" />Solo lectura</span>}
              <span className="grow" />
              <button type="button" className="btn" data-variant="ghost" data-size="icon-sm" aria-label="Cerrar" onClick={requestClose}><Icon name="x" /></button></div>
            {!editable && <h2 className="title-md pp-head-title">{form.title}</h2>}
          </header>

          <section className="drawer-body stack">
            {res && current && (
              <div className="pp-result" role="status">
                <div className="row small"><Icon name="check" className="i success" /><strong className="grow">Propuesta convertida</strong></div>
                <div className="mini-list">
                  <LinkRow href={canClients ? screenLink('clients', persona, { open: res.client_id }) : ''} icon="building">
                    <span>{client(res.client_id)?.name || party(current)}</span><span className="muted xs">{res.client_created ? ' · cliente nuevo (en onboarding)' : ' · cliente existente'}</span></LinkRow>
                  {res.project_ids.map((id, i) => {
                    const it = items(res.proposal_id)[i];
                    return (
                      <LinkRow key={id} href={canProjects ? alpineHref('proyectos/' + id, persona) : ''} icon={it?.kind === 'retainer' ? 'repeat' : 'briefcase'}>
                        <span>{it?.title || 'Proyecto'}</span><span className="muted xs">{' · proyecto ' + String(PROJECT[it?.kind ?? ''] ?? '').toLowerCase()}</span></LinkRow>
                    );
                  })}
                </div>
              </div>
            )}

            {current && versionLine && version && (
              <div className="pp-versions row wrap gap-sm small"><Icon name="copy" className="i sm muted" /><span>{versionLine}</span>
                {version.from && <button type="button" className="link-btn xs" onClick={() => onOpen({ id: version.from!.id, n: Date.now() })}>{'Ver ' + numText(version.from)}</button>}
                {version.by && <button type="button" className="link-btn xs" onClick={() => onOpen({ id: version.by!.id, n: Date.now() })}>{'Ver ' + numText(version.by)}</button>}
                {canManage && version.by && !current.superseded_at && ['sent', 'viewed'].includes(current.st) && (
                  <button type="button" className="btn" data-variant="outline" data-size="xs" disabled={busy} onClick={markSuperseded}>Marcar como reemplazada</button>)}
              </div>
            )}

            {current && current.status !== 'draft' && (
              <div className="stack">
                {canManage && ['sent', 'viewed', 'expired'].includes(current.st) && (
                  <div className="alert" role="note"><Icon name="lock" /><section><p>{current.st === 'expired'
                    ? 'Venció el ' + fmt.fmtLong(current.valid_until) + '. Para volver a ofrecerla, duplicala como nueva versión con una fecha nueva.'
                    : 'Enviada: ya no se puede editar. Para cambiar algo, duplicala como nueva versión.'}</p></section></div>
                )}
                {['sent', 'viewed'].includes(current.st) && (
                  <section className="pp-box stack-sm" aria-labelledby="pp-link-title">
                    <div className="row small"><Icon name="link" /><strong className="grow" id="pp-link-title">Link para el cliente</strong>
                      {live && <span className="muted xs">{fmt.plural(live.view_count || 0, 'apertura', 'aperturas') + (live.last_viewed_at ? ' · última ' + fmt.relTime(live.last_viewed_at) : '')}</span>}</div>
                    {live ? (
                      <div className="stack-sm">
                        <div className="pp-url"><label className="sr-only" htmlFor="pp-link">Link de la propuesta</label>
                          <input className="input sm mono" id="pp-link" readOnly value={urlOf(live)} onFocus={e => e.currentTarget.select()} />
                          <button type="button" className="btn" data-size="sm" onClick={() => void copyLink()}><Icon name="copy" className="i sm" />Copiar</button></div>
                        <div className="row wrap gap-sm">
                          <a className="btn" data-variant="outline" data-size="sm" href={urlOf(live)} target="_blank" rel="noopener"><Icon name="external" className="i sm" />Abrir vista del cliente</a>
                          <a className="btn" data-variant="outline" data-size="sm" href={waHref(message)} target="_blank" rel="noopener"><Icon name="message" className="i sm" />WhatsApp</a>
                          <a className="btn" data-variant="outline" data-size="sm" href={mailHref(current, deal(current.deal_id), message)}><Icon name="mail" className="i sm" />Email</a>
                          <span className="grow" />
                          {canManage && <button type="button" className="btn" data-variant="ghost" data-size="sm" disabled={busy} onClick={regenerate}><Icon name="refresh" className="i sm" />Link nuevo</button>}
                          {canManage && <button type="button" className="btn" data-variant="ghost" data-size="sm" disabled={busy} onClick={revoke}>Desactivar</button>}
                        </div>
                        <p className="muted xs m-0">{'Vence con la propuesta: ' + fmt.fmtLong(current.valid_until) + '. Cualquiera que tenga el link la puede ver.'}</p>
                      </div>
                    ) : (
                      <div className="row wrap"><span className="muted small grow">No hay un link activo: el cliente no puede abrir la propuesta.</span>
                        {canManage && <button type="button" className="btn" data-size="sm" disabled={busy} onClick={createLink}><Icon name="link" className="i sm" />Crear link</button>}</div>
                    )}
                  </section>
                )}
                <ol className="pp-timeline" aria-label="Historial">
                  {timeline(current).map(t => (
                    <li key={t.k}><span className="pp-dot"><Icon name={t.ic} className="i xs" /></span>
                      <div className="minw-0"><span>{t.k}</span> <span className="muted xs">{fmt.fmtShort(fmt.dayIn(t.ts), true)}</span>
                        {t.sub && <div className="muted xs wrap-text">{t.sub}</div>}</div></li>
                  ))}
                </ol>
              </div>
            )}

            {editable ? (
              <div className="stack">
                <div className="field" data-invalid={!!errs['pp-title'] || undefined}><label className="label" htmlFor="pp-title">Título <span className="muted">(obligatorio)</span></label>
                  <input className="input" id="pp-title" autoFocus={!current} maxLength={200} value={form.title} placeholder="Performance Google + Meta para Andes Outdoor" onChange={e => setForm(f => ({ ...f, title: e.target.value }))}
                    aria-invalid={!!errs['pp-title'] || undefined} aria-describedby="pp-e-title" />
                  {errs['pp-title'] && <p className="field-error" id="pp-e-title" role="alert">{errs['pp-title']}</p>}</div>
                <div className="grid2">
                  <div className="field"><label className="label" htmlFor="pp-deal">Oportunidad <span className="muted">(opcional)</span></label>
                    <select className="select" id="pp-deal" value={form.deal_id} onChange={e => setForm(f => withDeal(f, deal(e.target.value)) as Form)}>
                      <option value="">Sin oportunidad</option>
                      {(dealOptions(data.deals, form.deal_id) as typeof data.deals).map(d => <option key={d.id} value={d.id}>{(d.company_name || client(d.client_id)?.name || '—') + ' · ' + d.title}</option>)}</select></div>
                  <div className="field"><label className="label" htmlFor="pp-client">Cliente</label>
                    <select className="select" id="pp-client" value={form.client_id} disabled={!!formDeal?.client_id} onChange={e => setForm(f => ({ ...f, client_id: e.target.value }))}>
                      <option value="">{formDeal?.company_name ? 'Prospecto: ' + formDeal.company_name : 'Prospecto nuevo'}</option>
                      {(clientOptions(data.clients, form.client_id) as typeof data.clients).map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
                    {!form.client_id && <span className="muted xs">Al aceptarse se crea el cliente.</span>}</div>
                </div>
                <div className="pp-grid3">
                  <div className="field" data-invalid={!!errs['pp-cur'] || undefined}><label className="label" htmlFor="pp-cur">Moneda</label>
                    <select className="select" id="pp-cur" value={form.currency} onChange={e => setForm(f => ({ ...f, currency: e.target.value }))} aria-invalid={!!errs['pp-cur'] || undefined} aria-describedby="pp-e-cur">
                      {(CURRENCIES as string[]).map(c => <option key={c} value={c}>{c}</option>)}</select>
                    {errs['pp-cur'] && <p className="field-error" id="pp-e-cur" role="alert">{errs['pp-cur']}</p>}</div>
                  <div className="field" data-invalid={!!errs['pp-valid'] || undefined}><label className="label" htmlFor="pp-valid">Válida hasta</label>
                    <input className="input" id="pp-valid" type="date" value={form.valid_until} min={today} onChange={e => setForm(f => ({ ...f, valid_until: e.target.value }))} aria-invalid={!!errs['pp-valid'] || undefined} aria-describedby="pp-e-valid" />
                    {!form.valid_until && !errs['pp-valid'] && <span className="muted xs">Sin fecha: 15 días desde que se envíe.</span>}
                    {errs['pp-valid'] && <p className="field-error" id="pp-e-valid" role="alert">{errs['pp-valid']}</p>}</div>
                  <div className="field" data-invalid={!!errs['pp-tax'] || undefined}><label className="label" htmlFor="pp-tax">IVA a sumar (%)</label>
                    <input className="input" id="pp-tax" type="number" inputMode="decimal" min={0} max={100} step={0.5} value={form.tax_pct} onChange={e => setForm(f => ({ ...f, tax_pct: e.target.value === '' ? '' : Number(e.target.value) }))}
                      aria-invalid={!!errs['pp-tax'] || undefined} aria-describedby="pp-h-tax pp-e-tax" />
                    {!errs['pp-tax'] && <span className="muted xs" id="pp-h-tax">{Number(form.tax_pct) ? 'Se suma al precio: el total con IVA queda más alto.' : '0 = precios sin IVA'}</span>}
                    {errs['pp-tax'] && <p className="field-error" id="pp-e-tax" role="alert">{errs['pp-tax']}</p>}</div>
                </div>
                <div className="field">
                  <div className="row"><label className="label grow" htmlFor="pp-intro">Presentación</label>
                    <button type="button" className="link-btn xs" aria-pressed={preview.intro} onClick={() => setPreview(v => ({ ...v, intro: !v.intro }))}>{preview.intro ? 'Editar' : 'Vista previa'}</button></div>
                  {preview.intro ? <Md text={form.intro} className="pp-md pp-box" empty="Sin texto." /> : (
                    <>
                      <textarea className="textarea" id="pp-intro" rows={4} maxLength={5000} value={form.intro} onChange={e => setForm(f => ({ ...f, intro: e.target.value }))}
                        placeholder={'Hola Lucía, como hablamos…\n\n- Auditoría inicial\n- Campañas de búsqueda'} />
                      <span className="muted xs">Párrafos separados por una línea en blanco; listas con «- » al principio.</span>
                    </>
                  )}
                </div>
              </div>
            ) : (
              <div className="stack-sm">
                <dl className="kv">
                  <div><dt>Para</dt><dd><span>{party(current ?? form)}</span>{prospect(current ?? form) && <span className="muted"> · prospecto</span>}</dd></div>
                  {formDeal && <div><dt>Oportunidad</dt><dd>{formDeal.title}</dd></div>}
                  {owner && <div><dt>Responsable</dt><dd>{owner}</dd></div>}
                  <div><dt>Válida hasta</dt><dd>{form.valid_until ? fmt.fmtLong(form.valid_until) + (validNote ? ' · ' + validNote : '') : 'Sin fecha (15 días desde que se envíe)'}</dd></div>
                  <div><dt>IVA</dt><dd>{Number(form.tax_pct) ? 'Se suma ' + fmt.pctText(form.tax_pct, 2) + ' al precio' : 'Precios sin IVA'}</dd></div>
                </dl>
                {form.intro && <Md text={form.intro} className="pp-md" />}
              </div>
            )}

            <fieldset className="fieldset-reset stack-sm">
              <legend className="label">Servicios</legend>
              {editable ? <ItemEditor form={form} setForm={setForm} errs={errs} hoursOn={hoursOn} /> : (
                <div className="mini-list">
                  {current && items(current.id).map((it: Item) => (
                    <div key={it.id} className="mini-row items-start">
                      <Icon name={it.kind === 'retainer' ? 'repeat' : 'briefcase'} className="i sm muted mt-xs" />
                      <div className="grow minw-0 wrap-text"><div><span>{it.title}</span> <span className="badge" data-variant="outline">{KIND[it.kind] ?? it.kind}</span></div>
                        {it.description && <div className="muted xs">{it.description}</div>}
                        {Number(it.quantity) !== 1 && <div className="muted xs">{fmt.num(it.quantity, 2) + ' × ' + moneyText(it.unit_cents, form.currency, fmt)}</div>}
                        {(serviceDetails(it) as string[]).length > 0 && <ul className="pp-det">{(serviceDetails(it) as string[]).map((t, k) => <li key={k}>{t}</li>)}</ul>}</div>
                      <span className="money tnum">{moneyText(it.amount_cents, form.currency, fmt) + (it.kind === 'retainer' ? '/mes' : '')}</span>
                    </div>
                  ))}
                  {current && !items(current.id).length && <div className="empty-state compact bare"><strong>Sin servicios</strong></div>}
                </div>
              )}
            </fieldset>

            <dl className="pp-totals" aria-label="Totales">
              {(totalRows(shownTotals, form.tax_pct, form.currency, fmt) as TotalRow[]).map((r, k) => (
                <div key={k} className={['pp-trow', r.strong ? 'strong' : '', r.first ? 'first' : ''].join(' ').trim()}><dt>{r.l}</dt><dd className="money">{r.v}</dd></div>))}
              {!Number(form.tax_pct) ? <p className="muted xs m-0">{taxNote(form.tax_pct)}</p> : <p className="muted xs m-0">El IVA se suma al precio de los servicios. El cliente ve estos mismos totales.</p>}
            </dl>

            {(editable || form.terms) && (
              <div className="field">
                <div className="row"><label className="label grow" htmlFor="pp-terms">Condiciones</label>
                  {editable && <button type="button" className="link-btn xs" aria-pressed={preview.terms} onClick={() => setPreview(v => ({ ...v, terms: !v.terms }))}>{preview.terms ? 'Editar' : 'Vista previa'}</button>}</div>
                {editable && !preview.terms
                  ? <textarea className="textarea" id="pp-terms" rows={3} maxLength={5000} value={form.terms} placeholder="Forma de pago, ajuste, permanencia, preaviso…" onChange={e => setForm(f => ({ ...f, terms: e.target.value }))} />
                  : <Md text={form.terms} className={'pp-md' + (editable ? ' pp-box' : '')} empty="Sin texto." />}
              </div>
            )}
          </section>

          <footer>
            {form.id && canDelete && (
              <button type="button" className="btn" data-variant="ghost" data-size="sm" disabled={busy} onClick={() => void askDelete()}
                aria-label={current?.status === 'draft' ? 'Eliminar borrador' : 'Eliminar propuesta'} title={current?.status === 'draft' ? 'Eliminar borrador' : 'Eliminar propuesta'}><Icon name="trash" /></button>
            )}
            {current && <button type="button" className="btn" data-variant="outline" data-size="sm" onClick={() => void printDoc()}><Icon name="file" className="i sm" />Imprimir / PDF</button>}
            {canManage && current && current.status !== 'draft' && <button type="button" className="btn" data-variant="outline" data-size="sm" disabled={busy} onClick={doDuplicate}><Icon name="copy" className="i sm" />Duplicar como nueva versión</button>}
            <span className="grow" />
            {summary && <div className="form-summary" role="alert"><span>{summary}</span>{errList.length > 0 && <button type="button" onClick={focusFirst}>Ver</button>}</div>}
            {editable && form.id && !dirty && !summary && <span className="form-summary muted">Sin cambios</span>}
            {canManage && current && ['sent', 'viewed'].includes(current.st) && <button type="button" className="btn" data-variant="outline" data-size="sm" disabled={busy} onClick={askReject}>Marcar rechazada</button>}
            <button type="button" className="btn" data-variant="outline" data-size="sm" onClick={requestClose}>{editable ? 'Cancelar' : 'Cerrar'}</button>
            {canManage && current && ['sent', 'viewed'].includes(current.st) && <button type="button" className="btn" data-size="sm" disabled={busy} onClick={askAccept}><Icon name="check" className="i sm" />Marcar aceptada</button>}
            {editable && (
              <button type="button" className="btn" data-variant="outline" data-size="sm" disabled={busy || (!!form.id && !dirty)} onClick={() => void save()}>
                <span>{saveDraft.isPending && !working ? 'Guardando…' : 'Guardar borrador'}</span><kbd className="kbd ml-xs hide-sm">{isMac ? '⌘↵' : 'Ctrl↵'}</kbd></button>
            )}
            {editable && <button type="button" className="btn" data-size="sm" disabled={busy} onClick={askSend}><Icon name="send" className="i sm" />Enviar</button>}
          </footer>
        </article>
      </Dialog>

      <AskDialog key={ask?.title ?? ''} ask={ask} onClose={() => setAsk(null)} />
      <ConfirmDialog id="pp-discard" open={discard} title="¿Descartar los cambios?" confirm="Descartar cambios" cancel="Seguir editando" destructive
        onConfirm={() => { setDiscard(false); onClose(); }} onCancel={() => setDiscard(false)}>Hay cambios sin guardar. Si salís ahora, se pierden.</ConfirmDialog>
      {dialog === 'accept' && current && (
        <AcceptDialog p={current} items={items(current.id)} deal={deal(current.deal_id)} clients={data.clients} today={today} busy={accept.isPending} onConfirm={doAccept} onClose={() => setDialog(null)} />
      )}
      {dialog === 'reject' && current && (
        <RejectDialog p={current} deal={deal(current.deal_id)} proposals={data.proposals} today={today} busy={reject.isPending} onConfirm={doReject} onClose={() => setDialog(null)} />
      )}
      {del && <DeleteDialog impact={del.impact} busy={remove.isPending} error={del.error} onConfirm={doDelete} onClose={() => setDel(null)} />}
      {sheet && <PrintSheet sheet={sheet} today={today} />}
    </>
  );
}

/** Un renglón que lleva a la ficha (cliente o proyecto, todavía en la app de Alpine); sin permiso, solo texto. */
function LinkRow({ href, icon, children }: { href: string; icon: string; children: ReactNode }) {
  const body = <><Icon name={icon} className="i sm" /><span className="grow minw-0">{children}</span>{href && <Icon name="chevron-right" className="i sm muted" />}</>;
  return href ? <a className="mini-row pp-link-row" href={href}>{body}</a> : <div className="mini-row pp-link-row">{body}</div>;
}
