// Tema claro, oscuro o el del sistema. La misma clave «theme» de localStorage que la app de Alpine (apps/app/js/shell.js → setTheme)
// y que packages/ui/src/theme.js (portal y backoffice): cambiarlo acá lo cambia en las tres.
import { useSyncExternalStore } from 'react';

export type Theme = 'light' | 'dark' | 'system';
const KEY = 'theme';
const listeners = new Set<() => void>();
const mq = () => matchMedia('(prefers-color-scheme: dark)');

export function getTheme(): Theme {
  let v: string | null = null;
  try { v = localStorage.getItem(KEY); } catch { /* sin almacenamiento: sistema */ }
  return v === 'light' || v === 'dark' ? v : 'system';
}

/** Pinta el tema vigente: la clase .dark, los controles nativos y la barra del navegador. */
export function applyTheme(theme = getTheme()): void {
  const dark = theme === 'dark' || (theme === 'system' && mq().matches);
  document.documentElement.classList.toggle('dark', dark);
  document.querySelector('meta[name="color-scheme"]')?.setAttribute('content', dark ? 'dark' : 'light');
  for (const m of document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')) m.content = dark ? '#000000' : '#ffffff';
}

export function setTheme(theme: Theme): void {
  try { localStorage.setItem(KEY, theme); } catch { /* sin almacenamiento: vale hasta recargar */ }
  applyTheme(theme);
  for (const l of listeners) l();
}

/** Al arrancar: pinta el tema y sigue al sistema en vivo cuando la elección es «Sistema». */
export function startTheme(): void {
  applyTheme();
  mq().addEventListener('change', () => { if (getTheme() === 'system') applyTheme('system'); });
}

export const useTheme = () => useSyncExternalStore(l => { listeners.add(l); return () => { listeners.delete(l); }; }, getTheme);
