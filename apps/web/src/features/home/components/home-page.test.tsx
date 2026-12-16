// Inicio en React contra la base en memoria de la demo: saludo y mes, finanzas, tarjetas de «para hoy», proyectos mensuales y permisos.
// Personas: m1 dirección (ve finanzas y cobranzas), m3 especialista (sin finanzas ni cobranzas).
import { describe, expect, test } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderAs } from '../../../testing/render.tsx';
import { HomePage } from './home-page.tsx';

describe('dirección', () => {
  test('muestra el saludo, los KPIs del mes y las tarjetas de hoy', async () => {
    await renderAs(<HomePage />);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toMatch(/^(Buen día|Buenas tardes|Buenas noches)/);
    expect(await screen.findByRole('list', { name: 'Métricas del mes' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Mis tareas' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Necesitan atención' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Cobranzas vencidas' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: /^Proyectos mensuales de / })).toBeTruthy();
  });

  test('los proyectos mensuales llevan a su ficha en Proyectos', async () => {
    await renderAs(<HomePage />);
    const list = await screen.findByRole('heading', { name: /^Proyectos mensuales de / });
    const section = list.closest('section')!;
    const links = await within(section as HTMLElement).findAllByRole('link');
    expect(links.length).toBeGreaterThan(0);
    for (const a of links) expect(a.getAttribute('href')).toMatch(/#\/proyectos\?open=/);
  });

  test('el mes se cambia desde el selector', async () => {
    const user = userEvent.setup();
    await renderAs(<HomePage />);
    const select = await screen.findByRole('combobox', { name: 'Mes de las métricas' }) as HTMLSelectElement;
    const first = select.value;
    await user.selectOptions(select, select.options[1]!.value);
    expect(select.value).not.toBe(first);
    expect(await screen.findByRole('heading', { name: /^Proyectos mensuales de / })).toBeTruthy();
  });
});

describe('especialista', () => {
  test('no ve finanzas ni cobranzas, sí sus tareas', async () => {
    await renderAs(<HomePage />, 'm3');
    expect(await screen.findByRole('heading', { name: 'Mis tareas' })).toBeTruthy();
    expect(screen.queryByRole('list', { name: 'Métricas del mes' })).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Cobranzas vencidas' })).toBeNull();
  });
});
