// Roles: una tarjeta por rol con cuántas personas lo tienen y cuántos permisos da. Editar, duplicar y eliminar (si nadie lo tiene).
import { useState } from 'react';
import { MANAGE, membersOf, peek, roleEffective } from '@growthfy/client/team/model.js';
import { Icon } from '../../../components/icon.tsx';
import { ConfirmDialog } from '../../../components/confirm-dialog.tsx';
import { useFormat } from '../../../lib/format.ts';
import { toast } from '../../../lib/toast.ts';
import { explain, useDeleteRole } from '../api/team-actions.ts';
import type { Role, TeamData } from '../types.ts';
import type { TeamView } from './shared.ts';

export function RolesTab({ data, view, onOpen }: { data: TeamData; view: TeamView; onOpen: (r: Role | null, copy?: boolean) => void }) {
  const { fmt } = useFormat();
  const [del, setDel] = useState<Role | null>(null);
  const remove = useDeleteRole(view.tid);
  const count = (r: Role) => (membersOf(data.members, r.id) as unknown[]).length;

  const askDelete = (r: Role) => {
    const n = count(r);
    if (n) { toast('error', 'No se puede eliminar el rol', `Lo tienen ${fmt.plural(n, 'persona', 'personas')}: reasignalas antes.`); return; }
    setDel(r);
  };
  const confirmDelete = () => {
    if (!del) return;
    const r = del;
    remove.mutate(r.id, {
      onSuccess: () => { setDel(null); toast('success', 'Rol eliminado', r.name); },
      onError: e => { setDel(null); toast('error', 'No se pudo eliminar el rol', explain(e)); },
    });
  };

  return (
    <div className="stack">
      <div className="alert" role="note"><Icon name="key" /><section><p>Un rol es un conjunto de permisos. Un cambio vale <strong>al instante</strong> para todas las personas que lo tienen. A una persona puntual le podés agregar o quitar permisos desde su ficha.</p></section></div>
      <div className="grid-cards">
        {data.roles.map(r => {
          const eff = roleEffective(r) as string[], all = (r.perms || []).includes('*'), n = count(r);
          return (
            <div key={r.id} className="proj tm-role" role="button" tabIndex={0} aria-label={'Rol ' + r.name} onClick={() => onOpen(r)} onKeyDown={e => { if (e.key === 'Enter' && e.target === e.currentTarget) onOpen(r); }}>
              <div className="row"><span className="logo-mark sm neutral"><Icon name="key" /></span>
                <h3 className="grow">{r.name}</h3>
                {r.preset && <span className="badge" data-variant="outline" title="Rol de fábrica (se puede editar)">De fábrica</span>}</div>
              <div className="proj-nums"><span><b>{n}</b> <span className="muted">{n === 1 ? 'persona' : 'personas'}</span></span>
                <span><b>{view.shown(eff)}</b> <span className="muted">{'de ' + view.total + ' permisos'}</span></span></div>
              <div className="row xs muted wrap gap-sm">
                {all && <span className="badge ok" data-variant="outline">Todos los permisos</span>}
                {!all && eff.includes(MANAGE) && <span className="badge" data-variant="outline">Administra el equipo</span>}
                {!all && eff.includes('finanzas:view') && <span className="badge" data-variant="outline">Ve finanzas</span>}
                <span className="grow" /><span>{peek(data.members, r.id)}</span></div>
              {view.canManage && (
                <div className="row gap-xs" onClick={e => e.stopPropagation()} onKeyDown={e => e.stopPropagation()}>
                  <button type="button" className="btn" data-variant="ghost" data-size="xs" onClick={() => onOpen(r)}><Icon name="pencil" className="i sm" />Editar</button>
                  <button type="button" className="btn" data-variant="ghost" data-size="xs" onClick={() => onOpen(r, true)}><Icon name="copy" className="i sm" />Duplicar</button>
                  <span className="grow" />
                  <button type="button" className="btn" data-variant="ghost" data-size="icon-xs" aria-label={'Eliminar el rol ' + r.name} title={n ? 'Tiene personas asignadas: reasignalas antes' : 'Eliminar'}
                    disabled={n > 0} onClick={() => askDelete(r)}><Icon name="trash" className="i sm" /></button>
                </div>
              )}
            </div>
          );
        })}
      </div>
      <ConfirmDialog id="tm-cf" open={!!del} title={'¿Eliminar el rol «' + (del?.name ?? '') + '»?'} confirm="Eliminar rol" busy={remove.isPending} busyText="Eliminando…" destructive
        onConfirm={confirmDelete} onCancel={() => setDel(null)}>
        Nadie lo tiene asignado. Esta acción no se puede deshacer.
      </ConfirmDialog>
    </div>
  );
}
