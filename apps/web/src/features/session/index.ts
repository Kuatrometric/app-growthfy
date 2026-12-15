// Lo que la feature ofrece al resto de la app. Desde afuera se importa de acá, nunca de sus carpetas internas.
export { sessionKey, sessionQueryOptions, useSession, getSession } from './api/get-session.ts';
export { useSignIn, useSignOut, signInMessage, type Credentials } from './api/sign-in.ts';
export { SessionGate } from './components/session-gate.tsx';
export { LoginForm } from './components/login-form.tsx';
export { ReportDialog } from './components/report-dialog.tsx';
export { switchPersona, personas } from './api/persona.ts';
