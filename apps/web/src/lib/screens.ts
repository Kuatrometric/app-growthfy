// Dónde vive cada pantalla: las que tienen la bandera `web` en packages/core/src/screens.js están en esta app (React);
// las demás, en la app de Alpine (/#/<path>). Lo usan el menú (app/layout/nav.ts) y cualquier feature que lleve a otra pantalla.
import { SCREENS } from '@growthfy/core/screens.js';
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
