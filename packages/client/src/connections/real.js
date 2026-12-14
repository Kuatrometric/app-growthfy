// connections: implementación real (Supabase: tablas, RPC y Edge Functions). Misma interfaz que ./demo.js (lo vigila tests/client-contract.test.mjs).
import { check, db, functionError, tid } from '../../../ui/src/core.js';
import { isOauth } from './model.js';

// ---------------------------------------------------------------- acceso a datos
/** Llamada a la Edge Function connections; los errores vuelven con el texto de la función. */
async function fnCall(action, body) {
  const { data, error } = await db.functions.invoke('connections', { body: { action, ...body } });
  if (error) {
    const f = await functionError(error, 'connections');
    const e = new Error(f.message || error.message); e.code = f.status === 403 ? '42501' : '23514'; throw e;
  }
  return data;
}

export const realApi = {
  async load() {
    const t = tid();
    const [connections, accounts] = await Promise.all([
      db.from('connection').select('*').eq('tenant_id', t).order('created_at'),
      db.from('connection_account').select('*').eq('tenant_id', t).order('created_at'),
    ]).then(r => r.map(check));
    // Los clientes solo hacen falta para asignar: sin permiso para verlos, la pantalla igual abre.
    let clients = [];
    try { clients = check(await db.from('client').select('id, name, is_internal, archived_at').eq('tenant_id', t).order('name')); } catch (_) { /* sin clientes */ }
    return { connections, accounts, clients };
  },
  async createConnection(x) { return check(await db.from('connection').insert({ provider: x.provider, name: x.name.trim(), endpoint_url: x.endpoint_url.trim() }).select().single()); },
  /** De una conexión con inicio de sesión solo se puede cambiar el nombre. */
  async updateConnection(id, x) {
    const patch = isOauth(x) ? { name: x.name.trim() } : { name: x.name.trim(), endpoint_url: x.endpoint_url.trim() };
    return check(await db.from('connection').update(patch).eq('tenant_id', tid()).eq('id', id).select().single());
  },
  async setAssistant(id, x) {
    return check(await db.from('connection').update({ assistant_enabled: !!x.assistant_enabled, assistant_write: !!x.assistant_enabled && !!x.assistant_write }).eq('tenant_id', tid()).eq('id', id).select().single());
  },
  async removeConnection(id) { check(await db.from('connection').delete().eq('tenant_id', tid()).eq('id', id).select('id').single()); },
  async setSecret(id, token) { return (await fnCall('set_secret', { connection_id: id, token })).connection; },
  async test(id) { return fnCall('test', { connection_id: id }); },
  /** Devuelve { url }: la dirección de Google donde la persona autoriza. Google la devuelve a esta misma página (`#/conexiones?google=…`). */
  async oauthStart(provider) { return fnCall('oauth_start', { provider, return_to: location.origin + location.pathname }); },
  async sync(id) { return fnCall('sync', { connection_id: id }); },
  async addAccount(x) {
    return check(await db.from('connection_account').insert({ connection_id: x.connection_id, external_id: x.external_id.trim(), name: x.name?.trim() || null, client_id: x.client_id || null }).select().single());
  },
  async setAccountClient(id, client_id) { return check(await db.from('connection_account').update({ client_id: client_id || null }).eq('tenant_id', tid()).eq('id', id).select().single()); },
  async removeAccount(id) { check(await db.from('connection_account').delete().eq('tenant_id', tid()).eq('id', id).select('id').single()); },
};
