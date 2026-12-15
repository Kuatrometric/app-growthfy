// Demo: «ver como» otra persona. Cambia la persona de la base en memoria, la deja en la URL (?demo=m3, así un recargo o un salto a Alpine
// entran como la misma) y vuelve a leer todo: la sesión trae los permisos de esa persona. Igual que switchPersona en apps/app/js/shell.js.
import type { QueryClient } from '@tanstack/react-query';
import { DEMO_PERSONAS, setDemoPersona } from '@growthfy/client/demo/db.js';
import { toast } from '../../../lib/toast.ts';
import { sessionKey } from './get-session.ts';

export const personas = DEMO_PERSONAS as { id: string; name: string; label: string }[];

export async function switchPersona(queryClient: QueryClient, id: string): Promise<void> {
  const p = personas.find(x => x.id === id);
  if (!p) return;
  setDemoPersona(id);
  const url = new URL(location.href);
  url.searchParams.set('demo', id);
  history.replaceState(history.state, '', url.pathname + url.search + url.hash);
  queryClient.removeQueries({ predicate: q => q.queryKey[0] !== sessionKey[0] });   // los datos eran de la otra persona
  await queryClient.invalidateQueries({ queryKey: sessionKey });
  toast('info', 'Ahora ves la demo como ' + p.name, 'Los permisos cambian según el rol.');
}
