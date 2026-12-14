// connections: implementación de la demo (?demo) sobre la base en memoria. Devuelve y falla igual que ./real.js.
import * as ADS from '../../../connectors/src/google-ads.js';
import * as C from '../../../connectors/src/connections.js';
import { DUP_ACCOUNT, DUP_NAME, MANAGE, MAX_CONN, NO_PERM, assistantPatch, isOauth, noAccount, norm, providerText } from './model.js';
import * as G from '../../../connectors/src/search-console.js';
import * as GA from '../../../connectors/src/ga4.js';
import * as META from '../../../connectors/src/meta-ads.js';
import { delay, demoHas, demoMeId, demoSettings, demoToday, deny, fail, nowIso, table } from '../demo/db.js';

const requirePerm = (perms, msg) => { if (!perms.some(demoHas)) deny(msg); };

const MAX_ACC = `Llegaste al máximo de ${C.MAX_ACCOUNTS} cuentas en esta conexión.`;

const NO_TOKEN = 'Falta cargar el token de esta conexión.';

const GONE = 'La conexión no existe.';

const NOT_YET = 'Ese servicio todavía no se puede conectar.';

const SEP_PLAIN = ' · ';   // el de los nombres que arma la base («Search Console · cuenta»)

const NO_SYNC = 'Esta conexión no trae datos a Growthfy.';

/** Clics e impresiones de ejemplo de un sitio en un mes: deterministas (salen del sitio y del mes) y con clics ≤ impresiones. */
export function demoTotals(siteId, period) {
  let h = 2166136261;
  for (const ch of siteId + '|' + period) h = Math.imul(h ^ ch.codePointAt(0), 16777619) >>> 0;
  const impressions = 4000 + (h % 36000), clicks = Math.min(impressions, Math.round(impressions * (0.02 + ((h >>> 8) % 40) / 1000)));
  return { clicks, impressions };
}

/**
 * Sesiones, eventos clave e ingresos de ejemplo de una propiedad de GA4 en un mes, con la forma de totalsFromReport: deterministas (salen de
 * la propiedad y del mes), con eventos clave ≤ sesiones e ingresos en la moneda que se le pasa.
 */
export function demoGa4Totals(propertyId, period, currency = 'ARS') {
  let h = 2166136261;
  for (const ch of propertyId + '|' + period) h = Math.imul(h ^ ch.codePointAt(0), 16777619) >>> 0;
  const sessions = 2500 + (h % 21500), conversions = Math.min(sessions, Math.round(sessions * (0.008 + ((h >>> 8) % 30) / 1000)));
  const ticket = currency === 'ARS' ? 14000 + ((h >>> 16) % 26000) : 35 + ((h >>> 16) % 85);
  return { sessions, conversions, revenue_cents: conversions * ticket * 100, currency };
}

/**
 * Inversión, impresiones, clics, conversiones y valor de ejemplo de una cuenta de Google Ads en un mes, con la forma de totalsFromRows:
 * deterministas (salen de la cuenta y del mes), con clics ≤ impresiones y conversiones ≤ clics, en la moneda que se le pasa.
 */
export function demoAdsTotals(accountId, period, currency = 'ARS') {
  let h = 2166136261;
  for (const ch of accountId + '|' + period) h = Math.imul(h ^ ch.codePointAt(0), 16777619) >>> 0;
  const impressions = 30000 + (h % 170000), clicks = Math.round(impressions * (0.015 + ((h >>> 8) % 35) / 1000)), conversions = Math.round(clicks * (0.02 + ((h >>> 14) % 40) / 1000));
  const cpc = currency === 'ARS' ? 90 + ((h >>> 18) % 160) : 0.4 + ((h >>> 18) % 16) / 10, ticket = currency === 'ARS' ? 22000 + ((h >>> 22) % 30000) : 45 + ((h >>> 22) % 90);
  return { spend_cents: Math.round(clicks * cpc * 100), impressions, clicks, conversions, revenue_cents: conversions * ticket * 100, currency };
}

