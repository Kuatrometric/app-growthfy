import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.window = {};
globalThis.location = { search: '?demo', hash: '#/clientes' };
globalThis.navigator ??= { platform: '' };
globalThis.innerWidth = 1280;
globalThis.addEventListener = () => {};
const { createShell } = await import('../apps/app/js/shell.js');

test('la demo invita una sola vez, al terminar el clic 11', () => {
  globalThis.document = new EventTarget();
  const click = (isTrusted = true, detail = 1) => {
    const event = new Event('click');
    Object.defineProperty(event, 'isTrusted', { value: isTrusted });
    event.detail = detail;
    document.dispatchEvent(event);
  };
  const frames = [];
  globalThis.requestAnimationFrame = fn => frames.push(fn);
  let shown = 0;
  createShell().watchDemoClicks({ showModal() { shown++; } });
  click(false);
  click(true, 0);
  for (let i = 0; i < 10; i++) click();
  assert.equal(frames.length, 0);
  click();
  assert.equal(shown, 0);
  frames.shift()();
  assert.equal(shown, 1);
  for (let i = 0; i < 12; i++) click();
  assert.equal(frames.length, 0);
});

test('el teléfono visible y WhatsApp llevan al mismo número de Kuatrometric', () => {
  const { phone, tel, whatsapp } = createShell().demoContact;
  assert.equal(phone.replaceAll(' ', ''), '+5492604272400');
  assert.equal(tel, 'tel:+5492604272400');
  const url = new URL(whatsapp);
  assert.equal(url.origin + url.pathname, 'https://wa.me/5492604272400');
  assert.match(url.searchParams.get('text'), /agendar una reunión para instalar Growthfy/);
});
