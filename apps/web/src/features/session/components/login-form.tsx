// Ingreso con email y contraseña, con las clases del login de la app de Alpine (packages/ui/src/shell.css).
import { useState, type FormEvent } from 'react';
import { signInMessage, useSignIn } from '../api/sign-in.ts';

export function LoginForm({ appName }: { appName: string }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const signIn = useSignIn();

  const submit = (e: FormEvent) => {
    e.preventDefault();
    signIn.mutate({ email, password });
  };

  return (
    <form className="auth-form" onSubmit={submit} aria-label={'Ingresar a ' + appName}>
      <div className="field">
        <label className="label" htmlFor="email">Email</label>
        <input className="input" id="email" type="email" autoComplete="username" placeholder="nombre@agencia.com" required value={email} onChange={e => setEmail(e.target.value)} />
      </div>
      <div className="field">
        <label className="label" htmlFor="password">Contraseña</label>
        <input className="input" id="password" type="password" autoComplete="current-password" required value={password} onChange={e => setPassword(e.target.value)} />
      </div>
      {signIn.isError && <div className="alert" data-variant="destructive" role="alert"><section><p>{signInMessage(signIn.error)}</p></section></div>}
      <div className="auth-form-actions">
        <button className="btn w-full" type="submit" disabled={signIn.isPending}>{signIn.isPending ? 'Ingresando…' : 'Continuar'}</button>
      </div>
    </form>
  );
}
