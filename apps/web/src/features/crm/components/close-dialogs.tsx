// Cerrar una oportunidad: perdida (el motivo es obligatorio) y ganada (ofrece crear el cliente y, después, los próximos pasos).
import { useState, type FormEvent } from 'react';
import { MANAGE, REASONS, composeLostReason } from '@growthfy/client/crm/model.js';
import { moduleOn } from '@growthfy/client/session/model.js';
import { ConfirmDialog } from '../../../components/confirm-dialog.tsx';
import { Dialog } from '../../../components/dialog.tsx';
import { Icon } from '../../../components/icon.tsx';
import { alpineHref, screenHref, screenLink } from '../../../lib/screens.ts';
import { useCurrentSession } from '../../../lib/session-context.ts';
import { toast } from '../../../lib/toast.ts';
import { explain, type useDealActions } from '../api/crm-actions.ts';
import type { Client, CrmData, Deal } from '../types.ts';
import { REASON_LABEL } from './view.ts';

export function LoseDialog({ deal, onCancel, onConfirm }: { deal: Deal; onCancel: () => void; onConfirm: (reason: string) => Promise<boolean> }) {
  const [code, setCode] = useState('');
  const [detail, setDetail] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [discard, setDiscard] = useState(false);
  const requestClose = () => { if (busy) return; if (code || detail.trim()) setDiscard(true); else onCancel(); };
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (!code) { setError('Elegí el motivo: sirve para entender por qué se pierden oportunidades.'); return; }
    if (code === 'otro' && !detail.trim()) { setError('Contá brevemente el motivo.'); return; }
    if (detail.length > 500) { setError('El detalle puede tener hasta 500 caracteres.'); return; }
    setBusy(true); setError('');
    await onConfirm(composeLostReason(code, detail) as string);
    setBusy(false);
  };
  return (
    <>
      <Dialog open={!discard} onRequestClose={requestClose} className="dialog" labelledBy="crm-lose-title" describedBy="crm-lose-desc">
        <form className="sm:max-w-md" onSubmit={e => void submit(e)} noValidate>
          <button type="button" aria-label="Cerrar" onClick={requestClose}><Icon name="x" /></button>
          <header><h2 id="crm-lose-title">Marcar como perdida</h2>
            <p id="crm-lose-desc">¿Por qué se perdió «{deal.title}»? Sirve para ver qué falla en el pipeline.</p></header>
          <section className="stack-md">
            <div className="crm-reasons" role="radiogroup" aria-label="Motivo">
              {(REASONS as string[]).map(r => (
                <label key={r} className={'crm-reason' + (code === r ? ' on' : '')}>
                  <input type="radio" name="crm-lost-reason" className="input" value={r} checked={code === r} onChange={() => { setCode(r); setError(''); }} /><span>{REASON_LABEL[r]}</span></label>
              ))}
            </div>
            <div className="field"><label className="label" htmlFor="crm-lose-detail">Detalle <span className="muted">{code === 'otro' ? '(obligatorio)' : '(opcional)'}</span></label>
              <textarea className="textarea" id="crm-lose-detail" rows={2} maxLength={500} placeholder="Por ejemplo: eligieron un freelancer más barato" value={detail}
                onChange={e => { setDetail(e.target.value); setError(''); }} /></div>
            {error && <div className="alert" data-variant="destructive" role="alert"><Icon name="alert" /><section><p>{error}</p></section></div>}
          </section>
          <footer><button type="button" className="btn" data-variant="outline" onClick={requestClose}>Cancelar</button>
            <button type="submit" className="btn" data-variant="destructive" disabled={busy}>{busy ? 'Guardando…' : 'Marcar como perdida'}</button></footer>
        </form>
      </Dialog>
      <ConfirmDialog id="crm-lose-discard" open={discard} title="¿Descartar el motivo?" confirm="Descartar" cancel="Seguir editando" destructive
        onConfirm={onCancel} onCancel={() => setDiscard(false)}>La oportunidad queda en su etapa y se pierde lo que escribiste.</ConfirmDialog>
    </>
  );
}

export interface WinState { deal: Deal; position: number; step: 1 | 2; createClient: boolean; client: Client | null }

