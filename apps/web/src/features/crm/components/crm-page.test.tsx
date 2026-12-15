// Oportunidades en React contra la base en memoria de la demo: el tablero y sus KPIs, crear (con validación), mover con el teclado,
// perder (pide el motivo), ganar (crea el cliente), la actividad, la lista, abrir desde una alerta y el acceso. Personas: m1 dirección, m3 especialista.
import { describe, expect, test, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderAs } from '../../../testing/render.tsx';
import { Toaster } from '../../../components/toaster.tsx';
import { CrmPage as Page } from './crm-page.tsx';

const CrmPage = (props: Parameters<typeof Page>[0]) => <><Page {...props} /><Toaster /></>;

const column = (name: string) => screen.findByRole('region', { name }, { timeout: 3000 });
const card = (title: string) => screen.findByRole('button', { name: new RegExp('^' + title + '\\.') }, { timeout: 3000 });
const drawer = (name: string | RegExp) => screen.findByRole('dialog', { name });
const uniq = (s: string) => s + ' ' + Math.random().toString(36).slice(2, 7);

describe('oportunidades', () => {
  test('muestra el pipeline por etapa con sus KPIs', async () => {
    await renderAs(<CrmPage />);
    const lead = await column('Lead');
    expect(within(lead).getByText('Email marketing')).toBeTruthy();
    expect(within(await column('Propuesta')).getByText('Performance Google + Meta')).toBeTruthy();
    expect(screen.getByText('Pipeline abierto')).toBeTruthy();
    expect(screen.getByText('Win rate')).toBeTruthy();
    expect(screen.queryByText('Google Ads')).toBeNull();   // archivada: no aparece sin «Archivadas»
  });

  test('crear pide título y empresa; al guardar queda en su etapa y el panel pasa a la vista', async () => {
    const user = userEvent.setup();
    await renderAs(<CrmPage />);
    await column('Lead');
    await user.click(screen.getByRole('button', { name: /^Nueva oportunidad C$/ }));
    const d = await drawer('Nueva oportunidad');
    await user.click(within(d).getByRole('button', { name: /Crear oportunidad/ }));
    expect(within(d).getByLabelText(/^Título/).getAttribute('aria-invalid')).toBe('true');
    expect(within(d).getByLabelText(/^Empresa/).getAttribute('aria-invalid')).toBe('true');

    const title = uniq('Campaña de prueba');
    await user.type(within(d).getByLabelText(/^Título/), title);
    await user.type(within(d).getByLabelText(/^Empresa/), 'Empresa de prueba');
    await user.type(within(d).getByLabelText('Valor estimado'), '1200');
    await user.click(within(d).getByRole('button', { name: /Crear oportunidad/ }));
    const view = await drawer(title);
    expect(within(view).getByRole('tab', { name: /Actividad/ })).toBeTruthy();
    expect(within(await column('Lead')).getByText(title)).toBeTruthy();
  });

  test('Alt + → pasa la tarjeta a la etapa siguiente', async () => {
    const user = userEvent.setup();
    await renderAs(<CrmPage />);
    const c = await card('SEO \\+ contenidos');
    c.focus();
    await user.keyboard('{Alt>}{ArrowRight}{/Alt}');
    await waitFor(() => expect(within(screen.getByRole('region', { name: 'Calificado' })).queryByText('SEO + contenidos')).toBeTruthy());
  });

  test('marcarla perdida pide el motivo', async () => {
    const user = userEvent.setup();
    await renderAs(<CrmPage />);
    await user.click(await card('Lanzamiento de app \\(campaña\\)'));
    const d = await drawer('Lanzamiento de app (campaña)');
    await user.click(within(d).getByRole('button', { name: 'Marcar perdida' }));
    const dlg = await drawer('Marcar como perdida');
    await user.click(within(dlg).getByRole('button', { name: 'Marcar como perdida' }));
    expect(within(dlg).getByRole('alert').textContent).toMatch(/Elegí el motivo/);
    await user.click(within(dlg).getByLabelText('Precio'));
    await user.click(within(dlg).getByRole('button', { name: 'Marcar como perdida' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Marcar como perdida' })).toBeNull());
    expect(await within(d).findByText(/^Perdida/)).toBeTruthy();
  });

  test('ganar un prospecto crea el cliente y ofrece los próximos pasos', async () => {
    const user = userEvent.setup();
    await renderAs(<CrmPage />);
    await user.click(await card('Performance Google \\+ Meta'));
    const d = await drawer('Performance Google + Meta');
    await user.click(within(d).getByRole('button', { name: 'Marcar ganada' }));
    const dlg = await drawer('¡Ganaste esta oportunidad!');
    expect((within(dlg).getByRole('checkbox') as HTMLInputElement).checked).toBe(true);
    await user.click(within(dlg).getByRole('button', { name: 'Marcar como ganada' }));
    const next = await drawer('Oportunidad ganada');
    expect(within(next).getByText(/Se creó el cliente Andes Outdoor/)).toBeTruthy();
    expect(within(next).getByRole('button', { name: /Crear propuesta/ })).toBeTruthy();
  });

  test('la actividad se carga en el panel', async () => {
    const user = userEvent.setup();
    await renderAs(<CrmPage />);
    await user.click(await card('Retainer de redes y pauta'));
    const d = await drawer('Retainer de redes y pauta');
    await user.click(within(d).getByRole('tab', { name: /Actividad/ }));
    expect(await within(d).findByText(/Primera llamada/)).toBeTruthy();
    const body = uniq('Mandamos el resumen de la reunión');
    await user.type(within(d).getByLabelText('Qué pasó'), body);
    await user.click(within(d).getByRole('button', { name: 'Agregar a la actividad' }));
    expect(await within(d).findByText(body)).toBeTruthy();
  });

  test('la lista se ordena por columna', async () => {
    const user = userEvent.setup();
    await renderAs(<CrmPage />);
    await column('Lead');
    await user.click(screen.getByRole('button', { name: /Lista/ }));
    const table = await screen.findByRole('table', { name: 'Oportunidades' });
    await user.click(within(table).getByRole('button', { name: /^Oportunidad/ }));
    const titles = within(table).getAllByRole('row').slice(1).map(r => r.querySelector('.t-title')?.textContent ?? '');
    expect(titles).toEqual([...titles].sort((a, b) => a.localeCompare(b, 'es')));
    await user.click(screen.getByRole('button', { name: /Tablero/ }));
  });

  test('desde una alerta: abre la oportunidad y avisa que ya la mostró', async () => {
    const { queryClient } = await renderAs(<CrmPage />);
    const deals = await vi.waitFor(() => {
      const d = queryClient.getQueriesData<{ deals: { id: string; title: string }[] }>({ queryKey: ['crm'] })[0]?.[1]?.deals;
      if (!d) throw new Error('sin datos');
      return d;
    });
    const target = deals.find(d => d.title === 'Email marketing')!;
    const onHandled = vi.fn();
    await renderAs(<CrmPage focusDeal={target.id} onHandled={onHandled} />);
    expect(await drawer('Email marketing')).toBeTruthy();
    expect(onHandled).toHaveBeenCalled();
  });

  test('sin permiso para ver oportunidades, avisa', async () => {
    await renderAs(<CrmPage />, 'm3');
    expect(await screen.findByText('No tenés acceso a Oportunidades')).toBeTruthy();
  });
});
