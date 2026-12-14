import { usePermissions } from '../api/get-permissions.js';

export function PermissionList() {
  const { data: groups } = usePermissions();
  return (
    <div className="stack">
      {groups.map(g => (
        <section key={g.module} className="card">
          <header><h2>{g.label}</h2></header>
          <section>
            <ul className="stack-xs">
              {g.items.map(p => (
                <li key={p.code} className="row wrap gap-xs"><span>{p.label}</span><code className="muted small">{p.code}</code></li>
              ))}
            </ul>
          </section>
        </section>
      ))}
    </div>
  );
}
