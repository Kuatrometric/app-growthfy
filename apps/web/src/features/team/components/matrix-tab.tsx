// Matriz de permisos: todos los roles juntos, una celda por permiso. Se edita directo y se guarda junto con la barra de abajo.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { effective } from '@growthfy/core/rbac.js';
import { impliedOn, matrixChanged, matrixOf, matrixProblem, matrixToggle, membersOf, roleEffective, viaText, viaWildcard } from '@growthfy/client/team/model.js';
import { Icon } from '../../../components/icon.tsx';
import { useFormat } from '../../../lib/format.ts';
import { toast } from '../../../lib/toast.ts';
import { explain, useSaveMatrix } from '../api/team-actions.ts';
import type { Role, TeamData } from '../types.ts';
import { stateOf, type TeamView } from './shared.ts';

type Mx = Record<string, string[]>;

export function MatrixTab({ data, view }: { data: TeamData; view: TeamView }) {
  const { fmt } = useFormat();
  const [mx, setMx] = useState<Mx>(() => matrixOf(data.roles) as Mx);
  const [error, setError] = useState('');
  const [scroll, setScroll] = useState({ left: false, right: false });
  const wrap = useRef<HTMLDivElement>(null);
  const save = useSaveMatrix(view.tid);

  // Al cambiar los permisos guardados (alguien guardó), la matriz arranca de lo nuevo. Una relectura con lo mismo no borra lo que se está editando.
  const saved = JSON.stringify(matrixOf(data.roles));
  useEffect(() => { setMx(JSON.parse(saved) as Mx); }, [saved]);

  const check = () => { const el = wrap.current; if (el) setScroll({ left: el.scrollLeft > 1, right: el.scrollLeft + el.clientWidth < el.scrollWidth - 1 }); };
  useLayoutEffect(() => { check(); const on = () => check(); window.addEventListener('resize', on); return () => window.removeEventListener('resize', on); }, []);

  const changed = matrixChanged(data.roles, mx) as Role[];
  const problem = matrixProblem(stateOf(data), mx, view.meId) as string;
  const busy = save.isPending;
  const has = (r: Role, code: string) => (effective({ role: mx[r.id] || [] }) as string[]).includes(code);
  const toggle = (r: Role, code: string) => {
    if (!view.canManage || busy || impliedOn(code, mx[r.id] || [])) return;
    setMx(m => matrixToggle(m, r, code) as Mx); setError('');
  };
  const submit = () => {
    if (!view.canManage || !changed.length || busy) return;
    if (problem) { setError(problem); return; }
    const list = changed.map(r => ({ id: r.id, perms: mx[r.id] || [] }));
    save.mutate(list, {
      onSuccess: () => toast('success', list.length === 1 ? 'Rol actualizado' : 'Roles actualizados', changed.map(r => r.name).join(', ')),
      onError: e => setError(explain(e)),
    });
  };

  return (
    <div className="stack">
      <p className="muted small">{view.canManage && <span>Tocá una celda para dar o quitar un permiso a un rol. Los cambios se guardan juntos con la barra de abajo. </span>}
        <span className="tm-legend"><span className="tm-cell on" aria-hidden="true"><Icon name="check" className="i sm" /></span>lo tiene el rol ·
          <span className="tm-cell on via" aria-hidden="true"><Icon name="check" className="i sm" /><sup>*</sup></span>lo tiene por un permiso general (comodín): incluye también los que se agreguen en el futuro</span></p>
      <div className={'scroll-hint' + (scroll.right ? ' more-right' : '') + (scroll.left ? ' more-left' : '')}>
        <div className="list-wrap" ref={wrap} onScroll={check}>
          <table className="tbl static matrix tm-matrix" aria-label="Permisos de cada rol">
            <thead><tr><th>Permiso</th>{data.roles.map(r => (
              <th key={r.id} className="ctr nowrap"><span>{r.name}</span><div className="muted xs">{fmt.plural((membersOf(data.members, r.id) as unknown[]).length, 'persona', 'personas')}</div></th>
            ))}</tr></thead>
            {view.groups.map(g => (
              <tbody key={g.module}>
                <tr className="group-row"><td colSpan={data.roles.length + 1}><strong>{g.label}</strong></td></tr>
                {g.items.map(it => (
                  <tr key={it.code}><td><span>{it.label}</span></td>
                    {data.roles.map(r => {
                      const on = has(r, it.code), via = viaWildcard(it.code, mx[r.id] || []) as boolean, chg = on !== (roleEffective(r) as string[]).includes(it.code);
                      return (
                        <td key={r.id} className="ctr">
                          <button type="button" className={'tm-cell' + (on ? ' on' : '') + (via ? ' via' : '') + (chg ? ' chg' : '')} disabled={!view.canManage || impliedOn(it.code, mx[r.id] || [])}
                            aria-pressed={on} aria-label={it.label + ' — ' + r.name} title={viaText(mx[r.id] || [], it.code) || undefined} onClick={() => toggle(r, it.code)}>
                            {on ? <><Icon name="check" className="i sm" />{via && <sup className="tm-star" aria-label="por comodín">*</sup>}</> : <span aria-label="No lo tiene">—</span>}
                          </button></td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            ))}
          </table>
        </div>
      </div>
      {error && <div className="alert" data-variant="destructive" role="alert"><Icon name="alert" /><section><p>{error}</p></section></div>}
      {view.canManage && changed.length > 0 && (
        <div className="savebar is-visible">
          <span className="small"><b>{changed.length}</b> {changed.length === 1 ? 'rol con cambios: ' : 'roles con cambios: '}{changed.map(r => r.name).join(', ')}</span>
          <span className="grow" />
          <button type="button" className="btn" data-variant="outline" data-size="sm" disabled={busy} onClick={() => { setMx(matrixOf(data.roles) as Mx); setError(''); }}>Descartar</button>
          <button type="button" className="btn" data-size="sm" disabled={busy || !!problem} title={problem || undefined} onClick={submit}>{busy ? 'Guardando…' : 'Guardar permisos'}</button>
        </div>
      )}
      {problem && !error && <p className="small danger">{problem}</p>}
    </div>
  );
}
