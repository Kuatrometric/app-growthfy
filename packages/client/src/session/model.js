// session: la forma de la sesión que packages/client lee con app() (runtime.js), sin depender de Alpine.
// La app de Alpine la arma en su store (apps/app/js/shell.js, con getters reactivos); apps/web la arma con sessionView.
// Lo que leen los dominios: me, tenant, settings, has, hasAny, memberTable, today y hoursOn. isDev: la cuenta es de desarrollo (is_app_developer).
import { includes } from '../../../core/src/rbac.js';
import { todayIn } from '../../../core/src/format.js';
import { ALWAYS_ON } from '../agency/model.js';

export { todayIn };

/** ¿El módulo está encendido en la agencia? Sin lista (enabled_modules NULL), todos. */
export const moduleOn = (settings, id) => !settings?.enabled_modules || ALWAYS_ON.includes(id) || settings.enabled_modules.includes(id);

/**
 * La sesión que espera app(): contexto de sessionApi().context() más las reglas que el shell de Alpine calcula con getters.
 * @param {{ me: any, tenant: any, settings?: any }} ctx @param {{ timezone?: string, isDev?: boolean }} [opts]
 */
export function sessionView({ me, tenant, settings = null }, { timezone, isDev = false } = {}) {
  const has = perm => includes(me?.permissions, perm);
  return {
    me, tenant, settings, isDev,
    has,
    hasAny: (...perms) => perms.some(has),
    // Sin finanzas:view ni equipo:manage no se leen tarifas: la vista pública de los miembros.
    get memberTable() { return has('finanzas:view') || has('equipo:manage') ? 'member' : 'member_public'; },
    get today() { return todayIn(settings?.timezone || timezone); },
    get hoursOn() { return moduleOn(settings, 'time'); },
  };
}
