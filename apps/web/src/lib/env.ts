// Entorno de la app: la misma /config.js que las apps de Alpine (tools/site.mjs → configJs) y ?demo en la URL.
// Así un mismo build sirve para cualquier backend: la config se lee al cargar, no al compilar.
export interface AppConfig {
  SUPABASE_URL?: string;
  SUPABASE_ANON_KEY?: string;
  APP_NAME?: string;
  LOCALE?: string;
  CURRENCY?: string;
  REPORT_CURRENCY?: string;
  TIMEZONE?: string;
}

declare global {
  interface Window { APP_CONFIG?: AppConfig }
}

export const cfg: AppConfig = window.APP_CONFIG ?? {};
const params = new URLSearchParams(location.search);
export const demo = params.has('demo');
/** En la demo, la persona de la URL (?demo=m3: la deja la app de Alpine al pasar a React y el menú «Demo: ver como»). Vacío = la de siempre. */
export const demoPersona = () => (demo ? new URLSearchParams(location.search).get('demo') ?? '' : '');
export const hasBackend = !!(cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY);
/** Mac o iPhone: los atajos se muestran con ⌘ en vez de Ctrl (igual que isMac en la app de Alpine). */
export const isMac = /Mac|iPhone|iPad/.test(navigator.platform);
