// Ficha de una persona: puesto, rol, activa, capacidad semanal, costo y tarifa por hora (con la calculadora desde el sueldo) y excepciones
// de permisos sobre su rol. Sin equipo:manage se ve como documento, de solo lectura.
import { useState } from 'react';
import { isSubmitShortcut, useShortcuts } from '@growthfy/react';
import { CURRENCIES } from '@growthfy/core/format.js';
import { centsToInput, parseDuration } from '@growthfy/core/agency.js';
import {
  costFromSalary, draftEffective, draftKey, draftPerms, memberDraft, memberErrors, memberPatch, memberRoles, monthlyHours, permLabel, rateMargin, reviewText, roleEffective, roleName,
} from '@growthfy/client/team/model.js';
import { Dialog } from '../../../components/dialog.tsx';
import { ConfirmDialog } from '../../../components/confirm-dialog.tsx';
import { Icon } from '../../../components/icon.tsx';
import { isMac } from '../../../lib/env.ts';
import { useFormat } from '../../../lib/format.ts';
import { toast } from '../../../lib/toast.ts';
import { explain, useResendInvite, useUpdateMember } from '../api/team-actions.ts';
import type { Member, MemberDraft, MemberErrors, MemberPatch, PermState, TeamData } from '../types.ts';
import { stateOf, type TeamView } from './shared.ts';
import { Avatar } from './avatar.tsx';

interface Props { id: string; data: TeamData; view: TeamView; onClose: () => void }

export function MemberDrawer({ id, data, view, onClose }: Props) {
  const member = data.members.find(m => m.id === id);
  return member ? <MemberCard member={member} data={data} view={view} onClose={onClose} /> : null;
}

