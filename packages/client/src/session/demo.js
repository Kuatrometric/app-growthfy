// session: la sesión del shell en la demo (?demo): la persona elegida en la base en memoria. Devuelve y falla igual que ./real.js.
import { demoContext, demoSettings, delay, fail } from '../demo/db.js';

export const demoApi = {
  async context() { return { ...demoContext(), settings: demoSettings() }; },
  async isDeveloper() { return false; },
  // La persona de la demo ya tiene agencia: la base responde lo mismo (create_agency).
  async createAgency() { await delay(); fail('Tu cuenta ya es parte de una agencia.', '23505'); },
  async submitReport() { await delay(400); },
};
