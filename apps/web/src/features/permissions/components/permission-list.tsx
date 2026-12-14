import { usePermission } from '@growthfy/react';
import { usePermissions, type PermissionItem } from '../api/get-permissions.ts';

// Cada permiso dice si la persona con sesión lo tiene (usePermission lee los permisos que pasa SessionGate).
function PermissionRow({ item }: { item: PermissionItem }) {
  const granted = usePermission(item.code);
  return (
    <li className="row wrap gap-xs">
      <span>{item.label}</span>
      <code className="muted small">{item.code}</code>
      {granted && <span className="badge ok sm">Lo tenés</span>}
    </li>
  );
}

export function PermissionList() {
  const { data: groups } = usePermissions();
  return (
    <div className="stack">
      {groups.map(g => (
        <section key={g.module} className="card">
          <header><h2>{g.label}</h2></header>
          <section>
            <ul className="stack-xs">
              {g.items.map(p => <PermissionRow key={p.code} item={p} />)}
            </ul>
          </section>
        </section>
      ))}
    </div>
  );
}
