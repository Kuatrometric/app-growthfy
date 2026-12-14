// Lo que packages/client necesita del entorno, inyectado por la app que lo usa: las de Alpine (app, portal y admin) lo configuran en
// packages/ui/src/core.js y la de React en apps/web. Este paquete nunca lee window, location ni Alpine (tests/architecture.test.mjs).
// db, demo, cfg, origin y supabase son bindings vivos: quien los importa ve el valor que dejó configureClient.
import { check, functionError } from '../../core/src/errors.js';
import { pick, pickCols } from '../../core/src/objects.js';
import { LABELS } from '../../core/src/labels.js';
import { dayNum, addDays } from '../../core/src/agency.js';

/** Cliente de Supabase de la sesión, o null (demo o sin configurar). */
export let db = null;
/** true en la demo (?demo): cada dominio usa su demo.js sobre la base en memoria. */
export let demo = false;
/** Configuración pública (APP_CONFIG: moneda, zona horaria, URL de Supabase…). */
export let cfg = {};
/** Origen de la app (https://…), para los links de vuelta de OAuth y de las invitaciones. */
export let origin = '';
/** Dirección de la página de la app que está abierta (origen + ruta, sin # ni ?), adonde vuelve un OAuth. */
export let appUrl = '';
/** La librería supabase-js (createClient), para los clientes aparte como el del portal. */
export let supabase = null;

const noSession = () => { throw new Error('packages/client no tiene sesión: falta configureClient({ session })'); };
let session = noSession;
let onChange = () => {};

/**
 * Configura el paquete. Cada clave es opcional: solo cambia lo que se pasa.
 * `session()` devuelve la sesión con la forma del store `app` (tenant, me, today, has, hasAny, memberTable, hoursOn, settings).
 * `onChange({ table, source, ...extra })` se llama después de escribir, para que la app refresque lo que muestra.
 */
export function configureClient(options = {}) {
  if ('db' in options) db = options.db ?? null;
  if ('demo' in options) demo = !!options.demo;
  if ('cfg' in options) cfg = options.cfg || {};
  if ('origin' in options) origin = options.origin || '';
  if ('appUrl' in options) appUrl = options.appUrl || '';
  if ('supabase' in options) supabase = options.supabase ?? null;
  if ('session' in options) session = options.session || noSession;
  if ('onChange' in options) onChange = options.onChange || (() => {});
}

/** La sesión: `app().has('clientes:view')`, `app().today`, `app().me.id`. */
export const app = () => session();
/** Id de la agencia con sesión (todas las consultas filtran por tenant_id). */
export const tid = () => app().tenant.id;
/** Avisa que cambiaron filas de `table`. `source` = quien escribió, para que no se refresque a sí mismo. */
export const emitChange = (table, source, extra = {}) => onChange({ table, source, ...extra });

// Lo puro que usan los dominios, desde un solo lugar.
export { check, functionError, pick, pickCols, LABELS, dayNum, addDays };
