// Estrategia en React contra la base en memoria de la demo: la lista y sus filtros, el editor (guardar versiona, validar por sección, una
// aprobada vuelve a borrador), el historial y la vista de solo lectura. Personas: m1 dirección (edita), m6 finanzas (solo ve).
import { describe, expect, test, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderAs } from '../../../testing/render.tsx';
import { Toaster } from '../../../components/toaster.tsx';
import { StrategyPage as Page } from './strategy-page.tsx';

type Props = Partial<Parameters<typeof Page>[0]>;
const StrategyPage = (props: Props) => <><Page onOpen={() => {}} onBack={() => {}} {...props} /><Toaster /></>;
const row = (name: string) => screen.findByRole('row', { name: 'Abrir la estrategia de ' + name }, { timeout: 3000 });
const editor = (name: string) => screen.findByRole('heading', { level: 1, name }, { timeout: 3000 });

describe('estrategia', () => {
  test('lista los clientes con su estrategia; «Sin estrategia» filtra y abrir avisa el cliente', async () => {
    const user = userEvent.setup();
    const onOpen = vi.fn();
    await renderAs(<StrategyPage onOpen={onOpen} />);
    const r = await row('Panadería López');
    expect(within(r).getByText('Aprobada')).toBeTruthy();
    const all = screen.getAllByRole('row').length;
    await user.click(screen.getAllByRole('button', { name: /Sin estrategia/ })[0]!);
    await waitFor(() => expect(screen.queryByRole('row', { name: 'Abrir la estrategia de Panadería López' })).toBeNull());
    expect(screen.getAllByRole('row').length).toBeLessThan(all);
    await user.click(screen.getByRole('button', { name: 'Limpiar filtros' }));
    await user.click(await row('Panadería López'));
    expect(onOpen).toHaveBeenCalledWith('c1');
  });

  test('guardar una aprobada pregunta, la vuelve a borrador y suma una versión', async () => {
    const user = userEvent.setup();
    await renderAs(<StrategyPage client="c1" />);
    await editor('Panadería López');
    expect(screen.getByText(/^Versión 3 · actualizada/)).toBeTruthy();
    const summary = screen.getByRole('textbox', { name: /El negocio$/ });
    await user.click(summary);
    await user.paste(' Con delivery propio.');
    expect(screen.getByText('Está aprobada: al guardar vuelve a borrador.')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: /^Guardar/ }));
    const ask = await screen.findByRole('alertdialog', { name: 'La estrategia está aprobada' });
    await user.click(within(ask).getByRole('button', { name: 'Guardar y volver a borrador' }));
    expect(await screen.findByText('Volvió a borrador')).toBeTruthy();
    expect(await screen.findByText(/^Versión 4 · actualizada/)).toBeTruthy();
  }, 15000);

  test('un color con hex inválido marca la sección y no guarda', async () => {
    const user = userEvent.setup();
    await renderAs(<StrategyPage client="c1" />);
    await editor('Panadería López');
    const hex = screen.getAllByRole('textbox', { name: /^Hex del color/ })[0]!;
    await user.clear(hex);
    await user.click(hex);
    await user.paste('12');
    await user.click(screen.getByRole('button', { name: /^Guardar/ }));
    expect(await screen.findByText('Hay un error en «Colores».')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Colores \(con error\)/ })).toBeTruthy();
  });

  test('el historial muestra las versiones anteriores con su nota y qué cambia', async () => {
    const user = userEvent.setup();
    await renderAs(<StrategyPage client="c1" />);
    await editor('Panadería López');
    await user.click(screen.getByRole('button', { name: /^Historial/ }));
    const d = await screen.findByRole('dialog', { name: 'Historial' });
    await user.click(await within(d).findByRole('button', { name: 'Ver la versión 1' }));
    const v = await screen.findByRole('dialog', { name: 'Versión 1' });
    expect(within(v).getByText(/^Cambia respecto de la actual:/)).toBeTruthy();
    expect(within(v).getByRole('button', { name: /Restaurar esta versión/ })).toBeTruthy();
  });

  test('sin permiso de edición la ve en solo lectura', async () => {
    await renderAs(<StrategyPage client="c1" />, 'm6');
    await editor('Panadería López');
    expect(screen.getByText('Solo lectura')).toBeTruthy();
    expect(screen.queryByRole('textbox', { name: /El negocio$/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /Investigar marca con IA/ })).toBeNull();
  });
});
