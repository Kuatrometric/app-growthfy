// Las formas de Configuración (packages/client/src/agency y notifications). packages/client es JS: acá se tipan.
export interface Tenant { id: string; name: string; logo_url: string | null }
export type Settings = Record<string, any>;
export interface FxRate { id: string; currency: string; on_date: string; rate: number | string; source: string }
export interface AgencyData { tenant: Tenant; settings: Settings; fx: FxRate[]; used: string[] }

export interface OnbStep { k: number; title: string }
/** El formulario (agencyForm en packages/client/src/agency/model.js). */
export interface Form {
  name: string; logo_url: string; legal_name: string; cuit: string; tax_condition: string; address: string; city: string; gross_income: string; activity_start: string;
  currency: string; report_currency: string; locale: string; timezone: string; weekly_hours_default: string;
  contact_email: string; contact_whatsapp: string; contact_phone: string; website: string; payment_instructions: string; payment_link: string; document_footer: string;
  alert: Record<string, string>; onbCustom: boolean; onb: OnbStep[]; off: string[]; profile: { services: string[]; team: string };
  ts_ask: boolean; ts_approval: boolean; ts_lock: string;
}
export interface FxDraft { id: string | null; currency: string; on_date: string; rate: string; source: string }
export interface Toggle { id: string; label: string; icon: string; group: string; locked: boolean }
export type Tab = 'agency' | 'contact' | 'money' | 'hours' | 'alerts' | 'onboarding' | 'modules' | 'notify';

export interface NotifySettings {
  email_enabled: boolean; whatsapp_enabled: boolean; reminders_enabled: boolean; reminder_slots: { dow: number | string; time: string }[];
  digest_enabled: boolean; digest_dow: number | string; digest_time: string;
}
