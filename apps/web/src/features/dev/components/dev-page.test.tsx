// Consola de desarrollo en React contra la base en memoria de la demo: el acceso (solo cuentas de desarrollo), los filtros, el reporte
// (estado y nota, descartar cambios) y los logs (detalle y vaciar). La demo arranca con los reportes b1–b3 y cinco logs.
import { describe, expect, test } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderAs } from '../../../testing/render.tsx';
import { Toaster } from '../../../components/toaster.tsx';
import { DevPage as Page } from './dev-page.tsx';

const DevPage = () => <><Page /><Toaster /></>;
const rows = (name: string) => within(screen.getByRole('table', { name })).getAllByRole('row').slice(1);

describe('consola de desarrollo', () => {
  test('sin cuenta de desarrollo no muestra nada', async () => {
    await renderAs(<DevPage />, 'm1');
    expect(screen.getByText('La consola es solo para cuentas de desarrollo')).toBeTruthy();
    expect(screen.queryByRole('tab', { name: /Reportes/ })).toBeNull();
  });

  test('los reportes abiertos por defecto y los filtros de estado y texto', async () => {
    const user = userEvent.setup();
    await renderAs(<DevPage />, 'm1', { isDev: true });
    await screen.findByRole('table', { name: 'Reportes' }, { timeout: 3000 });
    expect(rows('Reportes')).toHaveLength(2);
    await user.selectOptions(screen.getByLabelText('Estado'), 'all');
    expect(rows('Reportes')).toHaveLength(3);
    await user.type(screen.getByRole('searchbox', { name: 'Buscar reporte' }), 'otra agencia');
    expect(rows('Reportes')).toHaveLength(1);
    expect(rows('Reportes')[0]!.textContent).toMatch(/En Horas no me aparecen las mías/);
  });

  test('el contador de nuevos filtra; el reporte cambia de estado y avisa si se cierra con cambios', async () => {
    const user = userEvent.setup();
    await renderAs(<DevPage />, 'm1', { isDev: true });
    await user.click(await screen.findByRole('button', { name: /Nuevos/ }, { timeout: 3000 }));
    expect(rows('Reportes')).toHaveLength(1);
    await user.click(rows('Reportes')[0]!);
    const drawer = await screen.findByRole('dialog');
    expect(within(drawer).getByText('Últimos errores antes del reporte')).toBeTruthy();
    await user.type(within(drawer).getByLabelText('Nota interna'), 'Mirando');
    await user.click(within(drawer).getByRole('button', { name: 'Cerrar' }));
    const confirm = await screen.findByRole('alertdialog');
    await user.click(within(confirm).getByRole('button', { name: 'Seguir editando' }));
    await user.selectOptions(within(drawer).getByLabelText('Estado'), 'in_progress');
    await user.click(within(drawer).getByRole('button', { name: 'Guardar' }));
    await screen.findByText('Reporte actualizado', {}, { timeout: 3000 });
    await waitFor(() => expect(within(screen.getByRole('dialog')).getByText('Sin cambios')).toBeTruthy());
  });

  test('los logs filtran por nivel, abren el detalle y se vacían con confirmación', async () => {
    const user = userEvent.setup();
    await renderAs(<DevPage />, 'm1', { isDev: true });
    await user.click(await screen.findByRole('tab', { name: /Logs/ }, { timeout: 3000 }));
    await screen.findByRole('table', { name: 'Logs' }, { timeout: 3000 });
    expect(rows('Logs')).toHaveLength(5);
    await user.click(screen.getByRole('button', { name: 'Errores' }));
    expect(rows('Logs')).toHaveLength(2);
    await user.click(rows('Logs')[0]!);
    expect(screen.getByText(/proposals\.js/, { selector: 'pre' })).toBeTruthy();
    await user.click(screen.getByRole('button', { name: /Vaciar/ }));
    const confirm = await screen.findByRole('alertdialog');
    expect(within(confirm).getByText('¿Borrar TODOS los logs?')).toBeTruthy();
    await user.click(within(confirm).getByRole('button', { name: 'Vaciar' }));
    await screen.findByText('5 logs borrados', {}, { timeout: 3000 });
    await screen.findByText('No hay logs registrados', {}, { timeout: 3000 });
  });
});
