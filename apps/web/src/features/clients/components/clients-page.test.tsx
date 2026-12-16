// Clientes en React contra la base en memoria de la demo: la lista y sus filtros, crear (con validación), la ficha con sus pestañas,
// contactos, onboarding, abrir desde un link (?open=) y preguntar antes de perder cambios. Personas: m1 dirección, m3 especialista.
import { describe, expect, test } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderAs } from '../../../testing/render.tsx';
import { Toaster } from '../../../components/toaster.tsx';
import { ClientsPage as Page } from './clients-page.tsx';

const ClientsPage = (props: Parameters<typeof Page>[0]) => <><Page {...props} /><Toaster /></>;
const row = (name: string) => screen.findByRole('row', { name: 'Abrir ' + name }, { timeout: 3000 });
const drawer = (name: string | RegExp) => screen.findByRole('dialog', { name });
const uniq = (s: string) => s + ' ' + Math.random().toString(36).slice(2, 7);

describe('clientes', () => {
  test('lista los activos con su fee y su saldo; buscar filtra por nombre o CUIT', async () => {
    const user = userEvent.setup();
    await renderAs(<ClientsPage />);
    await row('Panadería López');
    expect(screen.getByRole('columnheader', { name: 'Fee mensual' })).toBeTruthy();
    expect(screen.getByRole('columnheader', { name: 'Saldo' })).toBeTruthy();
    await user.type(screen.getByRole('searchbox'), '30709876542');
    await waitFor(() => expect(screen.queryByRole('row', { name: 'Abrir Panadería López' })).toBeNull());
    expect(screen.getByRole('row', { name: 'Abrir Clínica Sonrisa' })).toBeTruthy();
  });

  test('crear pide el nombre; al guardar abre la ficha con su checklist de onboarding', async () => {
    const user = userEvent.setup();
    await renderAs(<ClientsPage />);
    await row('Panadería López');
    await user.click(screen.getByRole('button', { name: /^Nuevo cliente C$/ }));
    const d = await drawer('Nuevo cliente');
    await user.click(within(d).getByRole('button', { name: /Crear cliente/ }));
    expect(within(d).getByLabelText(/^Nombre comercial/).getAttribute('aria-invalid')).toBe('true');

    const name = uniq('Cliente de prueba');
    await user.type(within(d).getByLabelText(/^Nombre comercial/), name);
    await user.click(within(d).getByRole('button', { name: /Crear cliente/ }));
    const view = await drawer(name);
    await user.click(within(view).getByRole('tab', { name: /Onboarding/ }));
    expect(await within(view).findByText('Checklist de onboarding')).toBeTruthy();
  });

  test('?open= abre la ficha en la pestaña pedida; agregar un contacto lo suma a la lista', async () => {
    const user = userEvent.setup();
    await renderAs(<ClientsPage focus="c1" focusTab="contactos" />);
    const d = await drawer('Panadería López');
    expect(within(d).getByRole('tab', { name: /Contactos/ }).getAttribute('aria-selected')).toBe('true');
    const panel = within(d).getByRole('tabpanel', { name: /Contactos/ });   // las otras pestañas quedan montadas, ocultas
    expect(await within(panel).findByText('Roberto López')).toBeTruthy();
    await user.click(within(panel).getByRole('button', { name: /Agregar contacto/ }));
    await user.type(within(panel).getByLabelText('Nombre'), 'Lucía Prueba');
    await user.click(within(panel).getByRole('button', { name: 'Agregar' }));
    expect(await within(panel).findByText('Lucía Prueba')).toBeTruthy();
  });

  test('cerrar con cambios sin guardar pregunta antes', async () => {
    const user = userEvent.setup();
    await renderAs(<ClientsPage />);
    await user.click(await row('Clínica Sonrisa'));
    const d = await drawer('Clínica Sonrisa');
    await user.click(within(d).getByRole('tab', { name: 'Datos' }));
    await user.type(within(d).getByLabelText('Industria'), ' dental');
    await user.click(within(d).getByRole('button', { name: 'Cerrar' }));
    expect(await screen.findByRole('alertdialog', { name: '¿Descartar los cambios?' })).toBeTruthy();
  });

  test('sin clientes:manage la ficha es de solo lectura', async () => {
    const user = userEvent.setup();
    await renderAs(<ClientsPage />, 'm3');
    await user.click(await row('Panadería López'));
    const d = await drawer('Panadería López');
    expect(within(d).getByText(/solo lectura/i)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Nuevo cliente/ })).toBeNull();
  });
});
