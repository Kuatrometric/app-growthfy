// dev: implementación de la demo (?demo) sobre la base en memoria. Devuelve y falla igual que ./real.js.
import { clone, delay, minutesAgo } from '../demo/db.js';

// ---- demo en memoria
let dm = null;

const demoState = () => dm ||= {
  reports: [
    { id: 'b1', created_at: minutesAgo(14), updated_at: minutesAgo(14), reporter_name: 'Martina Cosa', reporter_email: 'martina@impulso.digital', tenant_name: 'Impulso Digital', page: 'invoices', status: 'new', dev_note: null,
      message: 'Quise registrar el cobro de la factura de TechNova y me salió «No se pudo guardar». Lo intenté dos veces.',
      context: { url: '/#/facturacion', module: 'Facturación', role: 'Administración y finanzas', ua: 'Mozilla/5.0 (Android 14) Chrome/141', viewport: '412×915', online: true,
        errors: [{ at: minutesAgo(15), level: 'warn', source: 'toast', message: 'No se pudo guardar: el cobro supera el saldo de la factura', page: 'invoices' }] } },
    { id: 'b2', created_at: minutesAgo(60 * 26), updated_at: minutesAgo(60 * 3), reporter_name: 'Valentina Ruiz', reporter_email: 'valentina@impulso.digital', tenant_name: 'Impulso Digital', page: 'proposals', status: 'in_progress',
      dev_note: 'Se reproduce con propuestas de más de 12 ítems.', message: 'El PDF de la propuesta de Paid acquisition sale cortado en la segunda página.', context: { url: '/#/propuestas', module: 'Propuestas', viewport: '1440×900', errors: [] } },
    { id: 'b3', created_at: minutesAgo(60 * 24 * 5), updated_at: minutesAgo(60 * 24 * 4), reporter_name: 'Diego Sosa', reporter_email: 'diego@otra-agencia.com', tenant_name: 'Otra Agencia SRL', page: 'time', status: 'resolved',
      dev_note: 'Arreglado: el filtro «Mis horas» no se limpiaba al cambiar de persona.', message: 'En Horas no me aparecen las mías.', context: { url: '/#/horas', errors: [] } },
  ],
  logs: [
    { id: 5, created_at: minutesAgo(15), level: 'warn', source: 'toast', message: 'No se pudo guardar: el cobro supera el saldo de la factura', page: 'invoices', user_name: 'Martina Cosa', tenant_name: 'Impulso Digital', detail: { url: '/#/facturacion' } },
    { id: 4, created_at: minutesAgo(42), level: 'error', source: 'js', message: "TypeError: Cannot read properties of undefined (reading 'name')", page: 'proposals', user_name: 'Valentina Ruiz', tenant_name: 'Impulso Digital',
      detail: { file: '/apps/app/features/proposals/proposals.js', line: 211, col: 34, stack: "TypeError: Cannot read properties of undefined (reading 'name')\n    at proposalPage.pdfRows (proposals.js:211:34)" } },
    { id: 3, created_at: minutesAgo(60 * 3), level: 'error', source: 'promise', message: 'Failed to fetch', page: 'time', user_name: 'Diego Sosa', tenant_name: 'Otra Agencia SRL', detail: { code: null } },
    { id: 2, created_at: minutesAgo(60 * 30), level: 'warn', source: 'resource', message: 'No cargó https://example.com/logo.png', page: 'agency', user_name: 'Sofía Ibarra', tenant_name: 'Impulso Digital', detail: {} },
    { id: 1, created_at: minutesAgo(60 * 50), level: 'info', source: 'js', message: 'Sesión renovada', page: '', user_name: 'Sofía Ibarra', tenant_name: 'Impulso Digital', detail: {} },
  ],
};

export const demoApi = {
  async reports() { await delay(200); return clone(demoState().reports); },
  async logs() { await delay(150); return clone(demoState().logs); },
  async update(id, status, note) {
    await delay(); const r = demoState().reports.find(x => x.id === id); if (!r) throw new Error('El reporte no existe');
    Object.assign(r, { status, dev_note: (note || '').trim() || null, updated_at: new Date().toISOString() }); return clone(r);
  },
  async clearLogs(before) {
    await delay(); const s = demoState(), keep = s.logs.filter(l => before && l.created_at >= before); const n = s.logs.length - keep.length; s.logs = keep; return n;
  },
};
