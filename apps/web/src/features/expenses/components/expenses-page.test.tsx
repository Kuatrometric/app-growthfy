// Gastos en React contra la base en memoria de la demo: lista, filtros, panel (validación, descartar cambios, bloqueo por factura) y permisos.
// Personas: m1 dirección (ve y carga), m2 account manager (solo ve), m3 especialista (no ve gastos).
import { describe, expect, test } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderAs } from '../../../testing/render.tsx';
import { ExpensesPage } from './expenses-page.tsx';

const page = <ExpensesPage invoicesHref="/#/facturacion" />;
const rows = () => screen.findAllByRole('row', { name: /^Abrir gasto / });
const dialog = () => screen.getByRole('dialog', { name: /gasto/i });

describe('lista', () => {
  test('muestra los gastos del mes con sus totales', async () => {
    await renderAs(page);
    expect((await rows()).length).toBeGreaterThan(0);
    expect(screen.getByText('Total del filtro')).toBeTruthy();
    expect(screen.getAllByText('Por cuenta del cliente').length).toBeGreaterThan(0);
  });

  test('la búsqueda filtra y, sin resultados, ofrece limpiar los filtros', async () => {
    const user = userEvent.setup();
    await renderAs(page);
    const before = (await rows()).length;
    await user.type(screen.getByPlaceholderText('Descripción o proveedor'), 'Metricool');
    const after = await rows();
    expect(after.length).toBeLessThan(before);
    for (const r of after) expect(r.getAttribute('aria-label')).toContain('Gestión de redes');
    await user.type(screen.getByPlaceholderText('Descripción o proveedor'), ' no existe');
    expect(await screen.findByText('Nada coincide con los filtros')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Limpiar filtros' }));
    expect((await rows()).length).toBe(before);
  });

  test('un mes sin gastos lo dice y ofrece cargar uno', async () => {
    const user = userEvent.setup();
    await renderAs(page);
    await rows();
    await user.click(screen.getByRole('button', { name: 'Mes siguiente' }));
    expect(await screen.findByText(/^No hay gastos en /)).toBeTruthy();
    expect(screen.getAllByRole('button', { name: /Cargar gasto/ }).length).toBeGreaterThan(1);
  });

  test('los atajos [ y ] cambian de mes', async () => {
    const user = userEvent.setup();
    await renderAs(page);
    await rows();
    const month = () => (screen.getByRole('combobox', { name: 'Mes' }) as HTMLSelectElement).value;
    const start = month();
    await user.keyboard('[[');   // [ abre un descriptor en user-event: [[ es la tecla
    expect(month()).not.toBe(start);
    await user.keyboard(']');
    expect(month()).toBe(start);
  });
});

describe('panel', () => {
  test('al cargar vacío marca los campos y no guarda', async () => {
    const user = userEvent.setup();
    await renderAs(page);
    await rows();
    await user.click(screen.getAllByRole('button', { name: /Cargar gasto/ })[0]!);
    const d = dialog();
    await user.click(within(d).getByRole('button', { name: /^Cargar gasto/ }));
    expect(within(d).getAllByText('Escribí qué se pagó (al menos 2 caracteres).').length).toBeGreaterThan(0);
    expect(within(d).getByLabelText('Descripción').getAttribute('aria-invalid')).toBe('true');
  });

  test('carga un gasto nuevo y aparece en la lista', async () => {
    const user = userEvent.setup();
    await renderAs(page);
    await rows();
    await user.click(screen.getAllByRole('button', { name: /Cargar gasto/ })[0]!);
    const d = dialog();
    await user.type(within(d).getByLabelText('Descripción'), 'Licencia de prueba');
    await user.type(within(d).getByLabelText('Importe'), '1234,50');
    await user.click(within(d).getByRole('button', { name: /^Cargar gasto/ }));
    expect(await screen.findByRole('row', { name: 'Abrir gasto Licencia de prueba' })).toBeTruthy();
    await waitFor(() => expect(screen.queryByRole('dialog', { name: /gasto/i })).toBeNull());
  });

  test('con cambios sin guardar, pregunta antes de cerrar', async () => {
    const user = userEvent.setup();
    await renderAs(page);
    await rows();
    await user.click(screen.getAllByRole('button', { name: /Cargar gasto/ })[0]!);
    await user.type(within(dialog()).getByLabelText('Descripción'), 'Algo');
    await user.click(within(dialog()).getByRole('button', { name: 'Cancelar' }));
    const ask = await screen.findByRole('alertdialog', { name: '¿Descartar los cambios?' });
    await user.click(within(ask).getByRole('button', { name: 'Seguir editando' }));
    expect((within(dialog()).getByLabelText('Descripción') as HTMLInputElement).value).toBe('Algo');
  });

  test('un gasto que ya está en una factura se muestra en solo lectura', async () => {
    const user = userEvent.setup();
    await renderAs(page);
    await rows();
    await user.click(screen.getByRole('button', { name: 'Mes anterior' }));
    const locked = (await rows()).find(r => r.getAttribute('aria-label') === 'Abrir gasto Pauta Meta (tarjeta de la agencia)');
    expect(locked).toBeTruthy();
    await user.click(locked!);
    const d = dialog();
    expect(within(d).getByText('Solo lectura')).toBeTruthy();
    expect(within(d).queryByLabelText('Descripción')).toBeNull();
  });
});

describe('permisos', () => {
  test('sin gastos:manage se ve la lista pero no se carga', async () => {
    await renderAs(page, 'm2');
    expect((await rows()).length).toBeGreaterThan(0);
    expect(screen.queryByRole('button', { name: /Cargar gasto/ })).toBeNull();
  });

  test('sin gastos:view no se ven los gastos', async () => {
    await renderAs(page, 'm3');
    expect(screen.getByText('No tenés acceso a Gastos')).toBeTruthy();
    expect(screen.queryByRole('row')).toBeNull();
  });
});
