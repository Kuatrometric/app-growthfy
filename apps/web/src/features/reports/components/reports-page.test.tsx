// Reportes en React contra la base en memoria de la demo: pestañas según permisos, rango, tablas, KPIs (alta con validación y borrado).
// Personas: m1 dirección (todo), m2 account manager (solo KPIs, puede cargarlos), m3 especialista (solo ve KPIs).
import { describe, expect, test } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderAs } from '../../../testing/render.tsx';
import { ReportsPage } from './reports-page.tsx';

const tabs = () => screen.getAllByRole('tab').map(t => t.textContent);

describe('dirección', () => {
  test('ve las cinco pestañas y el reporte de ingresos', async () => {
    await renderAs(<ReportsPage tab="revenue" />);
    expect(tabs()).toEqual(['Ingresos y MRR', 'Clientes', 'Equipo', 'Comercial', 'KPIs de performance']);
    expect(await screen.findByText('MRR al cierre')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Mes a mes' })).toBeTruthy();
  });

  test('cambiar el rango a 12 meses suma filas a la tabla mes a mes', async () => {
    const user = userEvent.setup();
    await renderAs(<ReportsPage tab="revenue" />);
    const table = async () => (await screen.findByRole('heading', { name: 'Mes a mes' })).closest('section')!;
    const count = async () => within(await table() as HTMLElement).getAllByRole('row').length;
    const six = await count();
    await user.click(screen.getByRole('button', { name: '12 meses' }));
    await waitFor(async () => expect(await count()).toBeGreaterThan(six));
  });

  test('Clientes: la tabla se ordena por nombre', async () => {
    const user = userEvent.setup();
    await renderAs(<ReportsPage tab="clients" />);
    await screen.findByRole('heading', { name: 'Rentabilidad por cliente' });
    await user.click(screen.getByRole('button', { name: /^Cliente/ }));
    const names = screen.getAllByRole('row').slice(1).map(r => r.querySelector('.t-title')?.textContent).filter(Boolean) as string[];
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b, 'es')));
  });

  test('Comercial muestra el pipeline y el origen', async () => {
    await renderAs(<ReportsPage tab="sales" />);
    expect(await screen.findByText('Pipeline abierto')).toBeTruthy();
    expect(await screen.findByRole('heading', { name: 'Ganadas y perdidas por mes' })).toBeTruthy();
  });
});

describe('KPIs', () => {
  test('el account manager solo ve KPIs y valida la carga', async () => {
    const user = userEvent.setup();
    await renderAs(<ReportsPage />, 'm2');
    expect(screen.queryAllByRole('tab')).toEqual([]);
    await screen.findByRole('heading', { name: 'Mes a mes por canal' });
    await user.click(screen.getAllByRole('button', { name: /^Cargar KPIs/ })[0]!);
    const dialog = await screen.findByRole('dialog', { name: 'Cargar KPIs' });
    await user.type(within(dialog).getByLabelText('Clics'), '50');
    await user.type(within(dialog).getByLabelText('Impresiones'), '10');
    await user.click(within(dialog).getByRole('button', { name: /^(Cargar KPIs|Reemplazar)/ }));
    expect((await within(dialog).findAllByText(/Hay más clics \(50\) que impresiones \(10\)/)).length).toBeGreaterThan(0);
    await user.clear(within(dialog).getByLabelText('Impresiones'));
    await user.type(within(dialog).getByLabelText('Impresiones'), '1000');
    await user.click(within(dialog).getByRole('button', { name: /^(Cargar KPIs|Reemplazar)/ }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Cargar KPIs' })).toBeNull());
  });

  test('el especialista ve los KPIs sin poder cargarlos', async () => {
    await renderAs(<ReportsPage />, 'm3');
    await screen.findByRole('combobox', { name: 'Cliente' });
    expect(screen.queryByRole('button', { name: /^Cargar KPIs/ })).toBeNull();
  });
});
