// telemetry: visitas (track_visit, apps/app/js/track.js) y registro de errores (log_client_event, apps/app/js/devlog.js).
// Devuelve la respuesta cruda de Supabase ({ data, error }): quien llama nunca deja que un envío rompa la app.
import { db } from '../../../ui/src/core.js';

export const realApi = {
  visit: args => db.rpc('track_visit', args),
  log: args => db.rpc('log_client_event', args),
};
