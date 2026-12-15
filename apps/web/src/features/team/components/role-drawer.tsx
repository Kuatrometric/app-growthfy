// Un rol: nombre, «Empezar desde» (de fábrica o copiando otro) y sus permisos por grupo, con los incluidos por otro y los comodines.
// Sin equipo:manage se ve de solo lectura. Eliminar solo si nadie lo tiene; la base lo vuelve a validar.
import { useEffect, useRef, useState } from 'react';
import { isSubmitShortcut, useShortcuts } from '@growthfy/react';
import { effective } from '@growthfy/core/rbac.js';
import {
  impliedOn, impliedShort, membersOf, peek, permLabel, reviewText, roleDraft, roleErrors, roleKey, roleSources, sourcePerms, toggleGroup, togglePerm, viaWildcard, wildcards,
} from '@growthfy/client/team/model.js';
import { Dialog } from '../../../components/dialog.tsx';
import { ConfirmDialog } from '../../../components/confirm-dialog.tsx';
import { Icon } from '../../../components/icon.tsx';
import { isMac } from '../../../lib/env.ts';
import { useFormat } from '../../../lib/format.ts';
import { toast } from '../../../lib/toast.ts';
import { explain, useDeleteRole, useSaveRole } from '../api/team-actions.ts';
import type { PermGroup, Role, RoleDraft, RoleErrors, TeamData } from '../types.ts';
import { stateOf, type TeamView } from './shared.ts';

interface Props { role: Role | null; copy: boolean; data: TeamData; view: TeamView; onClose: () => void; onDuplicate: (r: Role) => void }

