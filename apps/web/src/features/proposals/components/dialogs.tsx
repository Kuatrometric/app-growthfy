// Diálogos del panel de una propuesta: confirmar (con una opción), marcar aceptada (crea el cliente y los proyectos), marcar rechazada y eliminar.
import { useState, type FormEvent } from 'react';
import { LABELS } from '@growthfy/core/labels.js';
import { REJECT_CODES, buildConversion, rejectDealEffect, rejectInputError } from '@growthfy/core/proposals.js';
import { confirmsName, proposalDeleteText } from '@growthfy/core/delete.js';
import { acceptAmount, acceptInputError, moneyText, numText } from '@growthfy/client/proposals/model.js';
import { Dialog } from '../../../components/dialog.tsx';
import { ConfirmDialog } from '../../../components/confirm-dialog.tsx';
import { Icon } from '../../../components/icon.tsx';
import { useFormat } from '../../../lib/format.ts';
import type { Client, Deal, DeleteImpact, Item, Proposal, Row } from '../types.ts';

const LOST = LABELS.lostReason as Record<string, string>;
const fmtMonth = (d: string) => new Intl.DateTimeFormat('es-AR', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(d + 'T00:00:00Z')).replace(' de ', ' ');

/** Confirmación de una acción, con una opción tildable (por ejemplo, marcar reemplazada la versión anterior al enviar). */
export interface Ask { title: string; desc: string; ok: string; run: (checked: boolean) => void; destructive?: boolean; option?: string }

export function AskDialog({ ask, onClose }: { ask: Ask | null; onClose: () => void }) {
  const [checked, setChecked] = useState(true);
  return (
    <Dialog open={!!ask} onRequestClose={onClose} className="alert-dialog" role="alertdialog" labelledBy="pp-ask-title" describedBy="pp-ask-desc">
      {ask && (
        <div>
          <header><h2 id="pp-ask-title">{ask.title}</h2><p id="pp-ask-desc">{ask.desc}</p>
            {ask.option && <label className="crm-check on mt-sm"><input type="checkbox" className="input" checked={checked} onChange={e => setChecked(e.target.checked)} /><span className="small">{ask.option}</span></label>}</header>
          <footer>
            <button type="button" className="btn" data-variant="outline" onClick={onClose}>Cancelar</button>
            <button type="button" className="btn" data-variant={ask.destructive ? 'destructive' : undefined} onClick={() => { const run = ask.run; onClose(); run(!!ask.option && checked); }}>{ask.ok}</button>
          </footer>
        </div>
      )}
    </Dialog>
  );
}

interface AcceptProps { p: Row; items: Item[]; deal: Deal | null; clients: Client[]; today: string; busy: boolean; onConfirm: (name: string, email: string, setError: (e: string) => void) => void; onClose: () => void }

