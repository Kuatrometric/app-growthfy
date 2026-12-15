// Configuración en React contra la base en memoria de la demo: datos (validación y guardado), contacto (vista previa), tipos de cambio,
// alertas, onboarding, módulos, notificaciones, abrir una pestaña desde la ruta y el acceso. Personas: m1 dirección (agencia:manage), m3 especialista.
import { describe, expect, test } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderAs } from '../../../testing/render.tsx';
import { Toaster } from '../../../components/toaster.tsx';
import { AgencyPage as Page } from './agency-page.tsx';

const AgencyPage = (props: Parameters<typeof Page>[0]) => <><Page {...props} /><Toaster /></>;
const tab = (name: string) => screen.findByRole('tab', { name: new RegExp('^' + name) }, { timeout: 3000 });
const savebar = () => document.querySelector<HTMLElement>('.savebar');

describe('configuración', () => {
  test('sin nombre no guarda y marca el campo; con un nombre válido guarda', async () => {
    const user = userEvent.setup();
    await renderAs(<AgencyPage />);
    const name = await screen.findByLabelText('Nombre', {}, { timeout: 3000 });
    await user.clear(name);
    await user.click(within(savebar()!).getByRole('button', { name: 'Guardar' }));
    expect(name.getAttribute('aria-invalid')).toBe('true');
    expect(savebar()!.textContent).toMatch(/Hay 1 cosa para revisar/);
    await user.type(name, 'Impulso Digital Test');
    await user.click(within(savebar()!).getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(savebar()).toBeNull());
    expect((screen.getByLabelText('Nombre') as HTMLInputElement).value).toBe('Impulso Digital Test');
    await user.clear(screen.getByLabelText('Nombre'));
    await user.type(screen.getByLabelText('Nombre'), 'Impulso Digital');
    await user.click(within(savebar()!).getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(savebar()).toBeNull());
  });

  test('descartar vuelve a lo guardado', async () => {
    const user = userEvent.setup();
    await renderAs(<AgencyPage />);
    const city = await screen.findByLabelText('Ciudad', {}, { timeout: 3000 });
    const before = (city as HTMLInputElement).value;
    await user.type(city, ' Norte');
    await user.click(within(savebar()!).getByRole('button', { name: 'Descartar cambios' }));
    expect((screen.getByLabelText('Ciudad') as HTMLInputElement).value).toBe(before);
    expect(savebar()).toBeNull();
  });

  test('contacto: la vista previa sigue lo que se escribe', async () => {
    const user = userEvent.setup();
    await renderAs(<AgencyPage />);
    await user.click(await tab('Contacto y cobros'));
    const pay = screen.getByLabelText('Instrucciones de pago');
    await user.clear(pay);
    await user.type(pay, 'Alias PRUEBA.DEMO');
    const preview = screen.getByRole('region', { name: 'Así lo ve tu cliente' });
    expect(within(preview).getByText('Alias PRUEBA.DEMO')).toBeTruthy();
    await user.click(within(savebar()!).getByRole('button', { name: 'Descartar cambios' }));
  });

  test('tipos de cambio: carga una cotización y avisa si no es un número', async () => {
    const user = userEvent.setup();
    await renderAs(<AgencyPage initialTab="money" />);
    await user.click(await screen.findByRole('button', { name: /Cargar cotización de hoy/ }, { timeout: 3000 }));
    const dlg = await screen.findByRole('dialog', { name: 'Cargar cotización' });
    const rate = within(dlg).getByLabelText(/^1 [A-Z]{3} =$/);
    await user.clear(rate);
    await user.click(within(dlg).getByRole('button', { name: /^Guardar/ }));
    expect(rate.getAttribute('aria-invalid')).toBe('true');
    await user.selectOptions(within(dlg).getByLabelText('Moneda'), 'BRL');
    await user.clear(rate);
    await user.type(rate, '210,5');
    await user.click(within(dlg).getByRole('button', { name: /^Guardar/ }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Cargar cotización' })).toBeNull());
    expect(await screen.findByText(/210,5/, {}, { timeout: 3000 })).toBeTruthy();
  });

  test('alertas: el aviso tiene que ser menor que el crítico', async () => {
    const user = userEvent.setup();
    await renderAs(<AgencyPage initialTab="alerts" />);
    const warn = await screen.findByLabelText('Aviso de consumo de horas', {}, { timeout: 3000 });
    await user.clear(warn);
    await user.type(warn, '150');
    await user.click(within(savebar()!).getByRole('button', { name: 'Guardar' }));
    expect(await screen.findByText('El aviso de consumo tiene que ser menor que el consumo crítico.', { selector: '.field-error' })).toBeTruthy();
    await user.click(within(savebar()!).getByRole('button', { name: 'Descartar cambios' }));
  });

  test('onboarding: agregar un paso la vuelve propia y se puede volver a la de fábrica', async () => {
    const user = userEvent.setup();
    await renderAs(<AgencyPage initialTab="onboarding" />);
    await screen.findByText('De fábrica', {}, { timeout: 3000 });
    await user.type(screen.getByLabelText('Nuevo paso'), 'Acceso a TikTok Ads{Enter}');
    expect(screen.getByText('Propia')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: /Volver a la de fábrica/ }));
    expect(screen.getByText('De fábrica')).toBeTruthy();
    expect(savebar()).toBeNull();
  });

  test('módulos: los fijos no se apagan y apagar uno deja cambios para guardar', async () => {
    const user = userEvent.setup();
    await renderAs(<AgencyPage initialTab="modules" />);
    const team = await screen.findByRole('switch', { name: 'Equipo' }, { timeout: 3000 });
    expect((team as HTMLInputElement).disabled).toBe(true);
    await user.click(screen.getByRole('switch', { name: 'Contenidos' }));
    expect(savebar()).not.toBeNull();
    await user.click(within(savebar()!).getByRole('button', { name: 'Descartar cambios' }));
  });

  test('notificaciones: se guardan aparte', async () => {
    const user = userEvent.setup();
    await renderAs(<AgencyPage initialTab="notify" />);
    const email = await screen.findByRole('switch', { name: 'Email' }, { timeout: 3000 });
    await user.click(email);
    await user.click(screen.getByRole('button', { name: 'Guardar notificaciones' }));
    expect(await screen.findByText('Notificaciones de la agencia guardadas', {}, { timeout: 3000 })).toBeTruthy();
    expect(savebar()).toBeNull();
  });

  test('sin permiso para configurar la agencia, avisa', async () => {
    await renderAs(<AgencyPage />, 'm3');
    expect(await screen.findByText('No tenés acceso a la configuración')).toBeTruthy();
  });
});
