// Panel «Notificaciones» contra la demo (WhatsApp activado en la agencia). m1 no tiene preferencias guardadas (todo por email);
// m2 recibe «Respuestas del cliente» por WhatsApp con su número aceptado.
import { describe, expect, test } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderAs } from '../../../testing/render.tsx';
import { Toaster } from '../../../components/toaster.tsx';
import { NotificationsPanel } from './notifications-panel.tsx';

const Panel = ({ onClose = () => {} }) => <><NotificationsPanel open onClose={onClose} /><Toaster /></>;
const drawer = () => screen.getByRole('dialog', { name: 'Tus avisos por email y WhatsApp' });

describe('notificaciones de la persona', () => {
  test('WhatsApp pide el número y el consentimiento antes de guardar', async () => {
    const user = userEvent.setup();
    await renderAs(<Panel />, 'm1');
    const wa = await screen.findByRole('switch', { name: 'Menciones por WhatsApp' }, { timeout: 3000 });
    expect((screen.getByRole('switch', { name: 'Menciones por email' }) as HTMLInputElement).checked).toBe(true);
    await user.click(wa);
    await user.click(within(drawer()).getByRole('button', { name: 'Guardar' }));
    expect(within(drawer()).getByText(/Marcá que aceptás recibir avisos por WhatsApp/)).toBeTruthy();
    await user.type(screen.getByLabelText('Número con código de país'), '12');
    await user.click(screen.getByRole('checkbox', { name: /Acepto recibir avisos/ }));
    await user.click(within(drawer()).getByRole('button', { name: 'Guardar' }));
    expect(within(drawer()).getByText(/Escribí el número con el código de país/)).toBeTruthy();
    await user.clear(screen.getByLabelText('Número con código de país'));
    await user.type(screen.getByLabelText('Número con código de país'), '+54 9 11 2233 4455');
    expect((screen.getByRole('checkbox', { name: /Acepto recibir avisos/ }) as HTMLInputElement).checked).toBe(false);
    await user.click(screen.getByRole('checkbox', { name: /Acepto recibir avisos/ }));
    await user.click(within(drawer()).getByRole('button', { name: 'Guardar' }));
    expect(await screen.findByText('Notificaciones guardadas', {}, { timeout: 3000 })).toBeTruthy();
    await waitFor(() => expect(within(drawer()).getByText('Sin cambios')).toBeTruthy());
  });

  test('la prueba en la demo avisa que no sale nada y queda en los últimos envíos', async () => {
    const user = userEvent.setup();
    await renderAs(<Panel />, 'm2');
    await user.click(await screen.findByRole('button', { name: 'Enviar prueba' }, { timeout: 3000 }));
    expect(await screen.findByText('En la demo no se envían mensajes', {}, { timeout: 3000 })).toBeTruthy();
    expect(await within(drawer()).findAllByText(/^Prueba · /, {}, { timeout: 3000 })).not.toHaveLength(0);
  });

  test('cerrar con cambios pide confirmar', async () => {
    const user = userEvent.setup();
    let closed = false;
    await renderAs(<Panel onClose={() => { closed = true; }} />, 'm3');
    await user.click(await screen.findByRole('switch', { name: 'Menciones por email' }, { timeout: 3000 }));
    await user.click(within(drawer()).getByRole('button', { name: 'Cancelar' }));
    const confirm = await screen.findByRole('alertdialog');
    await user.click(within(confirm).getByRole('button', { name: 'Descartar cambios' }));
    expect(closed).toBe(true);
  });
});