/** Marcar aceptada (por teléfono o WhatsApp): quién aceptó y qué se va a crear. */
export function AcceptDialog({ p, items, deal, clients, today, busy, onConfirm, onClose }: AcceptProps) {
  const { fmt } = useFormat();
  const [name, setName] = useState(deal?.contact_name ?? '');
  const [email, setEmail] = useState(deal?.contact_email ?? '');
  const [error, setError] = useState('');
  const [ask, setAsk] = useState(false);
  const dirty = name !== (deal?.contact_name ?? '') || email !== (deal?.contact_email ?? '');
  const requestClose = () => { if (busy) return; if (dirty) setAsk(true); else onClose(); };
  type Conv = { client: { name: string } | null; client_id: string | null; projects: { row: { name: string; kind: string; fee_cents: number; currency: string; start_on: string; end_on: string | null } }[] };
  let preview: Conv | null = null, previewError = '';
  try { preview = buildConversion({ proposal: p, items, deal, today, now: '' }) as Conv; } catch (e) { previewError = e instanceof Error ? e.message : String(e); }
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const bad = acceptInputError(name, email) as string;
    if (bad) { setError(bad); return; }
    setError('');
    onConfirm(name, email, setError);
  };
  const msg = error || previewError;

  return (
    <>
      <Dialog open onRequestClose={requestClose} className="dialog" labelledBy="pp-acc-title" describedBy="pp-acc-desc">
        <form className="sm:max-w-md" onSubmit={submit} noValidate>
          <button type="button" aria-label="Cerrar" onClick={requestClose}><Icon name="x" /></button>
          <header>
            <h2 id="pp-acc-title">{'Marcar aceptada · ' + numText(p)}</h2>
            <p id="pp-acc-desc">Por ejemplo, si el cliente la aceptó por teléfono o por WhatsApp. Se crean el cliente y los proyectos en un solo paso.</p>
          </header>
          <section className="stack">
            <p className="pp-box small m-0"><strong>El cliente acepta: </strong><span>{acceptAmount(p, fmt)}</span>.</p>
            <div className="grid2">
              <div className="field"><label className="label" htmlFor="pp-acc-name">Aceptó</label>
                <input className="input" id="pp-acc-name" autoFocus maxLength={120} value={name} placeholder="Nombre y apellido" onChange={e => setName(e.target.value)} /></div>
              <div className="field"><label className="label" htmlFor="pp-acc-email">Email <span className="muted">(opcional)</span></label>
                <input className="input" id="pp-acc-email" type="email" maxLength={200} value={email} placeholder="nombre@empresa.com" onChange={e => setEmail(e.target.value)} /></div>
            </div>
            {preview && (
              <div className="pp-box stack-xs small">
                <strong className="xs muted">Se va a crear</strong>
                <div className="row gap-sm"><Icon name="building" className="i sm" />
                  <span>{preview.client ? 'Cliente «' + preview.client.name + '» en onboarding' : 'Proyectos para ' + (clients.find(c => c.id === preview!.client_id)?.name || 'el cliente')}</span></div>
                {preview.projects.map((pj, k) => {
                  const monthly = pj.row.kind === 'retainer';
                  return (
                    <div key={k} className="row gap-sm items-start"><Icon name={monthly ? 'repeat' : 'briefcase'} className="i sm mt-xs" />
                      <div className="minw-0"><span>{pj.row.name}</span> · <span className="money">{moneyText(pj.row.fee_cents, pj.row.currency, fmt) + (monthly ? '/mes' : '')}</span>
                        <div className="muted xs">{monthly ? 'Desde el ' + fmt.fmtLong(pj.row.start_on) + (pj.row.end_on ? ' hasta el ' + fmt.fmtLong(pj.row.end_on) : ', sin fecha de fin') + (pj.row.start_on < today ? ' (se factura ' + fmtMonth(pj.row.start_on) + ' completo)' : '') : 'Arranca hoy'}</div></div></div>
                  );
                })}
                {deal && <div className="row gap-sm"><Icon name="circle-check" className="i sm" /><span>La oportunidad pasa a «Ganado».</span></div>}
              </div>
            )}
            {msg && <div className="alert" data-variant="destructive" role="alert"><Icon name="alert" /><section><p>{msg}</p></section></div>}
          </section>
          <footer>
            <button type="button" className="btn" data-variant="outline" onClick={requestClose}>Cancelar</button>
            <button type="submit" className="btn" disabled={busy || !!previewError}>{busy ? 'Convirtiendo…' : 'Aceptar y crear proyectos'}</button>
          </footer>
        </form>
      </Dialog>
      <ConfirmDialog id="pp-acc-discard" open={ask} title="¿Descartar los cambios?" confirm="Descartar cambios" cancel="Seguir editando" destructive
        onConfirm={() => { setAsk(false); onClose(); }} onCancel={() => setAsk(false)}>Hay cambios sin guardar. Si salís ahora, se pierden.</ConfirmDialog>
    </>
  );
}

interface RejectProps { p: Row; deal: Deal | null; proposals: Proposal[]; today: string; busy: boolean; onConfirm: (v: { code: string; detail: string; action: string; effect: string }, setError: (e: string) => void) => void; onClose: () => void }