/**
 * Inversión, impresiones, clics en el enlace, leads, compras y valor de ejemplo de una cuenta publicitaria de Meta en un mes, con la forma de
 * totalsFromInsights: deterministas (salen de la cuenta y del mes), con clics ≤ impresiones, en la moneda que se le pasa.
 */
export function demoMetaTotals(accountId, period, currency = 'ARS') {
  let h = 2166136261;
  for (const ch of accountId + '|' + period) h = Math.imul(h ^ ch.codePointAt(0), 16777619) >>> 0;
  const impressions = 60000 + (h % 340000), clicks = Math.round(impressions * (0.006 + ((h >>> 8) % 20) / 1000)), leads = Math.round(clicks * (0.01 + ((h >>> 13) % 30) / 1000)), conversions = Math.round(clicks * (0.005 + ((h >>> 17) % 20) / 1000));
  const cpm = currency === 'ARS' ? 1800 + ((h >>> 20) % 2600) : 3 + ((h >>> 20) % 9), ticket = currency === 'ARS' ? 20000 + ((h >>> 24) % 28000) : 40 + ((h >>> 24) % 80);
  return { spend_cents: Math.round((impressions / 1000) * cpm * 100), impressions, clicks, leads, conversions, revenue_cents: conversions * ticket * 100, currency };
}

/** Slug libre para una conexión nueva, como private.connection_slug: el del nombre y, si está tomado, «_2», «_3»… sin pasar de SLUG_MAX. */
export function freeSlug(name, taken = []) {
  const base = C.slugFrom(name), used = new Set(taken);
  let s = base;
  for (let n = 2; used.has(s); n++) s = base.slice(0, C.SLUG_MAX - ('_' + n).length).replace(/_+$/, '') + '_' + n;
  return s;
}

/** ¿Ya hay otra conexión con ese nombre? (sin distinguir mayúsculas ni espacios de los bordes, como el índice de la base). */
export const nameTaken = (list, name, exceptId = null) => list.some(c => c.id !== exceptId && norm(c.name) === norm(name));

/** Herramientas de ejemplo para la primera prueba de una conexión de la demo. */
const DEMO_TOOLS = [
  { name: 'list_accounts', description: 'Cuentas a las que tiene acceso el token.', input_schema: { type: 'object' }, read_only: true },
  { name: 'get_report', description: 'Métricas de una cuenta en un rango de fechas.', read_only: true,
    input_schema: { type: 'object', properties: { account_id: { type: 'string' }, since: { type: 'string' }, until: { type: 'string' } }, required: ['account_id'] } },
];

/** Cuenta y sitios de ejemplo de la demo al «iniciar sesión» en Google. */
export const DEMO_GOOGLE = { account: 'marketing@impulso.digital', sites: ['sc-domain:nomadehostels.com', 'https://www.estudiocontablerios.com.ar/', 'sc-domain:modaurbana.com.ar'], extra: 'sc-domain:sitio-de-ejemplo.com.ar' };

/** Propiedades de GA4 de ejemplo de esa misma cuenta (`extra`: la que aparece al actualizar una conexión que se quedó sin ninguna). */
export const DEMO_GA4 = { properties: [{ external_id: 'properties/287654310', name: 'Estudio Contable Ríos · Web' }, { external_id: 'properties/331902874', name: 'Moda Urbana · Tienda' },
  { external_id: 'properties/356710492', name: 'Nómade Hostels · Reservas' }], extra: { external_id: 'properties/400000001', name: 'Propiedad de ejemplo' } };

/** Cuentas de Google Ads de ejemplo de esa misma cuenta: una directa y dos a través de una cuenta administradora. */
export const DEMO_ADS = { accounts: [{ external_id: '4471029385', name: 'Moda Urbana · 447-102-9385' }, { external_id: '5820934716@9001234567', name: 'Nómade Hostels · 582-093-4716' },
  { external_id: '6139847205@9001234567', name: 'Sonrisa Dental · 613-984-7205' }], extra: { external_id: '7000000001', name: 'Cuenta de ejemplo · 700-000-0001' } };

