// Conexiones en React contra la base en memoria de la demo: lista y catálogo, alta de un servidor MCP con su token, panel de una conexión
// con inicio de sesión, la vuelta de Google y permisos. Personas: m1 dirección (administra), m3 especialista (no administra).
import { describe, expect, test } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderAs } from '../../../testing/render.tsx';
import { Toaster } from '../../../components/toaster.tsx';
import { ConnectionsPage as Page } from './connections-page.tsx';

/** La pantalla con el Toaster (en la app lo monta app/index.tsx): los avisos se leen como los ve la persona. */
const ConnectionsPage = (props: Parameters<typeof Page>[0]) => <><Page {...props} /><Toaster /></>;
const list = () => screen.findByRole('button', { name: 'Abrir la conexión Windsor.ai' }, { timeout: 3000 });

describe('lista', () => {
  test('muestra las conexiones con su estado y el catálogo', async () => {
    await renderAs(<ConnectionsPage />);
    await list();
    expect(screen.getByRole('button', { name: 'Abrir la conexión Meta Ads (oficial)' })).toBeTruthy();
    expect(screen.getAllByText('Falta el token').length).toBeGreaterThan(0);
    expect(screen.getByRole('heading', { name: 'Qué se puede conectar' })).toBeTruthy();
  });

  test('sin permiso no la ve', async () => {
    await renderAs(<ConnectionsPage />, 'm3');
    expect(await screen.findByText('No tenés acceso a Conexiones')).toBeTruthy();
  });
});

describe('servidor MCP', () => {
  test('crear: valida, crea y pide el token; con el token guardado se puede probar', async () => {
    const user = userEvent.setup();
    await renderAs(<ConnectionsPage />);
    await list();
    await user.click(screen.getByRole('button', { name: /^Conectar C/ }));
    await user.click(screen.getByRole('menuitem', { name: 'Servidor MCP' }));
    const dlg = await screen.findByRole('dialog', { name: 'Nueva conexión' });
    await user.click(within(dlg).getByRole('button', { name: /Crear conexión/ }));
    expect(within(dlg).getAllByRole('alert').length).toBeGreaterThan(0);

    await user.type(within(dlg).getByLabelText('Nombre'), 'Servidor de prueba');
    await user.type(within(dlg).getByLabelText('Dirección del servidor'), 'https://mcp.ejemplo.com/mcp');
    await user.click(within(dlg).getByRole('button', { name: /Crear conexión/ }));
    expect(await screen.findByText('Conexión creada')).toBeTruthy();

    const panel = await screen.findByRole('dialog', { name: 'Servidor de prueba' });
    await user.type(await within(panel).findByLabelText('Token del servidor'), 'token-de-prueba-123');
    await user.click(within(panel).getByRole('button', { name: 'Guardar token' }));
    expect(await screen.findByText('Token guardado')).toBeTruthy();
    await waitFor(() => expect(within(panel).getByRole('button', { name: 'Probar conexión' }).hasAttribute('disabled')).toBe(false));
  });

  test('habilitar «modificar datos» pide confirmación', async () => {
    const user = userEvent.setup();
    await renderAs(<ConnectionsPage />);
    await user.click(await screen.findByRole('button', { name: 'Abrir la conexión Meta Ads (oficial)' }, { timeout: 3000 }));
    const panel = await screen.findByRole('dialog', { name: 'Meta Ads (oficial)' });
    await user.click(within(panel).getByRole('switch', { name: /Permitir herramientas que modifican datos/ }));
    expect(await screen.findByRole('alertdialog', { name: '¿Permitir que la IA modifique datos?' })).toBeTruthy();
  });
});

describe('inicio de sesión', () => {
  test('una conexión de Google muestra sus sitios para asignar', async () => {
    const user = userEvent.setup();
    await renderAs(<ConnectionsPage />);
    await user.click(await screen.findByRole('button', { name: /Abrir la conexión Search Console/ }, { timeout: 3000 }));
    const panel = await screen.findByRole('dialog', { name: /Search Console/ });
    expect(within(panel).getByRole('heading', { name: /Sitios/ })).toBeTruthy();
    expect(within(panel).getByText(/1 sitio sin asignar de 3/)).toBeTruthy();
  });

  test('conectar en la demo crea la conexión y la abre', async () => {
    const user = userEvent.setup();
    await renderAs(<ConnectionsPage />);
    await list();
    await user.click(screen.getAllByRole('button', { name: /Conectar con Meta/ })[0] as HTMLElement);
    expect(await screen.findByText('Cuenta de Meta conectada', {}, { timeout: 3000 })).toBeTruthy();
    expect(await screen.findByRole('dialog', { name: /Meta Ads ·/ })).toBeTruthy();
  });

  test('la vuelta de Google cancelada lo dice y avisa que se atendió', async () => {
    let handled = false;
    await renderAs(<ConnectionsPage googleBack={{ result: 'cancelada', id: null }} onGoogleHandled={() => { handled = true; }} />);
    expect(await screen.findByText('No se conectó con Google')).toBeTruthy();
    expect(handled).toBe(true);
  });
});