/** Marcar rechazada: motivo fijo (los mismos que «Marcar como perdida») y qué pasa con la oportunidad. */
export function RejectDialog({ p, deal, proposals, today, busy, onConfirm, onClose }: RejectProps) {
  const { fmt } = useFormat();
  const [code, setCode] = useState('');
  const [detail, setDetail] = useState('');
  const [action, setAction] = useState('negotiation');
  const [error, setError] = useState<{ field: string; message: string } | null>(null);
  const [ask, setAsk] = useState(false);
  const dirty = !!(code || detail.trim());
  const requestClose = () => { if (busy) return; if (dirty) setAsk(true); else onClose(); };
  const fx = rejectDealEffect({ proposal: p, deal, proposals, action, today }) as { effect: string; others: Proposal[] };
  const outcome = fx.effect === 'kept'
    ? `«${deal?.title}» no cambia: todavía tiene ${fx.others.length === 1 ? 'la propuesta ' + numText(fx.others[0]) : fmt.plural(fx.others.length, 'otra propuesta vigente', 'otras propuestas vigentes')}.` : '';
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const bad = rejectInputError(p, { code, detail, action }, today) as { field: string; message: string } | null;
    if (bad) { setError(bad); requestAnimationFrame(() => document.querySelector<HTMLElement>('#pp-rej-form [aria-invalid="true"], #pp-rej-form [data-invalid] input')?.focus()); return; }
    setError(null);
    onConfirm({ code, detail, action, effect: fx.effect }, m => setError({ field: '', message: m }));
  };
  const clear = () => setError(null);

  return (
    <>
      <Dialog open onRequestClose={requestClose} className="dialog" labelledBy="pp-rej-title" describedBy="pp-rej-desc">
        <form id="pp-rej-form" className="sm:max-w-md" onSubmit={submit} noValidate>
          <button type="button" aria-label="Cerrar" onClick={requestClose}><Icon name="x" /></button>
          <header>
            <h2 id="pp-rej-title">{'Marcar rechazada la propuesta ' + numText(p)}</h2>
            <p id="pp-rej-desc">El link deja de funcionar. Si después cambia algo, la podés duplicar como nueva versión.</p>
          </header>
          <section className="stack-md">
            <div className="stack-xs" data-invalid={error?.field === 'code' || undefined}>
              <span className="label" id="pp-rej-code-l">Motivo</span>
              <div className="crm-reasons" role="radiogroup" aria-labelledby="pp-rej-code-l">
                {(REJECT_CODES as string[]).map(r => (
                  <label key={r} className={'crm-reason' + (code === r ? ' on' : '')}>
                    <input type="radio" name="pp-rej-code" className="input" value={r} checked={code === r} onChange={() => { setCode(r); clear(); }} /><span>{LOST[r] ?? r}</span></label>
                ))}
              </div>
              {error?.field === 'code' && <p className="field-error" role="alert">{error.message}</p>}</div>
            <div className="field" data-invalid={error?.field === 'detail' || undefined}><label className="label" htmlFor="pp-rej-reason">Detalle <span className="muted">{code === 'otro' ? '(obligatorio)' : '(opcional)'}</span></label>
              <textarea className="textarea" id="pp-rej-reason" rows={2} maxLength={500} placeholder="Por ejemplo: eligieron un freelancer más barato" value={detail}
                onChange={e => { setDetail(e.target.value); clear(); }} aria-invalid={error?.field === 'detail' || undefined} />
              {error?.field === 'detail' && <p className="field-error" role="alert">{error.message}</p>}</div>
            {deal && !['won', 'lost'].includes(deal.stage) && (
              <fieldset className="fieldset-reset stack-sm">
                <legend className="label">¿Qué pasa con la oportunidad?</legend>
                {outcome ? <p className="muted small m-0">{outcome}</p> : (
                  <>
                    <div className="crm-reasons" role="radiogroup" aria-label="Qué pasa con la oportunidad">
                      <label className={'crm-reason' + (action === 'negotiation' ? ' on' : '')}><input type="radio" name="pp-rej-action" className="input" value="negotiation" checked={action === 'negotiation'} onChange={() => setAction('negotiation')} /><span>Volver a Negociación</span></label>
                      <label className={'crm-reason' + (action === 'lost' ? ' on' : '')}><input type="radio" name="pp-rej-action" className="input" value="lost" checked={action === 'lost'} onChange={() => setAction('lost')} /><span>Marcar como perdida</span></label>
                    </div>
                    <p className="muted xs m-0">{action === 'lost' ? 'Pasa a Perdido con este motivo y sale del pipeline.' : 'Sigue abierta en el pipeline, en Negociación.'}</p>
                  </>
                )}
              </fieldset>
            )}
            {error && !['code', 'detail'].includes(error.field) && <div className="alert" data-variant="destructive" role="alert"><Icon name="alert" /><section><p>{error.message}</p></section></div>}
          </section>
          <footer>
            <button type="button" className="btn" data-variant="outline" onClick={requestClose}>Cancelar</button>
            <button type="submit" className="btn" data-variant="destructive" disabled={busy}>{busy ? 'Guardando…' : 'Marcar rechazada'}</button>
          </footer>
        </form>
      </Dialog>
      <ConfirmDialog id="pp-rej-discard" open={ask} title="¿Descartar los cambios?" confirm="Descartar cambios" cancel="Seguir editando" destructive
        onConfirm={() => { setAsk(false); onClose(); }} onCancel={() => setAsk(false)}>Hay cambios sin guardar. Si salís ahora, se pierden.</ConfirmDialog>
    </>
  );
}

