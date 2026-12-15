// Menú de la persona contra la demo: tema (misma clave que Alpine), «Demo: ver como», «Reportar un error» y el acceso a la consola.
import { describe, expect, test, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderAs } from '../../testing/render.tsx';
import { Toaster } from '../../components/toaster.tsx';
import { UserMenu } from './user-menu.tsx';

const navigate = vi.fn();
vi.mock('@tanstack/react-router', async orig => ({ ...(await orig<typeof import('@tanstack/react-router')>()), useNavigate: () => navigate }));

const openMenu = async (user: ReturnType<typeof userEvent.setup>) => { await user.click(screen.getByRole('button', { name: /Sofía Ibarra/ })); return screen.getByRole('menu'); };

describe('menú de la persona', () => {
  test('el tema se guarda en «theme» y pinta la clase dark', async () => {
    const user = userEvent.setup();
    const { session } = await renderAs(<div />);
    await renderAs(<UserMenu session={session} page="home" module="Inicio" />);
    await user.click(within(await openMenu(user)).getByRole('menuitemradio', { name: 'Oscuro' }));
    expect(localStorage.getItem('theme')).toBe('dark');
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    await user.click(within(await openMenu(user)).getByRole('menuitemradio', { name: 'Claro' }));
    expect(document.documentElement.classList.contains('dark')).toBe(false);
    expect(within(await openMenu(user)).getByRole('menuitemradio', { name: 'Claro' }).getAttribute('aria-checked')).toBe('true');
  });

  test('ver la demo como otra persona deja la persona en la URL', async () => {
    const user = userEvent.setup();
    const { session } = await renderAs(<div />);
    await renderAs(<><UserMenu session={session} page="home" module="Inicio" /><Toaster /></>);
    await user.click(within(await openMenu(user)).getByRole('menuitemradio', { name: /Valentina/ }));
    expect(await screen.findByText('Ahora ves la demo como Valentina Ruiz')).toBeTruthy();
    expect(new URLSearchParams(location.search).get('demo')).toBe('m3');
    history.replaceState(null, '', '/web/?demo');
  });

  test('reportar un error pide un texto y después agradece', async () => {
    const user = userEvent.setup();
    const { session } = await renderAs(<div />);
    await renderAs(<UserMenu session={session} page="home" module="Inicio" />);
    expect(screen.queryByRole('menuitem', { name: 'Consola de desarrollo' })).toBeNull();
    await user.click(within(await openMenu(user)).getByRole('menuitem', { name: 'Reportar un error' }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Enviar reporte' }));
    expect(within(dialog).getByRole('alert').textContent).toMatch(/Contanos un poco más/);
    await user.type(within(dialog).getByLabelText('¿Qué pasó?'), 'No me deja guardar el cliente');
    await user.click(within(dialog).getByRole('button', { name: 'Enviar reporte' }));
    expect(await within(dialog).findByText('¡Gracias por avisar!', {}, { timeout: 3000 })).toBeTruthy();
  });

  test('una cuenta de desarrollo ve la consola', async () => {
    const user = userEvent.setup();
    const { session } = await renderAs(<div />, 'm1', { isDev: true });
    await renderAs(<UserMenu session={session} page="home" module="Inicio" />, 'm1', { isDev: true });
    await user.click(within(await openMenu(user)).getByRole('menuitem', { name: 'Consola de desarrollo' }));
    expect(navigate).toHaveBeenCalledWith({ to: '/dev' });
  });
});
