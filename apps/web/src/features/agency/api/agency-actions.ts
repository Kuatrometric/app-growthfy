// Escrituras de Configuración: guardar la agencia y su configuración, cotizaciones (cargar, editar, borrar, automáticas) y notificaciones.
// La base valida con RLS (agencia:manage). Al terminar se avisa el cambio: la sesión se vuelve a leer y el idioma, las monedas y los módulos se aplican.
import { api } from '@growthfy/client/agency/index.js';
import { api as notifyApi } from '@growthfy/client/notifications/index.js';
import { emitChange } from '@growthfy/client/runtime.js';
import { isDenied } from '@growthfy/core/errors.js';
import { errorText, missingFeature } from '../../../lib/errors.ts';
import type { FxRate, NotifySettings, Settings, Tenant } from '../types.ts';

/** El error en palabras (las mismas reglas que la pantalla de Alpine). */
export function explain(e: unknown): string {
  const x = e as { code?: string; message?: string } | null;
  const m = x?.message || '';
  if (isDenied(e)) return /row-level|permission denied/i.test(m) ? 'No tenés permiso para hacer este cambio.' : m;
  if (x?.code === '23505' && !/^Ya hay/.test(m)) return 'Ya hay una cotización de esa moneda para ese día: editala.';
  if (/gross_income|activity_start/.test(m) && (x?.code === 'PGRST204' || x?.code === '42703')) {
    console.warn('Falta aplicar la migración 20261205000100_invoice_issuer_data.sql en Supabase.');
    return 'Falta aplicar la actualización de la base: Ingresos Brutos e inicio de actividades. Avisá a quien administra el sistema.';
  }
  if (x?.code === 'PGRST204' || x?.code === '42703' || /could not find the '(contact_|website|payment_|document_footer)/i.test(m)) {
    console.warn('Falta aplicar la migración de contacto y cobros de la agencia en Supabase.');
    return 'Falta aplicar la actualización de la base: contacto y cobros de la agencia. Avisá a quien administra el sistema.';
  }
  return missingFeature(e, 'configuración de la agencia') || errorText(e);
}
export function explainNotify(e: unknown): string {
  return missingFeature(e, '20261116000100_notifications.sql') || (isDenied(e) ? 'No tenés permiso para hacer este cambio.' : errorText(e));
}

export async function saveAgency(tid: string, tenant: Partial<Tenant>, settings: Settings) {
  const out = await api().save(tid, tenant, settings) as { tenant: Tenant; settings: Settings };
  emitChange('tenant_settings', 'agency'); emitChange('tenant', 'agency');
  return out;
}
export async function saveFx(tid: string, r: Omit<FxRate, 'id'> & { id: string | null }) { const out = await api().saveFx(tid, r); emitChange('fx_rate', 'agency'); return out as FxRate; }
export async function deleteFx(tid: string, id: string) { await api().deleteFx(tid, id); emitChange('fx_rate', 'agency'); }
export async function setFxAuto(tid: string, source: string | null) { const out = await api().setFxAuto(tid, source) as Settings; emitChange('tenant_settings', 'agency'); return out; }
export async function saveNotify(tid: string, row: NotifySettings) { const out = await notifyApi().saveSettings(tid, row) as NotifySettings; emitChange('notify_settings', 'agency'); return out; }
