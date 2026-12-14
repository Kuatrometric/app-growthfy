// Quién está adentro y el botón para salir. En la demo no hay cuenta: se avisa y se ofrece volver a la app real.
import { demo } from '../../../lib/env.ts';
import { useSession } from '../api/get-session.ts';
import { useSignOut } from '../api/sign-in.ts';

export function UserMenu() {
  const session = useSession().data;
  const signOut = useSignOut();
  if (!session) return null;
  return (
    <div className="row gap-xs">
      <span className="muted small">{session.me.name} · {session.tenant.name}{demo && ' (demo)'}</span>
      {!demo && (
        <button className="btn" type="button" data-variant="ghost" data-size="sm" disabled={signOut.isPending} onClick={() => signOut.mutate()}>
          {signOut.isPending ? 'Saliendo…' : 'Salir'}
        </button>
      )}
    </div>
  );
}
