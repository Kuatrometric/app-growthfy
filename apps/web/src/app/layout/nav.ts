// El menú de apps/web: el catálogo de pantallas de @growthfy/core, con la misma regla que el shell de Alpine (navGroups).
// Una pantalla migrada abre su ruta de React; las demás llevan a la app de Alpine (/#/<path>) hasta que se migren.
import { SCREENS, navGroups } from '@growthfy/core/screens.js';
import { moduleOn } from '@growthfy/client/session/model.js';
import type { Session } from '../../lib/client.ts';
import { demo } from '../../lib/env.ts';

export interface Screen { id: string; path?: string; label: string; icon: string; alwaysOn?: boolean; demoOnly?: boolean; web?: boolean }
export interface NavItem { id: string; label: string; icon: string; to: string; inApp: boolean }
export interface NavGroup { label: string; items: NavItem[] }

/** Pantallas ya hechas en React (bandera web del catálogo): id de la pantalla → ruta de apps/web (la misma que en Alpine, sin el #). */
export const MIGRATED: Readonly<Record<string, string>> = Object.fromEntries((SCREENS as Screen[]).filter(s => s.web && s.path).map(s => [s.id, '/' + s.path]));

/** Pantallas propias de apps/web que no existen en Alpine, al final de su grupo. */
const WEB_ONLY: Readonly<Record<string, NavItem[]>> = {
  Agencia: [{ id: 'permissions', label: 'Permisos', icon: 'key', to: '/permisos', inApp: true }],
};

/** Dirección de una pantalla en la app de Alpine. En la demo lleva la persona (?demo=m3), así Alpine entra como la misma. */
export const alpineHref = (path: string, persona = '') => '/' + (demo ? '?demo' + (persona ? '=' + encodeURIComponent(persona) : '') : '') + '#/' + path;

export function webNav(session: Session): NavGroup[] {
  const screens = (SCREENS as Screen[]).filter(s => demo || !s.demoOnly);
  const groups = navGroups(screens, { has: session.has, isOn: (s: Screen) => !!s.alwaysOn || moduleOn(session.settings, s.id) }) as { label: string; items: Screen[] }[];
  return groups.map(g => ({
    label: g.label,
    items: [
      ...g.items.map(s => {
        const to = MIGRATED[s.id];
        return { id: s.id, label: s.label, icon: s.icon, to: to ?? alpineHref(s.path ?? '', session.me?.id), inApp: !!to };
      }),
      ...(WEB_ONLY[g.label] ?? []),
    ],
  }));
}

/** Nombre de la pantalla abierta, para la miga de la barra superior. */
export function pageLabel(groups: NavGroup[], pathname: string): string {
  if (pathname === '/') return 'Inicio';
  return groups.flatMap(g => g.items).find(i => i.inApp && i.to === pathname)?.label ?? '';
}