/** Persona y cuentas publicitarias de ejemplo de la demo al «iniciar sesión» en Meta. */
export const DEMO_META = { account: 'Impulso Digital', accounts: [{ external_id: 'act_1203948571', name: 'Moda Urbana · 1203948571' }, { external_id: 'act_2948175630', name: 'Nómade Hostels · 2948175630' },
  { external_id: 'act_3371920485', name: 'Sonrisa Dental · 3371920485' }], extra: { external_id: 'act_4000000001', name: 'Cuenta de ejemplo · 4000000001' } };

const demoObservations = new Map();

const demoSite = s => ({ external_id: s, name: G.siteLabel(s) });

/**
 * Cómo simula la demo cada servicio de Google: sus cuentas de ejemplo, el canal y las columnas de kpi_snapshot que escribe, los totales de
 * una cuenta en un mes y cómo se suman por cliente (la misma función que usa el servidor). `source` de sus filas = el id del proveedor.
 */
const DEMO_OAUTH = {
  search_console: { accounts: () => DEMO_GOOGLE.sites.map(demoSite), extra: () => demoSite(DEMO_GOOGLE.extra), channel: 'seo', merge: G.SC_DRIVER.merge,
    totals: (id, period) => demoTotals(id, period), fields: r => ({ clicks: r.clicks, impressions: r.impressions }) },
  // Como put_kpis: sin moneda no hay ingresos, y la fila queda en la moneda de la agencia.
  ga4: { accounts: () => DEMO_GA4.properties, extra: () => DEMO_GA4.extra, channel: 'web', merge: GA.GA4_DRIVER.merge,
    totals: (id, period, currency) => demoGa4Totals(id, period, currency),
    fields: (r, currency) => ({ sessions: r.sessions, conversions: r.conversions, revenue_cents: r.currency ? r.revenue_cents : null, currency: r.currency || currency }) },
  meta_ads: { accounts: () => DEMO_META.accounts, extra: () => DEMO_META.extra, channel: 'meta', merge: META.META_DRIVER.merge, label: DEMO_META.account, days: 60,
    totals: (id, period, currency) => demoMetaTotals(id, period, currency),
    fields: (r, currency) => ({ spend_cents: r.spend_cents, impressions: r.impressions, clicks: r.clicks, leads: r.leads, conversions: r.conversions, revenue_cents: r.revenue_cents, currency: r.currency || currency }) },
  google_ads: { accounts: () => DEMO_ADS.accounts, extra: () => DEMO_ADS.extra, channel: 'google', merge: ADS.ADS_DRIVER.merge,
    totals: (id, period, currency) => demoAdsTotals(id, period, currency),
    fields: (r, currency) => ({ spend_cents: r.spend_cents, impressions: r.impressions, clicks: r.clicks, conversions: r.conversions, revenue_cents: r.revenue_cents, currency: r.currency || currency }) },
};

/** Suma a la conexión las cuentas que todavía no tiene (como put_accounts: no toca las que ya están ni su cliente). Devuelve cuántas quedan. */
function demoPutAccounts(connectionId, accounts) {
  const t = table('connection_account'), have = new Set(t.rows().filter(a => a.connection_id === connectionId).map(a => a.external_id));
  for (const a of accounts) if (!have.has(a.external_id)) t.insert({ connection_id: connectionId, external_id: a.external_id, name: a.name, client_id: null });
  return t.rows().filter(a => a.connection_id === connectionId).length;
}

const CLEARED = { secret_set_at: null, secret_hint: null, last_check_at: null, last_check_ok: null, last_check_message: null, tools: [] };

