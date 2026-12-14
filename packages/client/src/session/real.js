// session: implementación real de la sesión del shell (apps/app/js/shell.js). Misma interfaz que ./demo.js (lo vigila tests/client-contract.test.mjs).
import { db, check } from '../../../ui/src/core.js';

export const realApi = {
  /** Persona, agencia, configuración y permisos en una sola llamada (current_context, docs/DATA-MODEL.md). Sin agencia: error NO_AGENCY. */
  async context() {
    const ctx = check(await db.rpc('current_context'));
    if (!ctx?.member) { const e = new Error('Sin agencia'); e.code = 'NO_AGENCY'; throw e; }
    const t = ctx.tenant || {};
    return { me: { ...ctx.member, roleName: ctx.member.role_name || '', permissions: ctx.permissions || [] },
             tenant: { ...t, logo: /^https?:/.test(t.logo_url || '') ? t.logo_url : null }, settings: ctx.settings || null };
  },
  /** ¿La cuenta es de un desarrollador? (is_app_developer). */
  async isDeveloper() { return !!check(await db.rpc('is_app_developer')); },
  /** create_agency con el perfil opcional del alta (sin perfil, p_profile queda en NULL: todos los módulos). */
  async createAgency(name, memberName, profile = null) {
    return check(await db.rpc('create_agency', { p_name: name, p_member_name: memberName, ...(profile ? { p_profile: profile } : {}) }));
  },
  async submitReport(message, page, context) { check(await db.rpc('submit_bug_report', { p_message: message, p_page: page, p_context: context })); },
};
