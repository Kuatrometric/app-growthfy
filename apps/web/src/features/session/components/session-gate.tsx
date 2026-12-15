// Muestra el login hasta que hay sesión; con sesión, la deja en el contexto (useCurrentSession), pasa sus permisos a <Can> y usePermission y pinta la app.
import type { ReactNode } from 'react';
import { PermissionsProvider } from '@growthfy/react';
import { cfg, demo, hasBackend } from '../../../lib/env.ts';
import { SessionContext } from '../../../lib/session-context.ts';
import { useSession } from '../api/get-session.ts';
import { LoginForm } from './login-form.tsx';

function AuthScreen({ title, text, children }: { title: string; text: string; children?: ReactNode }) {
  return (
    <div className="auth dark">
      <div className="auth-box">
        <div className="auth-head">
          <div>
            <h1>{title}</h1>
            <p className="muted small">{text}</p>
          </div>
        </div>
        {children && <div className="auth-panel">{children}</div>}
      </div>
    </div>
  );
}

const noAgency = (error: unknown) => (error as { code?: string } | null)?.code === 'NO_AGENCY';

export function SessionGate({ children }: { children: ReactNode }) {
  const appName = cfg.APP_NAME || 'Growthfy';
  const session = useSession();

  if (!demo && !hasBackend) {
    return (
      <AuthScreen title={'Explorar ' + appName} text="No hay base de datos conectada. Probá la demo con datos de ejemplo, sin cuenta.">
        <a className="btn w-full" href="?demo">Explorar la demo</a>
      </AuthScreen>
    );
  }
  if (session.isPending) return <AuthScreen title={appName} text="Cargando…" />;
  if (session.isError) {
    return (
      <AuthScreen title={'Ingresar a ' + appName}
        text={noAgency(session.error) ? 'Tu usuario no tiene una agencia. Creala o pedí una invitación desde la app principal.' : 'No se pudo entrar. Revisá la conexión y volvé a intentar.'}>
        <button className="btn w-full" type="button" onClick={() => void session.refetch()}>Reintentar</button>
      </AuthScreen>
    );
  }
  if (!session.data) {
    return (
      <AuthScreen title={'Ingresar a ' + appName} text="Usá el email y la contraseña de tu agencia.">
        <LoginForm appName={appName} />
      </AuthScreen>
    );
  }
  return (
    <SessionContext.Provider value={session.data}>
      <PermissionsProvider has={session.data.has}>{children}</PermissionsProvider>
    </SessionContext.Provider>
  );
}
