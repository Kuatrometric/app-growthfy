// Importar en React contra la base en memoria de la demo: los cuatro pasos, el historial, deshacer y los permisos por tipo.
// Personas: m1 dirección (importa todo), m3 especialista (solo sus horas), m5 operaciones sin montos.
import { describe, expect, test } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderAs } from '../../../testing/render.tsx';
import { ImportPage } from './import-page.tsx';

const CSV = 'Nombre,CUIT,Moneda\nCliente Importado Uno,,ARS\nCliente Importado Dos,,USD\n,,ARS';

async function pasteClients(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('radio', { name: /Clientes/ }));
  const area = screen.getByLabelText(/O pegá las celdas copiadas/);
  await user.click(area);
  await user.paste(CSV);
  await user.click(screen.getByRole('button', { name: 'Usar lo pegado' }));
}

describe('pasos', () => {
  test('pegar, ver las columnas reconocidas y revisar las filas', async () => {
    const user = userEvent.setup();
    await renderAs(<ImportPage />);
    await pasteClients(user);
    expect(screen.getByRole('heading', { name: 'Columnas' })).toBeTruthy();
    expect((screen.getByLabelText(/^Nombre/) as HTMLSelectElement).value).toBe('0');
    await waitFor(() => expect(screen.queryByText('Leyendo tus datos actuales…')).toBeNull());
    await user.click(screen.getByRole('button', { name: 'Revisar filas' }));
    expect(screen.getByRole('heading', { name: 'Revisión' })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Importar 2 filas/ })).toBeTruthy();
    expect(screen.getAllByText(/^Fila 4: /).length).toBeGreaterThan(0);
  });

  test('importa, muestra el resumen y deja deshacerlo desde el historial', async () => {
    const user = userEvent.setup();
    await renderAs(<ImportPage />);
    await pasteClients(user);
    await waitFor(() => expect(screen.queryByText('Leyendo tus datos actuales…')).toBeNull());
    await user.click(screen.getByRole('button', { name: 'Revisar filas' }));
    await user.click(screen.getByRole('button', { name: /Importar 2 filas/ }));
    expect(await screen.findByRole('heading', { name: 'Importación terminada' })).toBeTruthy();
    expect(screen.getByText('2 filas importadas')).toBeTruthy();
    const history = screen.getByRole('heading', { name: 'Importaciones anteriores' }).parentElement!;
    const undo = await within(history).findAllByRole('button', { name: 'Deshacer' });
    await user.click(undo[0]!);
    const ask = await screen.findByRole('alertdialog', { name: '¿Deshacer esta importación?' });
    await user.click(within(ask).getByRole('button', { name: 'Deshacer importación' }));
    expect(await within(history).findByText('Deshecha')).toBeTruthy();
  });

  test('sin el tipo elegido no se puede pegar; con ?kind se abre en ese tipo', async () => {
    await renderAs(<ImportPage initialKind="projects" />);
    expect(screen.getByRole('radio', { name: /Proyectos/ }).getAttribute('aria-checked')).toBe('true');
    expect(screen.getByLabelText(/O pegá las celdas copiadas/)).toBeTruthy();
  });
});

describe('permisos', () => {
  test('la especialista solo puede importar sus horas', async () => {
    await renderAs(<ImportPage initialKind="clients" />, 'm3');
    expect((screen.getByRole('radio', { name: /Clientes/ }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole('radio', { name: /Horas/ }) as HTMLButtonElement).disabled).toBe(false);
    expect(screen.getByText('Necesitás poder editar clientes.')).toBeTruthy();
    expect(screen.queryByLabelText(/O pegá las celdas copiadas/)).toBeNull();
  });
});
