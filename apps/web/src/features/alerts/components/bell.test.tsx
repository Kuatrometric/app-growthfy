// La campana contra la demo (m1 ve 21 alertas, 4 críticas): el número rojo, abrir una alerta de una pantalla de React o de Alpine,
// marcar todo como leído y silenciar una categoría desde «Mis alertas».
import { afterEach, describe, expect, test, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderAs } from '../../../testing/render.tsx';
import { Toaster } from '../../../components/toaster.tsx';
import { closeBell } from '../../../lib/alerts.ts';
import { Bell } from './bell.tsx';

const navigate = vi.fn();
vi.mock('@tanstack/react-router', async orig => ({ ...(await orig<typeof import('@tanstack/react-router')>()), useNavigate: () => navigate }));

const bellButton = () => screen.findByRole('button', { name: /alertas críticas sin leer|alertas sin leer|^Alertas$/ }, { timeout: 3000 });
const panel = () => document.getElementById('notif-panel')!;
afterEach(() => { closeBell(); localStorage.removeItem('gf:alerts-muted'); });

describe('campana', () => {
  test('el número rojo cuenta las críticas; una alerta de Oportunidades abre su ruta con la oportunidad', async () => {
    const user = userEvent.setup();
    await renderAs(<><Bell /><Toaster /></>);
    await waitFor(async () => expect((await bellButton()).getAttribute('aria-label')).toMatch(/^4 alertas críticas sin leer y 17 alertas más$/), { timeout: 3000 });
    await user.click(await bellButton());
    expect(panel().getAttribute('aria-hidden')).toBe('false');
    const row = within(panel()).getByText('Pasó la fecha de cierre de «Lanzamiento de app (campaña)»');
    await user.click(row);
    expect(navigate).toHaveBeenCalledWith({ to: '/comercial', search: { deal: 'dl2114' } });
    expect(panel().getAttribute('aria-hidden')).toBe('true');
  });

  test('marcar todo como leído deja la campana sin número', async () => {
    const user = userEvent.setup();
    await renderAs(<Bell />, 'm2');
    await user.click(await bellButton());
    await user.click(await within(panel()).findByRole('button', { name: 'Marcar todo como leído' }, { timeout: 3000 }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Alertas' })).toBeTruthy());
  });

  test('«Mis alertas» silencia una categoría que no es crítica', async () => {
    const user = userEvent.setup();
    await renderAs(<Bell />, 'm3');
    await user.click(await bellButton());
    await user.click(within(panel()).getByRole('button', { name: 'Mis alertas' }));
    const dialog = await screen.findByRole('dialog', { name: 'Mis alertas' });
    const sw = within(dialog).getByRole('switch', { name: /Personas con más horas planificadas/ });
    expect((sw as HTMLInputElement).checked).toBe(true);
    await user.click(sw);
    expect(JSON.parse(localStorage.getItem('gf:alerts-muted') || '[]')).toEqual(['capacity']);
  });
});

test('una alerta de una pantalla que sigue en Alpine lleva a #/<pantalla>?open=<id> con la persona', async () => {
  const { alertDest } = await import('../../../lib/alerts.ts');
  const a = { id: 'x', event_key: 'x', rule: 'burn_over', severity: 'critical', title: '', entity_type: 'project', entity_id: 'p1' } as const;
  expect(alertDest(a, 'm2')).toEqual({ href: '/?demo=m2#/proyectos?open=p1' });
  expect(alertDest({ ...a, entity_type: 'member', entity_id: 'bot-ana' }, '')).toEqual({ href: '/?demo#/bots?open=bot-ana' });
  expect(alertDest({ ...a, entity_type: 'time', entity_id: '' }, '')).toEqual({ href: '/?demo#/horas' });
});