export const demoApi = {
  async load() {
    await delay(); requirePerm(MANAGE, NO_PERM);
    return { connections: table('connection').list(), accounts: table('connection_account').list(),
      clients: table('client').list().map(c => ({ id: c.id, name: c.name, is_internal: c.is_internal, archived_at: c.archived_at })) };
  },
  async createConnection(x) {
    await delay(); requirePerm(MANAGE, NO_PERM);
    const err = Object.values(C.connectionErrors(x))[0]; if (err) fail(err);
    const t = table('connection');
    if (t.rows().length >= C.MAX_CONNECTIONS) fail(MAX_CONN);
    if (nameTaken(t.rows(), x.name)) fail(DUP_NAME, '23505');
    // Como en la base: el slug sale del nombre al crear, es único en la agencia y no cambia más.
    return t.insert({ provider: x.provider, name: x.name.trim(), slug: freeSlug(x.name, t.rows().map(c => c.slug)), assistant_enabled: false, assistant_write: false,
      endpoint_url: x.endpoint_url.trim(), created_by: demoMeId(), ...CLEARED, updated_at: nowIso() });
  },
  async updateConnection(id, x) {
    await delay(); requirePerm(MANAGE, NO_PERM);
    const t = table('connection'), cur = t.get(id); if (!cur) fail(GONE, 'P0002');
    const next = { id, provider: cur.provider, name: x.name, endpoint_url: x.endpoint_url };
    const err = Object.values(C.connectionErrors(next))[0]; if (err) fail(err);
    if (nameTaken(t.rows(), x.name, id)) fail(DUP_NAME, '23505');
    if (isOauth(cur)) return t.update(id, { name: x.name.trim(), updated_at: nowIso() });   // con inicio de sesión solo cambia el nombre
    const url = x.endpoint_url.trim();
    // Como en la base: si cambia la dirección, el token guardado y la última prueba dejan de valer.
    return t.update(id, { name: x.name.trim(), endpoint_url: url, ...(url !== cur.endpoint_url ? CLEARED : {}), updated_at: nowIso() });
  },
  /** Solo los dos interruptores del asistente; «modificar» no queda encendido con la conexión apagada. */
  async setAssistant(id, x) {
    await delay(120); requirePerm(MANAGE, NO_PERM);
    const t = table('connection'), cur = t.get(id); if (!cur) fail(GONE, 'P0002');
    return t.update(id, { ...assistantPatch(cur, x), updated_at: nowIso() });
  },
  async removeConnection(id) {
    await delay(); requirePerm(MANAGE, NO_PERM);
    table('connection').remove(id);
    const acc = table('connection_account'); for (const a of acc.list(a => a.connection_id === id)) acc.remove(a.id);
  },
  /** Como la función: guarda que hay un token y cómo termina. El token en sí no se guarda en ningún lado. */
  async setSecret(id, token) {
    await delay(); requirePerm(MANAGE, NO_PERM);
    const err = C.tokenError(token); if (err) fail(err);
    if (!table('connection').get(id)) fail(GONE, 'P0002');
    return table('connection').update(id, { secret_set_at: nowIso(), secret_hint: C.tokenHint(token), last_check_at: null, last_check_ok: null, last_check_message: null });
  },
  async test(id) {
    await delay(600); requirePerm(MANAGE, NO_PERM);
    const cur = table('connection').get(id); if (!cur) fail(GONE, 'P0002');
    const d = DEMO_OAUTH[cur.provider];
    if (d) {   // «Actualizar sitios» / «Actualizar propiedades», como refreshSites: sin cuenta no es un error, es `ok: false`
      if (!cur.secret_set_at) return { ok: false, message: noAccount(cur.provider), sites: 0 };
      const had = table('connection_account').rows().some(a => a.connection_id === id);
      const sites = demoPutAccounts(id, had ? [] : [d.extra()]), message = providerText(cur.provider).checkMessage(sites);
      return { ok: true, message, sites, connection: table('connection').update(id, { last_check_at: nowIso(), last_check_ok: true, last_check_message: message }) };
    }
    if (!cur.secret_set_at) fail(NO_TOKEN);
    const tools = cur.tools?.length ? cur.tools : DEMO_TOOLS, message = C.checkMessage(cur.name, tools);
    return { ok: true, message, connection: table('connection').update(id, { last_check_at: nowIso(), last_check_ok: true, last_check_message: message, tools }) };
  },
  /**
   * Simula el inicio de sesión en Google sin salir de la app: crea la conexión de esa cuenta para ese servicio (o la reutiliza, como
   * oauth_finish) con sus sitios o propiedades sin asignar y devuelve { demo: true, connection } para que el módulo la abra como si hubiera vuelto de Google.
   */
  async oauthStart(provider) {
    await delay(600); requirePerm(MANAGE, NO_PERM);
    const d = DEMO_OAUTH[provider], txt = providerText(provider); if (!d || !C.providerOf(provider)?.available) fail(NOT_YET);
    const t = table('connection'), label = d.label || DEMO_GOOGLE.account;
    const access = { secret_set_at: nowIso(), secret_hint: null, updated_at: nowIso(), secret_expires_at: d.days ? new Date(Date.now() + d.days * 86400000).toISOString() : null };
    let c = t.rows().find(r => r.provider === provider && r.account_label === label);
    if (c) c = t.update(c.id, access);
    else {
      if (t.rows().length >= C.MAX_CONNECTIONS) fail(MAX_CONN);
      let name = txt.prefix + SEP_PLAIN + label;
      for (let n = 2; nameTaken(t.rows(), name); n++) name = txt.prefix + SEP_PLAIN + label + ' (' + n + ')';
      c = t.insert({ provider, name, slug: freeSlug(name, t.rows().map(r => r.slug)), assistant_enabled: false, assistant_write: false, endpoint_url: null, created_by: demoMeId(),
        account_label: label, ...CLEARED, ...access, last_sync_at: null, last_sync_ok: null, last_sync_message: null });
    }
    const message = txt.checkMessage(demoPutAccounts(c.id, d.accounts()));
    return { demo: true, connection: t.update(c.id, { last_check_at: nowIso(), last_check_ok: true, last_check_message: message }) };
  },
  /**
   * Como syncConnection con el driver del servicio: mismas reglas y mensajes. Guarda datos de ejemplo (12 meses + el actual) en los KPIs de cada
   * cliente asignado: clics e impresiones en el canal SEO (Search Console) o sesiones, eventos clave e ingresos en el canal Sitio web (GA4).
   * Un mes de ese canal que no vino de ese servicio está cargado a mano y no se toca.
   */
  async sync(id) {
    await delay(700); requirePerm(MANAGE, NO_PERM);
    const t = table('connection'), cur = t.get(id); if (!cur) fail(GONE, 'P0002');
    const d = DEMO_OAUTH[cur.provider], txt = providerText(cur.provider); if (!d) fail(NO_SYNC);
    const done = (ok, message, extra = {}) => ({ ok, message, written: 0, skipped: 0, ...extra, connection: t.update(id, { last_sync_at: nowIso(), last_sync_ok: ok, last_sync_message: message }) });
    if (!cur.secret_set_at) return done(false, noAccount(cur.provider));
    const live = new Set(table('client').rows().filter(c => !c.archived_at).map(c => c.id));
    const targets = table('connection_account').rows().filter(a => a.connection_id === id && a.client_id && live.has(a.client_id));
    if (!targets.length) return done(false, txt.noAssigned);
    const ranges = G.monthsToSync(demoToday(), G.SYNC_MONTHS_MANUAL), currency = demoSettings()?.currency || 'ARS';
    // El histórico de la demo vive hasta recargar. Cada cuenta aporta una vez,
    // aunque se acceda a ella a través de dos credenciales o administradoras.
    const connections = new Set(t.rows().filter(c => c.provider === cur.provider).map(c => c.id));
    const clients = new Set(targets.map(a => a.client_id)), assigned = new Map();
    const accountKey = a => cur.provider === 'google_ads' ? a.external_id.split('@')[0] : a.external_id;
    for (const a of table('connection_account').rows()) {
      if (!connections.has(a.connection_id) || !live.has(a.client_id)) continue;
      const key = accountKey(a), other = assigned.get(key);
      if (other && other !== a.client_id && (clients.has(other) || clients.has(a.client_id))) return done(false, G.ASSIGNMENT_CONFLICT);
      assigned.set(key, a.client_id);
    }
    if (!demoObservations.has(cur.provider)) demoObservations.set(cur.provider, new Map());
    const observations = demoObservations.get(cur.provider), changed = new Set(clients);
    for (const a of targets) {
      const key = accountKey(a), old = observations.get(key);
      if (old) changed.add(old.client_id);
      observations.set(key, { client_id: a.client_id, rows: ranges.map(({ period }) => ({
        client_id: a.client_id, period, ...d.totals(key, period, currency),
      })) });
    }
    const incomplete = new Set();
    for (const [key, client] of assigned) if (clients.has(client) && observations.get(key)?.client_id !== client) incomplete.add(client);
    const kpi = table('kpi_snapshot'); let written = 0, skipped = 0;
    const rows = [...observations.values()].filter(o => changed.has(o.client_id) && !incomplete.has(o.client_id)).flatMap(o => o.rows);
    const totals = d.merge(rows);
    for (const c of changed) if (!clients.has(c) && !totals.some(r => r.client_id === c)) {
      for (const k of kpi.list(r => r.client_id === c && r.channel === d.channel && r.source === cur.provider && ranges.some(m => m.period === r.period))) kpi.remove(k.id);
    }
    for (const r of totals) {
      const old = kpi.rows().find(k => k.client_id === r.client_id && k.period === r.period && k.channel === d.channel);
      if (old && old.source !== cur.provider) { if (clients.has(r.client_id)) skipped++; continue; }
      if (old) kpi.update(old.id, { ...d.fields(r, currency), synced_at: nowIso() });
      else kpi.insert({ client_id: r.client_id, period: r.period, channel: d.channel, spend_cents: null, currency, impressions: null, clicks: null, leads: null, conversions: null,
        revenue_cents: null, sessions: null, notes: null, ...d.fields(r, currency), source: cur.provider, synced_at: nowIso() });
      if (clients.has(r.client_id)) written++;
    }
    const parts = [`${txt.count(targets.length)} · ${written === 1 ? '1 mes guardado' : written + ' meses guardados'}`];
    if (skipped) parts.push(`${skipped === 1 ? '1 mes cargado a mano no se tocó' : skipped + ' meses cargados a mano no se tocaron'}`);
    if (incomplete.size) parts.push(G.PENDING_KPIS);
    return done(true, parts.join(' · '), { written, skipped });
  },
  async addAccount(x) {
    await delay(); requirePerm(MANAGE, NO_PERM);
    const err = Object.values(C.accountErrors(x))[0]; if (err) fail(err);
    if (!table('connection').get(x.connection_id)) fail(GONE, 'P0002');
    const t = table('connection_account'), mine = t.rows().filter(a => a.connection_id === x.connection_id), ext = x.external_id.trim();
    if (mine.length >= C.MAX_ACCOUNTS) fail(MAX_ACC);
    if (mine.some(a => a.external_id === ext)) fail(DUP_ACCOUNT, '23505');
    return t.insert({ connection_id: x.connection_id, external_id: ext, name: x.name?.trim() || null, client_id: x.client_id || null });
  },
  async setAccountClient(id, client_id) { await delay(120); requirePerm(MANAGE, NO_PERM); return table('connection_account').update(id, { client_id: client_id || null }); },
  async removeAccount(id) { await delay(120); requirePerm(MANAGE, NO_PERM); table('connection_account').remove(id); },
};
