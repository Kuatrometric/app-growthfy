// Equipo en React contra la base en memoria de la demo: la lista, invitar, la ficha de una persona, roles, la matriz de permisos,
// el foco desde una alerta y el solo lectura. Personas: m1 dirección (todo), m3 especialista (equipo:view).
import { describe, expect, test, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderAs } from '../../../testing/render.tsx';
import { Toaster } from '../../../components/toaster.tsx';
import { TeamPage as Page } from './team-page.tsx';

/** La pantalla con el Toaster (en la app lo monta app/index.tsx): los avisos se leen como los ve la persona. */
const TeamPage = (props: Parameters<typeof Page>[0]) => <><Page {...props} /><Toaster /></>;

const list = async () => screen.findByRole('table', { name: 'Personas del equipo' }, { timeout: 3000 });
const tab = (name: RegExp) => screen.getByRole('tab', { name });
// la base de la demo vive entre tests: nombres únicos
const uniq = (s: string) => s + ' ' + Math.random().toString(36).slice(2, 7);

describe('equipo', () => {
  test('lista a las personas con su rol y los indicadores', async () => {
    await renderAs(<TeamPage />);
    const table = await list();
    expect(within(table).getByText('Sofía Ibarra')).toBeTruthy();
    expect(within(table).getByText('Valentina Ruiz')).toBeTruthy();
    expect(screen.getByText('Personas activas')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Invitar/ })).toBeTruthy();
  });

  test('la búsqueda filtra y avisa si no hay nadie', async () => {
    const user = userEvent.setup();
    await renderAs(<TeamPage />);
    await list();
    await user.type(screen.getByRole('searchbox'), 'zzzz-nadie');
    expect(await screen.findByText('No hay personas que coincidan')).toBeTruthy();
  });

  test('invitar: sin email no se envía; con datos válidos avisa que le llega el email', async () => {
    const user = userEvent.setup();
    await renderAs(<TeamPage />);
    await list();
    await user.click(screen.getByRole('button', { name: /Invitar/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Invitar' });
    const name = uniq('Ana Prueba');
    await user.type(within(dialog).getByLabelText('Nombre'), name);
    await user.click(within(dialog).getByRole('button', { name: 'Enviar invitación' }));
    expect(within(dialog).getByLabelText('Email').getAttribute('aria-invalid')).toBe('true');

    await user.type(within(dialog).getByLabelText('Email'), name.replace(/\W+/g, '.').toLowerCase() + '@prueba.com');
    await user.click(within(dialog).getByRole('button', { name: 'Enviar invitación' }));
    expect(await screen.findByRole('button', { name: 'Invitar a otra persona' })).toBeTruthy();
  });

  test('la ficha de una persona guarda el puesto', async () => {
    const user = userEvent.setup();
    await renderAs(<TeamPage />);
    await list();
    await user.click(screen.getByRole('button', { name: 'Editar a Valentina Ruiz' }));
    const drawer = await screen.findByRole('dialog', { name: 'Persona del equipo' });
    const title = within(drawer).getByLabelText('Puesto');
    const job = uniq('Diseñadora');
    await user.clear(title);
    await user.type(title, job);
    await user.click(within(drawer).getByRole('button', { name: /^Guardar/ }));
    expect(await screen.findByText('Cambios guardados')).toBeTruthy();
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Persona del equipo' })).toBeNull());
    expect(await screen.findByText(job, { exact: false })).toBeTruthy();
  });

  test('roles: crear uno desde una plantilla y eliminarlo', async () => {
    const user = userEvent.setup();
    await renderAs(<TeamPage />);
    await list();
    await user.click(tab(/Roles/));
    await user.click(screen.getByRole('button', { name: 'Nuevo rol' }));
    const drawer = await screen.findByRole('dialog', { name: 'Nuevo rol' });
    const name = uniq('Rol de prueba');
    await user.type(within(drawer).getByLabelText('Nombre del rol'), name);
    await user.selectOptions(within(drawer).getByLabelText('Empezar desde'), 'VIEWER');
    await user.click(within(drawer).getByRole('button', { name: /Crear rol/ }));
    expect(await screen.findByText('Rol creado')).toBeTruthy();

    const card = await screen.findByRole('button', { name: 'Rol ' + name });
    await user.click(within(card).getByRole('button', { name: 'Eliminar el rol ' + name }));
    const confirm = await screen.findByRole('alertdialog');
    await user.click(within(confirm).getByRole('button', { name: 'Eliminar rol' }));
    expect(await screen.findByText('Rol eliminado')).toBeTruthy();
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Rol ' + name })).toBeNull());
  });

  test('la matriz guarda un permiso cambiado', async () => {
    const user = userEvent.setup();
    await renderAs(<TeamPage />);
    await list();
    await user.click(tab(/Permisos/));
    const matrix = await screen.findByRole('table', { name: 'Permisos de cada rol' });
    const cell = within(matrix).getAllByRole('button', { name: / — Solo lectura$/ }).find(b => !b.hasAttribute('disabled'))!;
    const was = cell.getAttribute('aria-pressed');
    await user.click(cell);
    await user.click(screen.getByRole('button', { name: 'Guardar permisos' }));
    await waitFor(() => expect(document.querySelector('.savebar')).toBeNull());
    // se deja como estaba
    const again = within(screen.getByRole('table', { name: 'Permisos de cada rol' })).getByRole('button', { name: cell.getAttribute('aria-label')! });
    expect(again.getAttribute('aria-pressed')).not.toBe(was);
    await user.click(again);
    await user.click(screen.getByRole('button', { name: 'Guardar permisos' }));
    await waitFor(() => expect(document.querySelector('.savebar')).toBeNull());
  });

  test('desde una alerta: abre la ficha de la persona y avisa que ya la mostró', async () => {
    const onFocused = vi.fn();
    await renderAs(<TeamPage focusPerson="m3" onFocused={onFocused} />);
    const drawer = await screen.findByRole('dialog', { name: 'Persona del equipo' }, { timeout: 3000 });
    expect(within(drawer).getByDisplayValue('Valentina Ruiz')).toBeTruthy();
    expect(onFocused).toHaveBeenCalledOnce();
  });

  test('sin equipo:manage se ve de solo lectura', async () => {
    const user = userEvent.setup();
    await renderAs(<TeamPage />, 'm3');
    await list();
    expect(screen.queryByRole('button', { name: /Invitar/ })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Ver a Sofía Ibarra' }));
    const drawer = await screen.findByRole('dialog', { name: 'Persona del equipo' });
    expect(within(drawer).getByText('Solo lectura')).toBeTruthy();
    expect(within(drawer).queryByRole('button', { name: /^Guardar/ })).toBeNull();
  });
});
