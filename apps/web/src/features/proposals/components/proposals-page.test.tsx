// Propuestas en React contra la base en memoria de la demo: la lista, el borrador (validación y guardado), enviar, rechazar, aceptar
// (crea el cliente y los proyectos), abrir desde una alerta o una oportunidad y el acceso. Personas: m1 dirección (todo), m3 especialista.
import { describe, expect, test, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderAs } from '../../../testing/render.tsx';
import { Toaster } from '../../../components/toaster.tsx';
import { ProposalsPage as Page } from './proposals-page.tsx';

/** La pantalla con el Toaster (en la app lo monta app/index.tsx): los avisos se leen como los ve la persona. */
const ProposalsPage = (props: Parameters<typeof Page>[0]) => <><Page {...props} /><Toaster /></>;

const list = async () => screen.findByRole('table', { name: 'Propuestas' }, { timeout: 3000 });
const drawer = () => screen.findByRole('dialog', { name: /^(Nueva propuesta|Propuesta #\d+)$/ });
// la base de la demo vive entre tests: títulos únicos
const uniq = (s: string) => s + ' ' + Math.random().toString(36).slice(2, 7);

type User = ReturnType<typeof userEvent.setup>;
/** Arma un borrador nuevo con un fee mensual y lo deja abierto. */
async function draft(user: User, title: string, price = '1500') {
  await user.click(screen.getByRole('button', { name: /Nueva propuesta/ }));
  const d = await drawer();
  await user.type(within(d).getByLabelText(/^Título \(/), title);
  await user.type(within(d).getByRole('textbox', { name: 'Título del ítem 1' }), 'Gestión de campañas');
  await user.type(within(d).getByLabelText(/^Precio por mes/), price);
  return d;
}
/** Envía la propuesta abierta y espera el link. */
async function send(user: User, d: HTMLElement) {
  await user.click(within(d).getByRole('button', { name: 'Enviar' }));
  const ask = await screen.findByRole('alertdialog', { name: '¿Enviar la propuesta?' });
  await user.click(within(ask).getByRole('button', { name: 'Enviar y crear link' }));
  await screen.findByLabelText('Link de la propuesta', {}, { timeout: 3000 });   // el aviso de un test anterior puede seguir en pantalla: se espera el link
  return screen.findByRole('dialog', { name: /^Propuesta #\d+$/ });
}

describe('propuestas', () => {
  test('lista las activas con su estado y los indicadores', async () => {
    await renderAs(<ProposalsPage />);
    const table = await list();
    expect(within(table).getByText('Performance para Andes Outdoor')).toBeTruthy();
    expect(within(table).getByText('Redes y pauta para Sushi Club')).toBeTruthy();
    expect(within(table).queryByText('Paid acquisition B2B para TechNova')).toBeNull();   // aceptada: en «Aceptadas»
    expect(screen.getByText('Tasa de aceptación')).toBeTruthy();
  });

  test('el borrador no se guarda sin título; con datos válidos queda guardado', async () => {
    const user = userEvent.setup();
    await renderAs(<ProposalsPage />);
    await list();
    await user.click(screen.getByRole('button', { name: /Nueva propuesta/ }));
    const d = await drawer();
    await user.click(within(d).getByRole('button', { name: /Guardar borrador/ }));
    expect(within(d).getByLabelText(/^Título \(/).getAttribute('aria-invalid')).toBe('true');

    const title = uniq('Borrador de prueba');
    await user.type(within(d).getByLabelText(/^Título \(/), title);
    await user.type(within(d).getByRole('textbox', { name: 'Título del ítem 1' }), 'Gestión de redes');
    await user.type(within(d).getByLabelText(/^Precio por mes/), '800');
    await user.click(within(d).getByRole('button', { name: /Guardar borrador/ }));
    expect(await screen.findByText('Borrador guardado')).toBeTruthy();
    expect(await screen.findByText(title, { selector: 'td .t-title' })).toBeTruthy();
  });

  test('enviar genera el link y ya no se edita; rechazarla pide el motivo', async () => {
    const user = userEvent.setup();
    await renderAs(<ProposalsPage />);
    await list();
    const d = await send(user, await draft(user, uniq('Para enviar')));
    expect(within(d).getByLabelText('Link de la propuesta')).toBeTruthy();
    expect(within(d).queryByRole('button', { name: /Guardar borrador/ })).toBeNull();

    await user.click(await within(d).findByRole('button', { name: 'Marcar rechazada' }));
    const rej = await screen.findByRole('dialog', { name: /^Marcar rechazada la propuesta/ });
    await user.click(within(rej).getByRole('button', { name: 'Marcar rechazada' }));
    expect(await within(rej).findByText(/motivo/i, { selector: '.field-error' })).toBeTruthy();
    await user.click(within(rej).getAllByRole('radio')[0]!);
    await user.click(within(rej).getByRole('button', { name: 'Marcar rechazada' }));
    expect(await screen.findByText('Propuesta marcada como rechazada')).toBeTruthy();
  });

  test('marcarla aceptada crea el cliente y sus proyectos', async () => {
    const user = userEvent.setup();
    await renderAs(<ProposalsPage />);
    await list();
    const d = await send(user, await draft(user, uniq('Para aceptar')));
    await user.click(await within(d).findByRole('button', { name: 'Marcar aceptada' }));
    const acc = await screen.findByRole('dialog', { name: /^Marcar aceptada/ });
    expect(within(acc).getByText('Se va a crear')).toBeTruthy();
    await user.type(within(acc).getByLabelText('Aceptó'), 'Lucía Bravo');
    await user.click(within(acc).getByRole('button', { name: 'Aceptar y crear proyectos' }));
    expect(await screen.findByText('Propuesta aceptada')).toBeTruthy();
    expect(await screen.findByText('Propuesta convertida')).toBeTruthy();
  });

  test('desde una alerta: abre la propuesta y avisa que ya la mostró', async () => {
    const onHandled = vi.fn();
    const { proposals } = await (await import('@growthfy/client/proposals/index.js')).api().load() as { proposals: { id: string; title: string }[] };
    const andes = proposals.find(p => p.title === 'Performance para Andes Outdoor')!;
    await renderAs(<ProposalsPage focusProposal={andes.id} onHandled={onHandled} />);
    const d = await screen.findByRole('dialog', { name: /^Propuesta #\d+$/ }, { timeout: 3000 });
    expect(within(d).getByText('Performance para Andes Outdoor', { selector: 'h2' })).toBeTruthy();
    expect(onHandled).toHaveBeenCalledOnce();
  });

  test('desde una oportunidad: arma la nueva con su título', async () => {
    const { deals } = await (await import('@growthfy/client/proposals/index.js')).api().load() as { deals: { id: string; company_name: string | null }[] };
    const deal = deals.find(x => x.company_name === 'Andes Outdoor')!;
    await renderAs(<ProposalsPage createFor={{ deal_id: deal.id, client_id: '' }} />);
    const d = await screen.findByRole('dialog', { name: 'Nueva propuesta' }, { timeout: 3000 });
    expect((within(d).getByLabelText(/^Título \(/) as HTMLInputElement).value).toMatch(/Andes Outdoor/);
    expect((within(d).getByLabelText(/^Oportunidad/) as HTMLSelectElement).value).toBe(deal.id);
  });

  test('sin permiso para ver oportunidades, avisa', async () => {
    await renderAs(<ProposalsPage />, 'm3');
    expect(await screen.findByText('No tenés acceso a Propuestas')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Nueva propuesta/ })).toBeNull();
  });
});

