// Invitar: una persona (le llega un email para elegir su contraseña) o una IA (entra por el MCP con su token, que se muestra una sola vez).
// Sin equipo:manage pero con ia:manage, el mismo diálogo solo suma IA.
import { useState, type FormEvent } from 'react';
import { mcpUrl, grokBotPrompt } from '@growthfy/core/assistant.js';
import { blankInvite, inviteAsAI, inviteErrors, reviewText } from '@growthfy/client/team/model.js';
import { Dialog } from '../../../components/dialog.tsx';
import { ConfirmDialog } from '../../../components/confirm-dialog.tsx';
import { Icon } from '../../../components/icon.tsx';
import { cfg } from '../../../lib/env.ts';
import { useFormat } from '../../../lib/format.ts';
import { toast } from '../../../lib/toast.ts';
import { explain, useInvite, type Invited } from '../api/team-actions.ts';
import type { InviteDraft, InviteErrors, TeamData } from '../types.ts';
import { allowedAiRoles, copyText, useMyPerms, type TeamView } from './shared.ts';

interface Props { data: TeamData; view: TeamView; ai: boolean; onClose: () => void; onAgain: () => void }

export function InviteDialog({ data, view, ai, onClose, onAgain }: Props) {
  const { fmt } = useFormat();
  const mine = useMyPerms();
  const aiRoles = allowedAiRoles(data.roles, view.canManage, mine);
  const [initial] = useState<InviteDraft>(() => {
    const blank = blankInvite(data.roles, view.meId) as InviteDraft;
    return ai ? inviteAsAI({ ...blank, role_id: '' }, { members: data.members, roles: data.roles, aiRoles }) as InviteDraft : blank;
  });
  const [inv, setInv] = useState<InviteDraft>(initial);
  const [tried, setTried] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState<Invited | null>(null);
  const [ask, setAsk] = useState(false);
  const invite = useInvite();
  const busy = invite.isPending;

  const errs = inviteErrors(inv, { members: data.members, agents: data.agents, roles: data.roles }) as InviteErrors;
  const errList = Object.values(errs);
  const hint = !errList.length ? '' : tried ? reviewText(errList.length) : errList[0];
  const dirty = !done && JSON.stringify(inv) !== JSON.stringify(initial);
  const set = <K extends keyof InviteDraft>(k: K, v: InviteDraft[K]) => setInv(x => ({ ...x, [k]: v }));
  const setKind = (kind: 'human' | 'ai') => {
    if (kind === 'ai' && !view.canManageAI) return;
    setInv(x => (kind === 'ai' ? inviteAsAI(x, { members: data.members, roles: data.roles, aiRoles }) as InviteDraft : { ...x, kind }));
  };
  const requestClose = () => { if (busy) return; if (dirty) setAsk(true); else onClose(); };
  const url = mcpUrl(cfg.SUPABASE_URL) as string;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (errList.length) { setTried(true); requestAnimationFrame(() => document.querySelector<HTMLElement>('#tm-inv-form [aria-invalid="true"]')?.focus()); return; }
    setError('');
    invite.mutate(inv, {
      onSuccess: r => setDone(r),
      onError: err => { const m = explain(err); setError(m); toast('error', inv.kind === 'ai' ? 'No se pudo sumar la IA' : 'No se pudo enviar la invitación', m); },
    });
  };

  const roles = inv.kind === 'ai' ? aiRoles : data.roles;
  const owners = data.members.filter(m => m.active !== false);
  const invalid = (k: keyof InviteErrors) => tried && !!errs[k];

  return (
    <>
      <Dialog open onRequestClose={requestClose} className="dialog" labelledBy="tm-inv-title" describedBy="tm-inv-desc">
        {!done && (
          <form id="tm-inv-form" className="sm:max-w-md" onSubmit={submit} noValidate>
            <button type="button" aria-label="Cerrar" onClick={requestClose}><Icon name="x" /></button>
            <header><h2 id="tm-inv-title">{view.canManage ? 'Invitar' : 'Sumar una IA'}</h2>
              <p id="tm-inv-desc">{inv.kind === 'ai' ? 'Una IA (por ejemplo, tu Grok) es un integrante más: entra por el MCP con su token en vez de por email, comenta y mueve tareas con su nombre y puede lo que su rol le permite.'
                : 'Le llega un email para elegir su contraseña y entrar a la agencia con el rol que elijas.'}</p></header>
            <section className="stack">
              {view.canManage && view.canManageAI && (
                <div className="tm-kind" role="radiogroup" aria-label="Qué vas a invitar">
                  <button type="button" role="radio" className="btn" data-size="sm" data-variant={inv.kind === 'ai' ? 'outline' : undefined} aria-checked={inv.kind !== 'ai'} onClick={() => setKind('human')}>
                    <Icon name="user" />Persona <span className="muted xs">· entra por email</span></button>
                  <button type="button" role="radio" className="btn" data-size="sm" data-variant={inv.kind === 'ai' ? undefined : 'outline'} aria-checked={inv.kind === 'ai'} onClick={() => setKind('ai')}>
                    <Icon name="sparkles" />IA <span className="muted xs">· entra por MCP</span></button>
                </div>
              )}
              <div className="field" data-invalid={invalid('name') || undefined}><label className="label" htmlFor="tm-inv-name">Nombre</label>
                <input className="input" id="tm-inv-name" autoFocus maxLength={100} autoComplete="off" value={inv.name} placeholder="Ana Gómez" onChange={e => set('name', e.target.value)}
                  aria-invalid={invalid('name') || undefined} aria-describedby="tm-inv-name-err" />
                {invalid('name') && <p className="field-error" id="tm-inv-name-err" role="alert">{errs.name}</p>}</div>
              {inv.kind === 'ai' && (
                <div className="field" data-invalid={invalid('owner') || undefined}><label className="label" htmlFor="tm-inv-owner">¿De quién es?</label>
                  <select className="select" id="tm-inv-owner" value={inv.owner} onChange={e => set('owner', e.target.value)} aria-invalid={invalid('owner') || undefined}>
                    {owners.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}</select>
                  {invalid('owner') && <p className="field-error" role="alert">{errs.owner}</p>}</div>
              )}
              {inv.kind !== 'ai' && (
                <div className="field" data-invalid={invalid('email') || undefined}><label className="label" htmlFor="tm-inv-email">Email</label>
                  <input className="input" id="tm-inv-email" type="email" autoComplete="off" value={inv.email} placeholder="ana@tuagencia.com" onChange={e => set('email', e.target.value)}
                    aria-invalid={invalid('email') || undefined} aria-describedby="tm-inv-email-err" />
                  {invalid('email') && <p className="field-error" id="tm-inv-email-err" role="alert">{errs.email}</p>}</div>
              )}
              <div className="grid2">
                <div className="field" data-invalid={invalid('role_id') || undefined}><label className="label" htmlFor="tm-inv-role">Rol</label>
                  <select className="select" id="tm-inv-role" value={inv.role_id} onChange={e => set('role_id', e.target.value)} aria-invalid={invalid('role_id') || undefined}>
                    {!roles.some(r => r.id === inv.role_id) && <option value="">Elegí un rol</option>}
                    {roles.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}</select>
                  {invalid('role_id') && <p className="field-error" role="alert">{errs.role_id}</p>}</div>
                {inv.kind !== 'ai' && (
                  <div className="field"><label className="label" htmlFor="tm-inv-title">Puesto <span className="muted xs">(opcional)</span></label>
                    <input className="input" id="tm-inv-title" maxLength={80} value={inv.title} placeholder="Media buyer" onChange={e => set('title', e.target.value)} /></div>
                )}
              </div>
              {inv.kind === 'ai' && <p className="muted xs">Para trabajar tareas le alcanza un rol que vea y gestione tareas. No cuenta en capacidad, horas ni costos.</p>}
              {view.showCapacity && inv.kind !== 'ai' && (
                <p className="muted xs">{view.hoursOn ? 'La capacidad semanal, el costo y la tarifa por hora se cargan después, desde su ficha.' : 'La capacidad semanal se carga después, desde su ficha.'} Por defecto: {fmt.hoursText(view.weeklyDefault * 60, 0) + ' por semana'}.</p>
              )}
            </section>
            <footer>
              {hint && !error && <span className={tried ? 'form-summary' : 'form-summary muted'} role={tried ? 'alert' : undefined}>{hint}</span>}
              {error && <span className="form-summary" role="alert"><span>{error}</span></span>}
              <button type="button" className="btn" data-variant="outline" onClick={requestClose}>Cancelar</button>
              <button type="submit" className="btn" disabled={busy}>{busy ? (inv.kind === 'ai' ? 'Creando…' : 'Enviando…') : (inv.kind === 'ai' ? 'Sumar al equipo' : 'Enviar invitación')}</button></footer>
          </form>
        )}
        {done?.kind === 'ai' && (
          // IA sumada: su acceso por MCP, una sola vez
          <div className="sm:max-w-md">
            <button type="button" aria-label="Cerrar" onClick={onClose}><Icon name="x" /></button>
            <header><h2 id="tm-inv-title">{done.name + ' ya está en el equipo'}</h2><p id="tm-inv-desc">Para que entre, cargá esto en su Grok Bot:</p></header>
            <section className="stack-sm">
              <p className="small"><b>1. La dirección de Growthfy</b> → si ese Grok Bot todavía no tiene Growthfy conectado, pedile que agregue el servidor (si ya lo tiene, salteá este paso):</p>
              <div className="row as-token"><code className="grow ag-code">{url}</code>
                <button type="button" className="btn" data-variant="outline" data-size="sm" onClick={() => void copyText(url, 'Dirección copiada', toast)}><Icon name="copy" />Copiar</button></div>
              <div className="row"><button type="button" className="btn" data-variant="ghost" data-size="sm" onClick={() => void copyText(grokBotPrompt(url), 'Pedido copiado: pegáselo a Grok Bot', toast)}><Icon name="copy" />Copiar el pedido para Grok Bot</button></div>
              <p className="small"><b>2. Su token</b> → cuando Grok Bot abra su bóveda segura, pegalo ahí (si ya estaba conectado, reemplazá el que tenga). Nunca en el chat. <strong>Se muestra una sola vez.</strong></p>
              <div className="row as-token"><code className="grow ag-code">{done.token}</code>
                <button type="button" className="btn" data-variant="outline" data-size="sm" onClick={() => void copyText(done.token, 'Token copiado', toast)}><Icon name="copy" />Copiar</button></div>
              <p className="small"><b>3. Sus instrucciones</b> → en la rutina de ese Grok Bot (reemplazá las que tenga).</p>
              <pre className="ag-instr">{done.instructions}</pre>
              <div className="row"><button type="button" className="btn" data-variant="outline" data-size="sm" onClick={() => void copyText(done.instructions, 'Instrucciones copiadas', toast)}><Icon name="copy" />Copiar instrucciones</button></div>
              <p className="muted xs">Listo: asignale una tarea (o usá «Dársela a mi Grok») y hablale con @ en los comentarios.</p>
            </section>
            <footer><button type="button" className="btn" onClick={onClose}>Listo, ya lo cargué</button></footer>
          </div>
        )}
        {done?.kind === 'human' && (
          <div className="sm:max-w-md">
            <button type="button" aria-label="Cerrar" onClick={onClose}><Icon name="x" /></button>
            <header><h2 id="tm-inv-title">Invitación enviada</h2><p id="tm-inv-desc"><strong>{done.name}</strong> ya figura en el equipo.</p></header>
            <section className="stack-md">
              <div className="alert" role="note"><Icon name="mail" /><section><p>Le mandamos un correo a <strong>{done.email}</strong> para que <strong>elija su contraseña</strong>. Hasta que lo haga figura como «Invitación pendiente». Si no le llega, que revise el spam.</p></section></div>
            </section>
            <footer><button type="button" className="btn" data-variant="outline" onClick={onAgain}>Invitar a otra persona</button><button type="button" className="btn" onClick={onClose}>Listo</button></footer>
          </div>
        )}
      </Dialog>
      <ConfirmDialog id="tm-inv-discard" open={ask} title="¿Descartar los cambios?" confirm="Descartar cambios" cancel="Seguir editando" destructive
        onConfirm={() => { setAsk(false); onClose(); }} onCancel={() => setAsk(false)}>
        Hay cambios sin guardar. Si salís ahora, se pierden.
      </ConfirmDialog>
    </>
  );
}