/** Eliminar: o se explica por qué no se puede (aceptada), o se muestra qué se borra y, si tiene links, se pide el título. */
export function DeleteDialog({ impact, busy, error, onConfirm, onClose }: { impact: DeleteImpact; busy: boolean; error: string; onConfirm: (typed: string) => void; onClose: () => void }) {
  const [typed, setTyped] = useState('');
  const text = proposalDeleteText(impact) as { deletes: string[]; unlinks: string[] };
  const ready = impact.can_delete && (!impact.confirm_required || confirmsName(typed, impact.proposal.title));
  const links = impact.deletes.share_links ?? 0;
  return (
    <Dialog open onRequestClose={() => { if (!busy) onClose(); }} className="alert-dialog" role="alertdialog" labelledBy="pp-del-title" describedBy="pp-del-desc">
      <div>
        <header>
          <h2 id="pp-del-title">{impact.can_delete ? '¿Eliminar la propuesta #' + impact.proposal.number + ' para siempre?' : 'No se puede eliminar la propuesta #' + impact.proposal.number}</h2>
          <div id="pp-del-desc" className="stack-sm">
            {!impact.can_delete ? (
              <>
                <p>El cliente la aceptó y de ahí salieron su ficha y sus proyectos. Queda como constancia de lo aceptado.</p>
                <p>Si ya no corresponde, cerrá o archivá los proyectos que salieron de ella.</p>
              </>
            ) : (
              <>
                <p>{'«' + impact.proposal.title + '». '}No se puede deshacer.</p>
                {text.deletes.length > 0 && <p><strong>Se borra con ella:</strong> {text.deletes.join(', ') + '.'}
                  {links > 0 && ' ' + (links === 1 ? 'El link' : 'Los links') + ' que tiene el cliente deja' + (links === 1 ? '' : 'n') + ' de funcionar.'}</p>}
                {text.unlinks.length > 0 && <p><strong>Queda:</strong> {text.unlinks.join(', ') + ', como propuesta suelta.'}</p>}
                {impact.confirm_required && (
                  <div className="field"><label className="label" htmlFor="pp-del-name">{'Para confirmar, escribí «' + impact.proposal.title + '»'}</label>
                    <input className="input" id="pp-del-name" autoComplete="off" spellCheck={false} value={typed} onChange={e => setTyped(e.target.value)}
                      onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); if (ready && !busy) onConfirm(typed); } }} /></div>
                )}
                {error && <p className="field-error" role="alert">{error}</p>}
              </>
            )}
          </div>
        </header>
        <footer>
          <button type="button" className="btn" data-variant="outline" onClick={onClose}>{impact.can_delete ? 'Cancelar' : 'Entendido'}</button>
          {impact.can_delete && <button type="button" className="btn" data-variant="destructive" disabled={busy || !ready} onClick={() => onConfirm(typed)}>{busy ? 'Eliminando…' : 'Eliminar para siempre'}</button>}
        </footer>
      </div>
    </Dialog>
  );
}
