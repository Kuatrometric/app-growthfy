// Conexiones en React: la misma ruta que en la app de Alpine (#/conexiones). Google y Meta vuelven acá con el resultado en la búsqueda
// (?google=ok&id=…, ?google=cancelada, ?via=meta): la pantalla lo atiende una vez y la ruta lo saca de la dirección, así recargar no lo repite.
import { createRoute, useNavigate } from '@tanstack/react-router';
import { ConnectionsPage, type GoogleBack } from '../../features/connections/index.ts';
import { rootRoute } from './root.tsx';

interface Search { google?: string; id?: string; via?: string }

function Connections() {
  const search = connectionsRoute.useSearch();
  const navigate = useNavigate();
  // Las mismas reglas que googleReturn (packages/client/src/connections/model.js): un valor desconocido cuenta como error y el id solo va con ok.
  const back: GoogleBack | null = search.google == null ? null : {
    result: search.google === 'ok' || search.google === 'cancelada' ? search.google : 'error',
    id: search.google === 'ok' ? search.id ?? null : null,
    ...(search.via === 'meta' ? { via: 'meta' as const } : {}),
  };
  return <ConnectionsPage googleBack={back} onGoogleHandled={() => void navigate({ to: '/conexiones', search: {}, replace: true })} />;
}

const str = (v: unknown) => (typeof v === 'string' ? v : v == null ? undefined : String(v));

export const connectionsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/conexiones',
  validateSearch: (s: Record<string, unknown>): Search => {
    const out: Search = {}, google = str(s.google), id = str(s.id), via = str(s.via);
    if (google) out.google = google;
    if (id) out.id = id;
    if (via) out.via = via;
    return out;
  },
  component: Connections,
});