export function RoleDrawer({ role, copy, data, view, onClose, onDuplicate }: Props) {
  const { fmt } = useFormat();
  const [initial] = useState<RoleDraft>(() => roleDraft(role, copy) as RoleDraft);
  const [rl, setRl] = useState<RoleDraft>(initial);
  const [tried, setTried] = useState(false);
  const [error, setError] = useState('');
  const [ask, setAsk] = useState<'discard' | 'delete' | null>(null);
  const save = useSaveRole(view.tid), remove = useDeleteRole(view.tid);
  const nameRef = useRef<HTMLInputElement>(null);
  const readOnly = !view.canManage, busy = save.isPending || remove.isPending;

  useEffect(() => { if (!readOnly && (!role || copy)) { nameRef.current?.focus(); nameRef.current?.select(); } }, []);

  const errs = roleErrors(rl, { state: stateOf(data), meId: view.meId }) as RoleErrors;
  const errList = Object.values(errs);
  const dirty = roleKey(rl) !== roleKey(initial);
  const hint = rl.id && !dirty ? 'Sin cambios' : !errList.length ? (dirty ? 'Hay cambios sin guardar' : '') : tried ? reviewText(errList.length) : (errs.general || errList[0]);
  const show = (k: keyof RoleErrors) => tried && !!errs[k];
  const eff = effective({ role: rl.perms }) as string[];
  const holders = rl.id ? (membersOf(data.members, rl.id) as unknown[]).length : 0;
  const count = (g: PermGroup) => g.items.filter(i => eff.includes(i.code)).length;
  const setPerms = (perms: string[]) => setRl(x => ({ ...x, perms }));
  const requestClose = () => { if (busy) return; if (!readOnly && dirty) setAsk('discard'); else onClose(); };
  const focusFirst = () => document.querySelector<HTMLElement>('#tm-rl-form [aria-invalid="true"], #tm-rl-form input:not(:disabled)')?.focus();

  const submit = () => {
    if (readOnly || busy || (rl.id && !dirty)) return;
    if (errList.length) { setTried(true); requestAnimationFrame(focusFirst); return; }
    setError('');
    const name = rl.name.trim(), existing = !!rl.id;
    save.mutate({ id: rl.id, name, perms: rl.perms }, {
      onSuccess: () => { toast('success', existing ? 'Rol actualizado' : 'Rol creado', name + (existing ? ' · vale al instante para quienes lo tienen.' : '')); onClose(); },
      onError: e => { const m = explain(e); setError(m); toast('error', 'No se pudo guardar el rol', m); },
    });
  };
  const askDelete = () => {
    if (holders) { toast('error', 'No se puede eliminar el rol', `Lo tienen ${fmt.plural(holders, 'persona', 'personas')}: reasignalas antes.`); return; }
    setAsk('delete');
  };
  const confirmDelete = () => {
    if (!rl.id) return;
    const name = initial.name;
    remove.mutate(rl.id, {
      onSuccess: () => { setAsk(null); toast('success', 'Rol eliminado', name); onClose(); },
      onError: e => { setAsk(null); toast('error', 'No se pudo eliminar el rol', explain(e)); },
    });
  };
  useShortcuts(e => { if (isSubmitShortcut(e) && !ask) { e.preventDefault(); submit(); } }, !readOnly);

  const original = role && !copy ? role : null;
  const summary = !readOnly && (hint || error);

  return (
    <>
      <Dialog open onRequestClose={requestClose} className="drawer" side="right" labelledBy="tm-rl-title">
        <article>
          <header>
            <div className="row xs muted"><Icon name="key" className="i sm" /><span id="tm-rl-title">{rl.id ? 'Rol' : 'Nuevo rol'}</span>
              {readOnly && <span className="badge" data-variant="outline"><Icon name="lock" className="i sm" />Solo lectura</span>}
              <span className="grow" />
              <button type="button" className="btn" data-variant="ghost" data-size="icon-sm" aria-label="Cerrar" onClick={requestClose}><Icon name="x" /></button></div>
          </header>
          <section className="drawer-body">
            <form id="tm-rl-form" className="stack-lg" onSubmit={e => { e.preventDefault(); submit(); }} noValidate>
              <div className="stack-sm">
                <div className="field" data-invalid={show('name') || undefined}>
                  <input ref={nameRef} className="task-title-input" maxLength={60} value={rl.name} readOnly={readOnly} placeholder="Nombre del rol" aria-label="Nombre del rol"
                    onChange={e => setRl(x => ({ ...x, name: e.target.value }))} aria-invalid={show('name') || undefined} aria-describedby="tm-rl-name-err" />
                  {show('name') && <p className="field-error" id="tm-rl-name-err" role="alert">{errs.name}</p>}</div>
                {rl.id && <span className="muted xs">{fmt.plural(holders, 'persona tiene', 'personas tienen') + ' este rol' + (holders ? ': ' + peek(data.members, rl.id) : '')}</span>}
                {rl.preset && <span className="muted xs">Rol de fábrica: lo podés ajustar a tu agencia.</span>}
              </div>
              {!readOnly && !rl.id && (
                <div className="field"><label className="label" htmlFor="tm-rl-from">Empezar desde</label>
                  <select className="select" id="tm-rl-from" value={rl.from} onChange={e => { const from = e.target.value; setRl(x => ({ ...x, from, perms: from ? sourcePerms(data.roles, from) as string[] : x.perms })); }}>
                    <option value="">Lo que ya marqué</option>
                    {(roleSources(data.roles) as { key: string; label: string }[]).map(s => <option key={s.key} value={s.key}>{s.label}</option>)}</select></div>
              )}
              <div className="stack-lg" data-invalid={show('perms') || undefined}>
                {show('perms') && <p className="field-error" role="alert">{errs.perms}</p>}
                {view.groups.map(g => (
                  <fieldset key={g.module} className="stack-xs fieldset-reset" disabled={readOnly || busy}>
                    <legend className="row small w-full"><strong className="grow">{g.label}</strong><span className="muted xs tnum">{count(g) + '/' + g.items.length}</span>
                      {!readOnly && <button type="button" className="btn" data-variant="ghost" data-size="xs" onClick={() => setPerms(toggleGroup(rl.perms, g) as string[])}>{count(g) === g.items.length ? 'Ninguno' : 'Todos'}</button>}</legend>
                    {g.items.map(it => (
                      <label key={it.code} className="row small check tm-check">
                        <input className="input" type="checkbox" checked={eff.includes(it.code)} disabled={!!impliedOn(it.code, rl.perms)} onChange={() => setPerms(togglePerm(rl.perms, it.code) as string[])} />
                        <span className="grow"><span>{it.label}</span> {viaWildcard(it.code, rl.perms) && <span className="muted xs">{impliedOn(it.code, rl.perms) ? '(incluido en «' + impliedShort(it.code) + '»)' : '(por comodín)'}</span>}</span>
                      </label>
                    ))}
                  </fieldset>
                ))}
                {(wildcards(rl.perms) as string[]).length > 0 && (
                  <div className="stack-xs">
                    <span className="small"><strong>Comodines</strong> <span className="muted xs">— incluyen también los permisos que se agreguen en el futuro</span></span>
                    {(wildcards(rl.perms) as string[]).map(p => (
                      <div key={p} className="row small"><span className="badge" data-variant="outline">{permLabel(p)}</span><span className="grow" />
                        {!readOnly && <button type="button" className="btn" data-variant="ghost" data-size="xs" onClick={() => setPerms(rl.perms.filter(x => x !== p))}>Quitar</button>}</div>
                    ))}
                  </div>
                )}
              </div>
            </form>
          </section>
          <footer>
            {original && !readOnly && (
              <button type="button" className="btn" data-variant="ghost" data-size="sm" disabled={busy || holders > 0} title={holders ? 'Tiene personas asignadas: reasignalas antes' : undefined} onClick={askDelete}><Icon name="trash" />Eliminar</button>
            )}
            {original && !readOnly && <button type="button" className="btn" data-variant="ghost" data-size="sm" disabled={busy} onClick={() => onDuplicate(original)}><Icon name="copy" />Duplicar</button>}
            <span className="grow" />
            {summary && (
              <span className={tried || error ? 'form-summary' : 'form-summary muted'} role={tried || error ? 'alert' : undefined}>
                <span>{error || hint}</span>
                {(tried || error) && errList.length > 0 && <button type="button" onClick={focusFirst}>Ver</button>}</span>
            )}
            <button type="button" className="btn" data-variant="outline" onClick={requestClose}>{readOnly ? 'Cerrar' : 'Cancelar'}</button>
            {!readOnly && (
              <button type="submit" form="tm-rl-form" className="btn" disabled={busy || (!!rl.id && !dirty)}>
                <span>{save.isPending ? 'Guardando…' : rl.id ? 'Guardar cambios' : 'Crear rol'}</span><kbd className="kbd ml-xs hide-sm">{isMac ? '⌘↵' : 'Ctrl↵'}</kbd></button>
            )}
          </footer>
        </article>
      </Dialog>
      <ConfirmDialog id="tm-rl-discard" open={ask === 'discard'} title="¿Descartar los cambios?" confirm="Descartar cambios" cancel="Seguir editando" destructive
        onConfirm={() => { setAsk(null); onClose(); }} onCancel={() => setAsk(null)}>
        Hay cambios sin guardar. Si salís ahora, se pierden.
      </ConfirmDialog>
      <ConfirmDialog id="tm-rl-delete" open={ask === 'delete'} title={'¿Eliminar el rol «' + initial.name + '»?'} confirm="Eliminar rol" busy={remove.isPending} busyText="Eliminando…" destructive
        onConfirm={confirmDelete} onCancel={() => setAsk(null)}>
        Nadie lo tiene asignado. Esta acción no se puede deshacer.
      </ConfirmDialog>
    </>
  );
}