export function WinDialog({ state, data, persona, actions, onChange, onClose }: {
  state: WinState; data: CrmData | undefined; persona: string; actions: ReturnType<typeof useDealActions>; onChange: (s: WinState) => void; onClose: () => void;
}) {
  const session = useCurrentSession();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const canClients = session.has('clientes:manage');
  const canProposals = session.has(MANAGE) && moduleOn(session.settings, 'proposals');
  const canProjects = session.has('proyectos:manage') && moduleOn(session.settings, 'projects');
  const d = data?.deals.find(x => x.id === state.deal.id) ?? state.deal;

  const confirm = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true); setError('');
    try {
      const r = await actions.win(state.deal, state.position, state.createClient && !state.deal.client_id);
      onChange({ ...state, deal: r.deal, client: r.client, step: 2 });
    } catch (err) { setError(explain(err)); toast('error', 'No se pudo marcar como ganada', explain(err)); }
    setBusy(false);
  };
  const go = (href: string) => { onClose(); window.location.assign(href); };

  if (state.step === 1) {
    return (
      <Dialog open onRequestClose={() => { if (!busy) onClose(); }} className="dialog" labelledBy="crm-win-title" describedBy="crm-win-desc">
        <form className="sm:max-w-md" onSubmit={e => void confirm(e)} noValidate>
          <button type="button" aria-label="Cerrar" onClick={onClose}><Icon name="x" /></button>
          <header><h2 id="crm-win-title">¡Ganaste esta oportunidad!</h2>
            <p id="crm-win-desc">«{d.title}» pasa a Ganado. Todavía no es cliente de la agencia.</p></header>
          <section className="stack-md">
            <label className={'crm-check' + (state.createClient ? ' on' : '') + (canClients ? '' : ' off')}>
              <input type="checkbox" className="input" checked={state.createClient} disabled={!canClients} onChange={e => onChange({ ...state, createClient: e.target.checked })} />
              <span className="stack-2xs"><strong className="small">{'Crear el cliente «' + (d.company_name || d.title || '') + '»'}</strong>
                {canClients
                  ? <span className="muted xs">{'En onboarding, en ' + (d.currency || '') + ', con su checklist' + (d.contact_name ? ' y ' + d.contact_name + ' como contacto principal' : '') + '.'}</span>
                  : <span className="muted xs">No tenés permiso para crear clientes: lo puede hacer alguien con «Crear y editar clientes».</span>}</span>
            </label>
            {error && <div className="alert" data-variant="destructive" role="alert"><Icon name="alert" /><section><p>{error}</p></section></div>}
          </section>
          <footer><button type="button" className="btn" data-variant="outline" onClick={onClose}>Cancelar</button>
            <button type="submit" className="btn" disabled={busy}>{busy ? 'Guardando…' : 'Marcar como ganada'}</button></footer>
        </form>
      </Dialog>
    );
  }
  return (
    <Dialog open onRequestClose={onClose} className="dialog" labelledBy="crm-won-title">
      <div className="sm:max-w-md">
        <button type="button" aria-label="Cerrar" onClick={onClose}><Icon name="x" /></button>
        <header><h2 id="crm-won-title">Oportunidad ganada</h2>
          <p>{d.title}{state.client && '. Se creó el cliente ' + state.client.name + '.'}</p></header>
        <section className="stack-sm">
          <p className="small muted">¿Qué sigue?</p>
          <div className="crm-next">
            {canProjects && d.client_id && (
              <button type="button" className="crm-next-btn" onClick={() => go(alpineHref('proyectos', persona))}><Icon name="folder" />
                <span><strong>Crear proyecto</strong><span className="muted xs">Arrancá el proyecto mensual o el puntual.</span></span></button>
            )}
            {state.client && session.has('clientes:view') && (
              <button type="button" className="crm-next-btn" onClick={() => go(screenLink('clients', persona, { open: state.client!.id }))}><Icon name="building" />
                <span><strong>Ver el cliente</strong><span className="muted xs">Completá los datos fiscales y el onboarding.</span></span></button>
            )}
            {canProposals && (
              <button type="button" className="crm-next-btn" onClick={() => go(screenHref('proposals', persona, { new: '1', deal: d.id, client: d.client_id ?? undefined }))}><Icon name="file-text" />
                <span><strong>Crear propuesta</strong><span className="muted xs">Solo si el cliente pide una nueva por link.</span></span></button>
            )}
          </div>
        </section>
        <footer><button type="button" className="btn" onClick={onClose}>Listo</button></footer>
      </div>
    </Dialog>
  );
}
