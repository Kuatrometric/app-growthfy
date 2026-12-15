// Capacidad en React contra la base en memoria de la demo: grilla del equipo, edición de celdas, herramientas, vista por proyectos,
// foco desde una alerta y permisos. Personas: m1 dirección (ve y planifica), m3 especialista.
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderAs } from '../../../testing/render.tsx';
import { Toaster } from '../../../components/toaster.tsx';
import { CapacityPage as Page } from './capacity-page.tsx';

/** La pantalla con el Toaster (en la app lo monta app/index.tsx): los avisos se leen como los ve la persona. */
const CapacityPage = (props: Parameters<typeof Page>[0]) => <><Page {...props} /><Toaster /></>;

// La vista, las semanas y «Ver real» se recuerdan (localStorage): cada test arranca de cero.
beforeEach(() => localStorage.clear());

const grid = async () => screen.findByRole('table', { name: /capacidad de cada persona/ }, { timeout: 3000 });
const person = (name: RegExp) => screen.getByRole('button', { name: new RegExp('los proyectos de ' + name.source) });
const stat = (label: string) => screen.getByText(label, { selector: '.stat-label, .stat-label *' }).closest('.stat') as HTMLElement;

describe('equipo', () => {
  test('muestra el resumen de la semana y una fila por persona', async () => {
    await renderAs(<CapacityPage />);
    const table = await grid();
    expect(within(table).getAllByRole('rowgroup').length).toBeGreaterThan(3);
    expect(within(stat('Planificado')).getByText(/de la capacidad/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Hoy' }).hasAttribute('disabled')).toBe(true);
  });

  test('al abrir una persona se editan sus horas; lo que no se entiende no se guarda', async () => {
    const user = userEvent.setup();
    await renderAs(<CapacityPage />);
    await grid();
    await user.click(person(/Sofía Ibarra/));
    const cells = await screen.findAllByRole('textbox', { name: /^Sofía Ibarra, .*, semana del / });
    const cell = cells[0] as HTMLInputElement;
    const before = within(stat('Planificado')).getByText(/^\d/, { selector: '.stat-value span' }).textContent;

    await user.clear(cell);
    await user.type(cell, 'mucho');
    await user.tab();
    expect(await screen.findByText('No entendí «mucho»')).toBeTruthy();

    await user.clear(cell);
    await user.type(cell, '40');
    await user.tab();
    await waitFor(() => expect(within(stat('Planificado')).getByText(/^\d/, { selector: '.stat-value span' }).textContent).not.toBe(before));
  });

  test('los atajos [ y ] cambian de semana', async () => {
    const user = userEvent.setup();
    await renderAs(<CapacityPage />);
    await grid();
    const today = screen.getByRole('button', { name: 'Hoy' });
    await user.keyboard('[[');   // [ abre un descriptor en user-event: [[ es la tecla
    expect(today.hasAttribute('disabled')).toBe(false);
    await user.keyboard(']');
    expect(today.hasAttribute('disabled')).toBe(true);
  });

  test('desde una alerta: abre a la persona y avisa que ya la mostró', async () => {
    const onFocused = vi.fn();
    await renderAs(<CapacityPage focusMember="m3" onFocused={onFocused} />);
    await grid();
    await waitFor(() => expect(onFocused).toHaveBeenCalled());
    expect(person(/Valentina Ruiz/).getAttribute('aria-expanded')).toBe('true');
  });
});

describe('herramientas', () => {
  test('repetir sin datos marca los campos y no guarda', async () => {
    const user = userEvent.setup();
    await renderAs(<CapacityPage />);
    await grid();
    await user.click(screen.getByRole('button', { name: /Herramientas/ }));
    await user.click(screen.getByRole('menuitem', { name: 'Repetir hasta…' }));
    const dlg = await screen.findByRole('dialog', { name: 'Repetir una asignación' });
    await user.click(dlg.querySelector('button[type="submit"]') as HTMLElement);
    expect(await within(dlg).findByText('Elegí la persona.')).toBeTruthy();
    expect(within(dlg).getByText('Hay 3 campos para corregir.')).toBeTruthy();
  });

  test('planificar un proyecto mensual reparte las horas y avisa', async () => {
    const user = userEvent.setup();
    await renderAs(<CapacityPage />);
    await grid();
    await user.click(screen.getByRole('button', { name: 'Planificar proyecto mensual' }));
    const dlg = await screen.findByRole('dialog', { name: 'Planificar un proyecto mensual' });
    const people = within(dlg).getAllByRole('checkbox');
    if (!people.some(c => (c as HTMLInputElement).checked)) await user.click(people[0] as HTMLElement);
    await user.click(within(dlg).getByRole('button', { name: /^Planificar/ }));
    expect(await screen.findByText('Proyecto mensual planificado')).toBeTruthy();
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Planificar un proyecto mensual' })).toBeNull());
  });

  test('cerrar con cambios pregunta antes de perderlos', async () => {
    const user = userEvent.setup();
    await renderAs(<CapacityPage />);
    await grid();
    await user.click(screen.getByRole('button', { name: /Herramientas/ }));
    await user.click(screen.getByRole('menuitem', { name: 'Repetir hasta…' }));
    const dlg = await screen.findByRole('dialog', { name: 'Repetir una asignación' });
    await user.type(within(dlg).getByRole('textbox', { name: 'Horas por semana' }), '8');
    await user.click(within(dlg).getByRole('button', { name: 'Cancelar' }));
    expect(await screen.findByRole('alertdialog', { name: '¿Descartar los cambios?' })).toBeTruthy();
  });
});

describe('proyectos y permisos', () => {
  test('la vista por proyectos muestra el mes contra lo incluido', async () => {
    const user = userEvent.setup();
    await renderAs(<CapacityPage />);
    await grid();
    await user.click(screen.getByRole('button', { name: /^Proyectos/ }));
    expect(await screen.findByRole('columnheader', { name: 'Mes: planificado / incluido' })).toBeTruthy();
  });

  test('sin capacidad:manage es solo lectura', async () => {
    await renderAs(<CapacityPage />, 'm3');
    await grid();
    expect(screen.getByText('Solo lectura')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Planificar proyecto mensual' })).toBeNull();
  });
});
