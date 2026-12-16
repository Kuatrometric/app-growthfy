// Dónde vive cada pantalla: las que tienen la bandera `web` en packages/core/src/screens.js están en esta app (React);
// las demás, en la app de Alpine (/#/<path>). Lo usan el menú (app/layout/nav.ts) y cualquier feature que lleve a otra pantalla.
import { SCREENS } from '@growthfy/core/screens.js';
import { moduleOn } from '@growthfy/client/session/model.js';
import { demo } from './env.ts';

export interface Screen { id: string; path?: string; label: string; icon: string; alwaysOn?: boolean; demoOnly?: boolean; web?: boolean }

export const screens = SCREENS as Screen[];

/** Pantallas ya hechas en React: id de la pantalla → ruta de apps/web (la misma que en Alpine, sin el #). */
export const MIGRATED: Readonly<Record<string, string>> = Object.fromEntries(screens.filter(s => s.web && s.path).map(s => [s.id, '/' + s.path]));

/** Parámetros de una dirección (?kind=clients), sin los vacíos. */
const query = (params: Record<string, string | undefined> = {}) => {
  const q = new URLSearchParams(Object.entries(params).filter((e): e is [string, string] => !!e[1])).toString();
  return q ? '?' + q : '';
};

/** Dirección de una pantalla en la app de Alpine. En la demo lleva la persona (?demo=m3), así Alpine entra como la misma. */
export const alpineHref = (path: string, persona = '') => '/' + (demo ? '?demo' + (persona ? '=' + encodeURIComponent(persona) : '') : '') + '#/' + path;

/**
 * El href de una pantalla por su id: dentro de esta app (#/gastos?…) si ya está en React, o en la app de Alpine.
 * `params` solo llega a una pantalla de React (las de Alpine se abren por su ruta).
 */
export function screenHref(id: string, persona = '', params?: Record<string, string | undefined>): string {
  const to = MIGRATED[id];
  if (to) return '#' + to + query(params);
  return alpineHref(screens.find(s => s.id === id)?.path ?? '', persona);
}

/** ¿La persona puede abrir la pantalla? La misma regla que canOpen del shell de Alpine: encendida en la agencia, la de desarrollo solo para
 *  cuentas de desarrollo y con alguno de sus permisos. */
export function canOpenScreen(session: { has: (p: string) => boolean; settings: unknown; isDev?: boolean }, id: string): boolean {
  const s = screens.find(x => x.id === id) as (Screen & { permission?: string | string[]; devOnly?: boolean }) | undefined;
  if (!s) return false;
  const on = !!s.alwaysOn || moduleOn(session.settings, s.id);
  return on && (!s.devOnly || !!session.isDev) && (!s.permission || ([] as string[]).concat(s.permission).some(p => session.has(p)));
}

/**
 * El href para hacer algo en otra pantalla: `open` abre una entidad (?open=<id>) y `act` llama a una de sus acciones permitidas
 * (?do=openLog, ACTIONS en packages/core/src/deeplink.js) con `args`. En React van como búsqueda de su ruta, junto con `params`.
 */
export function screenLink(id: string, persona = '', opts: { params?: Record<string, string | undefined>; open?: string; act?: string; args?: Record<string, string> } = {}): string {
  if (MIGRATED[id]) return screenHref(id, persona, { ...opts.params, ...(opts.open ? { open: opts.open } : opts.act ? { do: opts.act, ...(opts.args ?? {}) } : {}) });
  const path = screens.find(s => s.id === id)?.path ?? '';
  const q = opts.open ? { open: opts.open } : opts.act ? { do: opts.act, ...(opts.args ?? {}) } : {};
  return alpineHref(path + query(q), persona);
}
