// Las formas del panel «Notificaciones» (packages/client/src/notifications). packages/client es JS: acá se tipan.
import type { settingsWithDefaults } from '@growthfy/core/notify.js';

export type NotifySettings = ReturnType<typeof settingsWithDefaults>;
export interface Pref { member_id?: string; email_kinds: string[]; whatsapp_kinds: string[]; whatsapp_number: string | null; whatsapp_opt_in: boolean; whatsapp_opt_in_at: string | null }
export interface Outbox { id: string; kind: string; channel: string; status: string; attempts: number; last_error: string | null; sent_at: string | null; created_at: string }
export interface NotifyData { pref: Pref | null; settings: NotifySettings; outbox: Outbox[] }
