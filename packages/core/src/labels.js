// Textos de los valores de la base (enums de docs/DATA-MODEL.md): datos puros que comparten las pantallas, la demo y packages/client.

/** Un solo lugar para que todas las pantallas digan lo mismo. */
export const LABELS = {
  clientStatus: { onboarding: 'Onboarding', active: 'Activo', paused: 'En pausa', churned: 'Perdido' },
  health: { good: 'Bien', watch: 'Atención', risk: 'En riesgo' },
  taxCondition: { RI: 'Responsable inscripto', MONO: 'Monotributo', EXENTO: 'Exento', CF: 'Consumidor final', EXTERIOR: 'Cliente del exterior' },
  projectKind: { retainer: 'Mensual', one_off: 'Puntual' },
  projectStatus: { active: 'Activo', paused: 'En pausa', done: 'Terminado', cancelled: 'Cancelado' },
  pricing: { fixed: 'Precio fijo', hourly: 'Por hora', capped: 'Por hora con tope' },
  rollover: { none: 'Las horas no usadas se pierden', next_month: 'Pasan al mes siguiente', capped: 'Pasan al mes siguiente, con tope' },
  adjustIndex: { none: 'Sin ajuste', ipc: 'IPC (inflación)', usd: 'Dólar', fixed_pct: 'Porcentaje fijo' },
  taskStatus: { pending: 'Pendiente', approved: 'Aprobada', in_progress: 'En curso', review: 'En revisión', done: 'Terminada' },
  priority: { urgent: 'Urgente', high: 'Alta', normal: 'Normal', low: 'Baja' },
  accessPlatform: { meta_bm: 'Meta Business Manager', meta_ads: 'Meta Ads', google_ads: 'Google Ads', ga4: 'Google Analytics 4', gtm: 'Google Tag Manager',
    search_console: 'Search Console', tiktok_ads: 'TikTok Ads', linkedin_ads: 'LinkedIn Ads', cms: 'Web / CMS', other: 'Otro' },
  accessStatus: { requested: 'Pedido', granted: 'Otorgado', revoked: 'Revocado' },
  activityKind: { note: 'Nota', call: 'Llamada', meeting: 'Reunión', email: 'Email', whatsapp: 'WhatsApp' },
  expenseKind: { freelancer: 'Freelancer', tool: 'Herramienta', ad_spend: 'Pauta', other: 'Otro' },
  invoiceStatus: { draft: 'Borrador', issued: 'Emitida', partial: 'Cobro parcial', overdue: 'Vencida', paid: 'Cobrada', void: 'Anulada' },
  fiscalType: { A: 'Factura A', B: 'Factura B', C: 'Factura C', E: 'Factura E (exportación)', none: 'Sin comprobante fiscal' },
  payMethod: { transfer: 'Transferencia', cash: 'Efectivo', card: 'Tarjeta', mercadopago: 'Mercado Pago', check: 'Cheque', other: 'Otro' },
  // Fase 2
  dealStage: { lead: 'Lead', qualified: 'Calificado', proposal: 'Propuesta', negotiation: 'Negociación', won: 'Ganado', lost: 'Perdido' },
  dealSource: { referral: 'Referido', web: 'Web', ads: 'Anuncios', outbound: 'Prospección', event: 'Evento', partner: 'Partner', other: 'Otro' },
  valueKind: { monthly: 'Mensual', one_off: 'Puntual' },
  lostReason: { precio: 'Precio', timing: 'No es el momento', competencia: 'Eligió a otra agencia', 'sin respuesta': 'Dejó de responder', alcance: 'Alcance', otro: 'Otro' },
  proposalStatus: { draft: 'Borrador', sent: 'Enviada', viewed: 'Vista por el cliente', accepted: 'Aceptada', rejected: 'Rechazada', expired: 'Vencida' },
  proposalItemKind: { retainer: 'Mensual', one_off: 'Puntual' },
  contentChannel: { instagram: 'Instagram', facebook: 'Facebook', tiktok: 'TikTok', linkedin: 'LinkedIn', x: 'X', youtube: 'YouTube', blog: 'Blog', email: 'Email', ads: 'Anuncios', other: 'Otro' },
  contentFormat: { post: 'Post', carousel: 'Carrusel', reel: 'Reel', story: 'Historia', video: 'Video', article: 'Artículo', newsletter: 'Newsletter', ad: 'Anuncio', other: 'Otro' },
  contentStatus: { idea: 'Idea', in_progress: 'En producción', internal_review: 'Revisión interna', client_review: 'Esperando al cliente', changes_requested: 'Cambios pedidos',
    approved: 'Aprobado', scheduled: 'Programado', published: 'Publicado' },
  shareKind: { proposal: 'Propuesta', content: 'Aprobación de contenidos', portal: 'Portal del cliente' },
  kpiChannel: { meta: 'Meta Ads', google: 'Google Ads', tiktok: 'TikTok Ads', linkedin: 'LinkedIn Ads', seo: 'SEO', email: 'Email', web: 'Sitio web', other: 'Otro' },
};

/** Texto del ritmo de consumo de horas (un solo vocabulario en toda la app). */
export const PACE_TEXT = { ok: 'Va bien', warn: 'Consume rápido', over: 'Se pasó' };