function MemberCard({ member, data, view, onClose }: Omit<Props, 'id'> & { member: Member }) {
  const { fmt } = useFormat();
  const [initial] = useState<MemberDraft>(() => memberDraft(member, view.currency) as MemberDraft);
  const [ed, setEd] = useState<MemberDraft>(initial);
  const [tried, setTried] = useState(false);
  const [error, setError] = useState('');
  const [calc, setCalc] = useState({ salary: '', charges: '30' });
  const [ask, setAsk] = useState(false);
  const update = useUpdateMember(view.tid), resend = useResendInvite();
  const busy = update.isPending;

  const opts = { showCapacity: view.showCapacity, canSeeCosts: view.canSeeCosts };
  const errs = memberErrors(member, ed, { state: stateOf(data), meId: view.meId, ...opts }) as MemberErrors;
  const errList = Object.values(errs);
  const dirty = draftKey(ed) !== draftKey(initial);
  const hint = !dirty ? 'Sin cambios' : !errList.length ? 'Hay cambios sin guardar' : tried ? reviewText(errList.length) : (errs.general || errList[0]);
  const show = (k: keyof MemberErrors) => tried && !!errs[k];
  const eff = draftEffective(ed, data.roles) as string[];
  const rolePerms = roleEffective(data.roles.find(r => r.id === ed.role_id)) as string[];
  const d = draftPerms(ed) as { grants: string[]; denies: string[] };
  const ovCount = d.grants.length + d.denies.length;
  const pending = data.pendingIds.includes(member.id);
  const ownerLock = !!member.is_owner;
  const util = view.hoursOn && member.active !== false && (view.canSeeUtil || member.id === view.meId) ? data.util[member.id] ?? null : null;
  const mh = monthlyHours(ed.hours) as number;
  const calcCost = costFromSalary(calc.salary, calc.charges, ed.hours) as number | null;
  const margin = rateMargin(ed.cost, ed.bill) as number | null;
  const set = <K extends keyof MemberDraft>(k: K, v: MemberDraft[K]) => setEd(x => ({ ...x, [k]: v }));
  const setPerm = (code: string, v: PermState) => setEd(x => ({ ...x, state: { ...x.state, [code]: v } }));
  const requestClose = () => { if (busy) return; if (view.canManage && dirty) setAsk(true); else onClose(); };
  const focusFirst = () => document.querySelector<HTMLElement>('#tm-ed-form [aria-invalid="true"]')?.focus();

  const save = () => {
    if (!view.canManage || !dirty || busy) return;
    if (errList.length) { setTried(true); requestAnimationFrame(focusFirst); return; }
    const patch = memberPatch(member, ed, opts) as MemberPatch;
    if (!Object.keys(patch).length) { onClose(); return; }
    setError('');
    const name = ed.name.trim();
    update.mutate({ id: member.id, patch }, {
      onSuccess: () => { toast('success', 'Cambios guardados', name); onClose(); },
      onError: e => { const m = explain(e); setError(m); toast('error', 'No se pudo guardar', m); },
    });
  };
  const resendInvite = () => {
    if (resend.isPending) return;
    resend.mutate(member.id, {
      onSuccess: () => toast('success', 'Invitación reenviada', `Le mandamos un link nuevo a ${member.email}. El anterior ya no sirve.`),
      onError: e => toast('error', 'No se pudo reenviar la invitación', explain(e)),
    });
  };
  useShortcuts(e => { if (isSubmitShortcut(e) && !ask) { e.preventDefault(); save(); } }, view.canManage);

  const activeHelp = ownerLock ? '— quien creó la agencia no se puede desactivar' : ed.id === view.meId ? '— no podés desactivarte a vos'
    : view.showCapacity ? '— una persona inactiva no entra a la agencia ni cuenta en la capacidad' : '— una persona inactiva no entra a la agencia';

  return (
    <>
      <Dialog open onRequestClose={requestClose} className="drawer" side="right" labelledBy="tm-ed-title">
        <article>
          <header>
            <div className="row xs muted"><Icon name="user" className="i sm" /><span id="tm-ed-title">Persona del equipo</span>
              {!view.canManage && <span className="badge" data-variant="outline"><Icon name="lock" className="i sm" />Solo lectura</span>}
              <span className="grow" />
              <button type="button" className="btn" data-variant="ghost" data-size="icon-sm" aria-label="Cerrar" onClick={requestClose}><Icon name="x" /></button></div>
          </header>
          <section className="drawer-body">
            <form id="tm-ed-form" className="stack-lg" onSubmit={e => { e.preventDefault(); save(); }} noValidate>
              <div className="row">
                <Avatar id={ed.id} name={ed.name} />
                <div className="grow stack-2xs">
                  {view.canManage ? (
                    <div className="field" data-invalid={show('name') || undefined}>
                      <input className="task-title-input" id="tm-ed-name" maxLength={100} value={ed.name} aria-label="Nombre" onChange={e => set('name', e.target.value)}
                        aria-invalid={show('name') || undefined} aria-describedby="tm-ed-name-err" />
                      {show('name') && <p className="field-error" id="tm-ed-name-err" role="alert">{errs.name}</p>}</div>
                  ) : <h2 className="t-title">{ed.name}</h2>}
                  <span className="muted xs row gap-sm wrap"><span>{ed.email}</span>
                    {pending && <span className="badge warn" data-variant="outline">Invitación pendiente</span>}
                    {view.canManage && pending && member.active !== false && (
                      <button type="button" className="btn" data-variant="outline" data-size="sm" disabled={resend.isPending} onClick={resendInvite}><Icon name="send" className="i sm" /><span>{resend.isPending ? 'Reenviando…' : 'Reenviar invitación'}</span></button>
                    )}
                    {ownerLock && <span className="badge" data-variant="secondary">Creó la agencia</span>}</span>
                </div>
              </div>

              {util && (
                <div className="drawer-stats tm-stats">
                  <div><b>{fmt.hoursText(util.logged, 0)}</b><span>cargadas (30 días)</span></div>
                  <div><b>{fmt.pctText(util.utilization_pct, 0)}</b><span>utilización</span></div>
                  <div><b>{fmt.pctText(util.billable_pct, 0)}</b><span>facturable</span></div>
                </div>
              )}

              {!view.canManage ? (
                // Solo lectura: vista de documento
                <div className="stack">
                  <dl className="kv">
                    <div><dt>Puesto</dt><dd>{ed.title || 'Sin puesto'}</dd></div>
                    <div><dt>Rol</dt><dd>{roleName(data.roles, ed.role_id)}</dd></div>
                    <div><dt>Estado</dt><dd>{ed.active ? 'Activa' : 'Inactiva'}</dd></div>
                    {view.showCapacity && <div><dt>Capacidad semanal</dt><dd>{fmt.hoursText(parseDuration(ed.hours) || 0, 1) + ' por semana'}</dd></div>}
                    {view.canSeeCosts && <div><dt>Costo por hora</dt><dd className="money">{member.cost_rate_cents != null ? fmt.fmtCents(member.cost_rate_cents, ed.cur) : '—'}</dd></div>}
                    {view.canSeeCosts && <div><dt>Tarifa por hora</dt><dd className="money">{member.bill_rate_cents ? fmt.fmtCents(member.bill_rate_cents, ed.cur) : '—'}</dd></div>}
                    <div><dt>Permisos</dt><dd><span>{view.shown(eff) + ' de ' + view.total}</span>{ovCount > 0 && <span className="muted">{' · ' + fmt.plural(ovCount, 'excepción', 'excepciones') + ' sobre su rol'}</span>}</dd></div>
                  </dl>
                  {view.hoursOn && !view.canSeeCosts && <p className="muted xs row gap-sm"><Icon name="lock" className="i sm" /> Los costos y tarifas por hora los ven solo quienes administran el equipo o las finanzas.</p>}
                </div>
              ) : (
                <>
                  <fieldset className="stack fieldset-reset" disabled={busy}>
                    <legend className="section-title">Puesto y rol</legend>
                    <div className="grid2">
                      <div className="field"><label className="label" htmlFor="tm-ed-job">Puesto</label><input className="input" id="tm-ed-job" maxLength={80} value={ed.title} placeholder="Diseñadora" onChange={e => set('title', e.target.value)} /></div>
                      <div className="field"><label className="label" htmlFor="tm-ed-role">Rol</label>
                        <select className="select" id="tm-ed-role" value={ed.role_id} onChange={e => set('role_id', e.target.value)}>
                          {(memberRoles(data.roles, member) as typeof data.roles).map(r => <option key={r.id} value={r.id}>{r.name}</option>)}</select>
                        {ownerLock && <span className="muted xs">Quien creó la agencia conserva un rol con todos los permisos.</span>}</div>
                    </div>
                    <label className="row small check"><input className="input" type="checkbox" role="switch" checked={ed.active} disabled={ownerLock || ed.id === view.meId} onChange={e => set('active', e.target.checked)} />
                      <span><strong>{ed.active ? 'Activa' : 'Inactiva'}</strong> <span className="muted xs">{activeHelp}</span></span></label>
                  </fieldset>

                  {view.showCapacity && (
                    <fieldset className="stack fieldset-reset" disabled={busy}>
                      <legend className="section-title">Capacidad{view.canSeeCosts && <span> y tarifas</span>}</legend>
                      <div className="field" data-invalid={show('hours') || undefined}><label className="label" htmlFor="tm-ed-hours">Horas por semana</label>
                        <div className="row"><input className="input tm-num" id="tm-ed-hours" inputMode="decimal" value={ed.hours} placeholder="40" onChange={e => set('hours', e.target.value)}
                          aria-invalid={show('hours') || undefined} aria-describedby="tm-ed-hours-err" /><span className="muted small">h / semana · {mh + ' h por mes'}</span></div>
                        {show('hours') && <p className="field-error" id="tm-ed-hours-err" role="alert">{errs.hours}</p>}
                        <span className="muted xs">{view.hoursOn ? 'Las horas que puede dedicar a clientes y tareas internas. Con esto se calcula la utilización.' : 'Las horas que puede dedicar a clientes y tareas internas. Con esto se planifica en Capacidad.'}</span></div>
                      {view.canSeeCosts && (
                        <div className="stack">
                          <div className="grid2">
                            <div className="field" data-invalid={show('cost') || undefined}><label className="label" htmlFor="tm-ed-cost">Costo por hora</label>
                              <div className="input-unit wide"><input className="input" id="tm-ed-cost" inputMode="decimal" value={ed.cost} placeholder="0" onChange={e => set('cost', e.target.value)}
                                aria-invalid={show('cost') || undefined} aria-describedby="tm-ed-cost-err" /><span className="unit">{ed.cur}</span></div>
                              {show('cost') && <p className="field-error" id="tm-ed-cost-err" role="alert">{errs.cost}</p>}</div>
                            <div className="field" data-invalid={show('bill') || undefined}><label className="label" htmlFor="tm-ed-bill">Tarifa por hora</label>
                              <div className="input-unit wide"><input className="input" id="tm-ed-bill" inputMode="decimal" value={ed.bill} placeholder="0" onChange={e => set('bill', e.target.value)}
                                aria-invalid={show('bill') || undefined} aria-describedby="tm-ed-bill-err" /><span className="unit">{ed.cur}</span></div>
                              {show('bill') && <p className="field-error" id="tm-ed-bill-err" role="alert">{errs.bill}</p>}</div>
                          </div>
                          <div className="field tm-cur"><label className="label" htmlFor="tm-ed-cur">Moneda de las tarifas</label>
                            <select className="select" id="tm-ed-cur" value={ed.cur} onChange={e => set('cur', e.target.value)}>{(CURRENCIES as string[]).map(c => <option key={c} value={c}>{c}</option>)}</select></div>
                          <div className="alert" role="note"><Icon name="coins" /><section>
                            <p><strong>Costo por hora</strong> = (sueldo o honorarios + cargas sociales) ÷ horas trabajadas en el mes. Es lo que le cuesta a la agencia cada hora de esta persona y con él se calculan los <strong>márgenes</strong> de clientes y proyectos. Las horas ya cargadas guardan el costo del momento: un cambio vale para las próximas.</p>
                            <p className="mt-xs"><strong>Tarifa por hora</strong>: lo que se le cobra al cliente en proyectos por hora y como valor de referencia.</p></section></div>
                          <details className="tm-calc">
                            <summary className="small">Calcular el costo desde el sueldo</summary>
                            <div className="grid2 mt-sm">
                              <div className="field"><label className="label" htmlFor="tm-calc-s">Sueldo u honorarios mensuales</label><input className="input tnum" id="tm-calc-s" inputMode="decimal" value={calc.salary} placeholder="1.500.000" onChange={e => setCalc(c => ({ ...c, salary: e.target.value }))} /></div>
                              <div className="field"><label className="label" htmlFor="tm-calc-c">Cargas sociales y extras (%)</label><input className="input tnum" id="tm-calc-c" inputMode="decimal" value={calc.charges} onChange={e => setCalc(c => ({ ...c, charges: e.target.value }))} /></div>
                            </div>
                            <div className="row mt-sm small"><span className="grow muted">{calcCost ? '= ' + fmt.fmtCents(calcCost, ed.cur) + ' por hora (' + mh + ' h por mes)' : 'Completá el sueldo y las horas por semana.'}</span>
                              <button type="button" className="btn" data-variant="outline" data-size="sm" disabled={!calcCost} onClick={() => calcCost && set('cost', centsToInput(calcCost) as string)}>Usar este costo</button></div>
                          </details>
                          {margin != null && <p className="small"><span className="muted">Margen por hora facturada a tarifa: </span><b className={margin < 0 ? 'neg' : 'pos'}>{margin + ' %'}</b></p>}
                        </div>
                      )}
                    </fieldset>
                  )}

                  <fieldset className="stack-sm fieldset-reset" disabled={busy}>
                    <legend className="section-title row w-full"><span className="grow">Permisos</span>
                      <button type="button" className="btn" data-variant="ghost" data-size="xs" aria-expanded={ed.showPerms} onClick={() => set('showPerms', !ed.showPerms)}>{ed.showPerms ? 'Ocultar detalle' : 'Ver y ajustar'}</button></legend>
                    <p className="muted small">Tiene <b>{view.shown(eff)}</b> permisos: los de su rol <strong>{roleName(data.roles, ed.role_id)}</strong>{ovCount > 0 && ' con ' + fmt.plural(ovCount, 'excepción', 'excepciones')}. Podés <strong>agregarle</strong> o <strong>quitarle</strong> uno solo a esta persona; si se quita, no lo tiene aunque el rol lo dé.</p>
                    {ed.showPerms && (
                      <div className="stack">
                        {view.groups.map(g => (
                          <div key={g.module} className="stack-xs">
                            <div className="row small"><strong className="grow">{g.label}</strong><span className="muted xs tnum">{g.items.filter(i => eff.includes(i.code)).length + '/' + g.items.length}</span></div>
                            {g.items.map(it => (
                              <div key={it.code} className={'row small gap-sm tm-perm' + (ed.state[it.code] ? ' ' + ed.state[it.code] : '')}>
                                {eff.includes(it.code) ? <Icon name="check" className="i sm st-done" aria-label="Lo tiene" /> : <span className="muted tm-dot" aria-label="No lo tiene">—</span>}
                                <span className="grow"><span>{it.label}</span> {rolePerms.includes(it.code) && <span className="muted xs">(del rol)</span>}</span>
                                <select className="select sm" value={ed.state[it.code] || ''} aria-label={'Excepción para ' + it.label} onChange={e => setPerm(it.code, e.target.value as PermState)}>
                                  <option value="">Según el rol</option><option value="grant">Agregar</option><option value="deny">Quitar</option></select>
                              </div>
                            ))}
                          </div>
                        ))}
                        {ed.extra.length > 0 && (
                          <div className="stack-xs">
                            <span className="small"><strong>Comodines</strong></span>
                            {ed.extra.map((x, i) => (
                              <div key={x.p + x.effect} className="row small"><span className="badge" data-variant="outline">{(x.effect === 'deny' ? 'Quitar ' : 'Agregar ') + permLabel(x.p)}</span><span className="grow" />
                                <button type="button" className="btn" data-variant="ghost" data-size="xs" onClick={() => set('extra', ed.extra.filter((_, j) => j !== i))}>Quitar</button></div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </fieldset>
                </>
              )}
            </form>
          </section>
          <footer>
            {view.canManage && (
              <span className={tried || error ? 'form-summary' : 'form-summary muted'} role={tried || error ? 'alert' : undefined}>
                <span>{error || hint}</span>
                {(tried || error) && errList.length > 0 && <button type="button" onClick={focusFirst}>Ver</button>}</span>
            )}
            <button type="button" className="btn" data-variant="outline" onClick={requestClose}>{view.canManage ? 'Cancelar' : 'Cerrar'}</button>
            {view.canManage && (
              <button type="submit" form="tm-ed-form" className="btn" disabled={busy || !dirty}><span>{busy ? 'Guardando…' : 'Guardar'}</span><kbd className="kbd ml-xs hide-sm">{isMac ? '⌘↵' : 'Ctrl↵'}</kbd></button>
            )}
          </footer>
        </article>
      </Dialog>
      <ConfirmDialog id="tm-ed-discard" open={ask} title="¿Descartar los cambios?" confirm="Descartar cambios" cancel="Seguir editando" destructive
        onConfirm={() => { setAsk(false); onClose(); }} onCancel={() => setAsk(false)}>
        Hay cambios sin guardar. Si salís ahora, se pierden.
      </ConfirmDialog>
    </>
  );
}
